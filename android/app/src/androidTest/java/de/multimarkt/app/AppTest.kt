package de.multimarkt.app

import android.app.Activity
import android.app.Instrumentation
import android.app.Instrumentation.ActivityResult
import android.content.ContentValues
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.Color
import android.net.Uri
import android.provider.MediaStore
import android.view.ViewGroup
import android.webkit.WebView
import androidx.core.content.IntentCompat
import androidx.test.core.app.ActivityScenario
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import androidx.test.uiautomator.By
import androidx.test.uiautomator.UiDevice
import androidx.test.uiautomator.Until
import java.util.concurrent.CopyOnWriteArrayList
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith

/**
 * Fährt die App auf einem Emulator gegen ein laufendes Multimarkt.
 * Adresse und Token kommen aus den Argumenten `server` und `token`.
 */
@RunWith(AndroidJUnit4::class)
class AppTest {
    private val instrumentation = InstrumentationRegistry.getInstrumentation()
    private val context = instrumentation.targetContext
    private val device = UiDevice.getInstance(instrumentation)
    private val arguments = InstrumentationRegistry.getArguments()
    private val server = checkNotNull(arguments.getString("server"))
    private val token = checkNotNull(arguments.getString("token"))
    private val outside = OutsideApps(context)
    private lateinit var scenario: ActivityScenario<MainActivity>

    @Before
    fun freshStart() {
        setServer(null)
        instrumentation.addMonitor(outside)
    }

    @After
    fun close() {
        instrumentation.removeMonitor(outside)
        if (::scenario.isInitialized) scenario.close()
    }

    @Test
    fun adresseEinrichtenUndAnmelden() {
        scenario = ActivityScenario.launch(MainActivity::class.java)
        val address = device.wait(Until.findObject(By.res(context.packageName, "address")), WAIT)
        screenshot("1-einrichten")

        // Hier antwortet niemand: Die App bleibt stehen und sagt, warum.
        address.text = "http://10.0.2.2:9"
        tapConnect()
        assertNotNull(device.wait(Until.findObject(By.res(context.packageName, "setup_error")), WAIT))

        device.findObject(By.res(context.packageName, "address")).text = server.removePrefix("http://")
        tapConnect()
        waitFor("Multimarkt", "document.readyState === 'complete' && location.origin === '$server'")
        js("localStorage.clear(); location.reload(); true")
        waitFor("Zugangsabfrage", "document.body.innerText.includes('Zugriffstoken')")
        js("localStorage.setItem('resale_os_access_token', '$token'); location.assign('/'); true")
        waitFor("Startseite", "document.querySelector('nav') !== null")
        screenshot("2-heute")
    }

    @Test
    fun geteiltesFotoWirdZumArtikel() {
        openApp()
        val photo = galleryPhoto()
        scenario.onActivity {
            it.startActivity(
                Intent(it, MainActivity::class.java)
                    .setAction(Intent.ACTION_SEND)
                    .setType("image/jpeg")
                    .putExtra(Intent.EXTRA_STREAM, photo),
            )
        }
        waitFor("Foto im Formular", "location.pathname === '/new' && ${hasPhoto(1)}")
        waitFor("Vorschau", "[...document.images].some((i) => i.src.startsWith('blob:') && i.naturalWidth === 640)")
        screenshot("3-geteiltes-foto")

        // Ein zweites kommt zum offenen Formular dazu, statt es zu ersetzen.
        scenario.onActivity {
            it.startActivity(
                Intent(it, MainActivity::class.java)
                    .setAction(Intent.ACTION_SEND_MULTIPLE)
                    .setType("image/jpeg")
                    .putParcelableArrayListExtra(Intent.EXTRA_STREAM, arrayListOf(photo)),
            )
        }
        waitFor("zweites Foto", hasPhoto(2))

        js("[...document.querySelectorAll('button')].find((b) => b.innerText.trim() === 'Analysieren').click(); true")
        waitFor("angelegter Artikel", "location.pathname.startsWith('/items/')")
        screenshot("4-artikel")
    }

    @Test
    fun kameraUndGalerie() {
        openApp("/new")
        waitFor("Formular", "document.body.innerText.includes('Aus der Galerie')")

        tap("Fotos aufnehmen")
        waitFor("Kamerafoto", hasPhoto(1))
        assertEquals(MediaStore.ACTION_IMAGE_CAPTURE, outside.opened.last().action)

        outside.galleryPhoto = galleryPhoto()
        tap("Aus der Galerie")
        waitFor("Galeriefoto", hasPhoto(2))
        val gallery = outside.opened.last()
        assertEquals(Intent.ACTION_GET_CONTENT, gallery.action)
        assertTrue(gallery.getBooleanExtra(Intent.EXTRA_ALLOW_MULTIPLE, false))
    }

    @Test
    fun dateienSpeichernUndTeilen() {
        openApp()
        val name = "probe-${System.currentTimeMillis()}.csv"
        // Wie im Frontend: klicken, entfernen und die Adresse sofort freigeben.
        js(
            """
            const url = URL.createObjectURL(new Blob(['a;b\n1;2\n'], { type: 'text/csv' }));
            const link = document.createElement('a');
            link.href = url; link.download = '$name';
            document.body.appendChild(link); link.click(); link.remove(); URL.revokeObjectURL(url); true
            """,
        )
        waitUntil("Datei in Downloads") { downloaded(name) == "a;b\n1;2\n" }

        js(
            """
            const files = ['01.jpg', '02.jpg'].map((n) => new File([n], n, { type: 'image/jpeg' }));
            window.probe = navigator.canShare({ files }) ? 'offen' : 'nein';
            navigator.share({ files }).then(() => { window.probe = 'geteilt'; }, (e) => { window.probe = String(e); }); true
            """,
        )
        waitFor("Teilen", "window.probe === 'geteilt'")
        val chooser = outside.opened.last { it.action == Intent.ACTION_CHOOSER }
        val target = checkNotNull(IntentCompat.getParcelableExtra(chooser, Intent.EXTRA_INTENT, Intent::class.java))
        assertEquals(Intent.ACTION_SEND_MULTIPLE, target.action)
        val uris = checkNotNull(IntentCompat.getParcelableArrayListExtra(target, Intent.EXTRA_STREAM, Uri::class.java))
        val contents = uris.map { uri -> context.contentResolver.openInputStream(uri)!!.use { String(it.readBytes()) } }
        assertEquals(listOf("01.jpg", "02.jpg"), contents)
    }

    @Test
    fun fremdeSeitenOeffnenAusserhalb() {
        openApp("/bestand")
        js(
            """
            const a = document.createElement('a');
            a.href = 'https://example.com/x'; a.target = '_blank'; a.rel = 'noopener noreferrer'; a.textContent = 'Fremde Seite';
            a.style = 'position:fixed;inset:30% 10% auto;padding:40px;z-index:999;background:#fff';
            document.body.append(a); true
            """,
        )
        tap("Fremde Seite")
        waitUntil("Browser") { outside.opened.any { it.action == Intent.ACTION_VIEW && it.dataString == "https://example.com/x" } }
        assertEquals("\"/bestand\"", js("location.pathname"))
    }

    @Test
    fun meldungWennDerServerAusIst() {
        setServer("http://10.0.2.2:9")
        scenario = ActivityScenario.launch(MainActivity::class.java)
        assertNotNull(device.wait(Until.findObject(By.res(context.packageName, "retry")), WAIT))
        screenshot("5-nicht-erreichbar")
        device.findObject(By.res(context.packageName, "change")).click()
        assertNotNull(device.wait(Until.findObject(By.res(context.packageName, "address")), WAIT))
    }

    // --- Hilfen ---------------------------------------------------------------

    private fun openApp(path: String = "/") {
        setServer(server)
        scenario = ActivityScenario.launch(MainActivity::class.java)
        waitFor("Multimarkt", "document.readyState === 'complete' && location.origin === '$server'")
        // Die Marke verschwindet erst mit der neuen Seite. Sonst zählte noch die alte als geladen.
        js("window.vorher = true; localStorage.setItem('resale_os_access_token', '$token'); location.assign('$path'); true")
        waitFor("angemeldet", "!window.vorher && location.pathname === '$path' && document.querySelector('nav') !== null")
    }

    /** Nicht am Text erkennbar: „Titelbild“ steht auch im leeren Formular. */
    private fun hasPhoto(number: Int) = "document.querySelector('[aria-label=\"Foto $number entfernen\"]') !== null"

    private fun setServer(origin: String?) {
        val editor = context.getSharedPreferences("server", Context.MODE_PRIVATE).edit()
        if (origin == null) editor.clear() else editor.putString("origin", origin)
        editor.commit()
    }

    private fun tapConnect() = device.findObject(By.res(context.packageName, "connect")).click()

    /** Ein echter Tipp. Ohne ihn öffnet die WebView weder Dateiauswahl noch neue Seiten. */
    private fun tap(label: String) {
        val find = "[...document.querySelectorAll('button, a')].find((e) => e.innerText.includes('$label'))"
        js("$find.scrollIntoView({ block: 'center' }); true")
        Thread.sleep(1_000)
        val spot = checkNotNull(
            js("const r = $find.getBoundingClientRect(); [r.x + r.width / 2, r.y + r.height / 2].map((v) => v * devicePixelRatio).join(' ')"),
        ).trim('"').split(' ').map { it.toFloat().toInt() }
        val corner = IntArray(2)
        scenario.onActivity { it.findViewById<ViewGroup>(R.id.web_container).getChildAt(0).getLocationOnScreen(corner) }
        device.click(corner[0] + spot[0], corner[1] + spot[1])
    }

    private fun js(script: String): String? {
        val done = CountDownLatch(1)
        var value: String? = null
        // Ein eigener Block je Aufruf, damit sich `const` nicht in die Quere kommt.
        val code = "{ $script }"
        scenario.onActivity { activity ->
            val web = activity.findViewById<ViewGroup>(R.id.web_container).getChildAt(0) as? WebView
            if (web == null) done.countDown() else web.evaluateJavascript(code) { value = it; done.countDown() }
        }
        done.await(10, TimeUnit.SECONDS)
        return value
    }

    private fun waitFor(what: String, condition: String) = waitUntil(what) { js("Boolean($condition)") == "true" }

    private fun waitUntil(what: String, condition: () -> Boolean) {
        val end = System.currentTimeMillis() + WAIT
        while (System.currentTimeMillis() < end) {
            if (condition()) return
            Thread.sleep(250)
        }
        screenshot("fehler-${what.replace(' ', '-')}")
        val page = js("location.href + ' ' + document.body.innerText.slice(0, 400)")
        throw AssertionError("$what kam nicht. Seite: $page, geöffnet: ${outside.opened}, vorn: ${foreground()}")
    }

    /** Liegt ein fremdes Fenster über der App, gehen Tipps ins Leere. */
    private fun foreground() = device.executeShellCommand("dumpsys window").lines().filter { "mCurrentFocus" in it }.joinToString { it.trim() }

    private fun screenshot(name: String) {
        Thread.sleep(700)
        device.executeShellCommand("screencap -p /sdcard/Download/$name.png")
    }

    private fun galleryPhoto(): Uri {
        val values = ContentValues().apply {
            put(MediaStore.Images.Media.DISPLAY_NAME, "galerie-${System.nanoTime()}.jpg")
            put(MediaStore.Images.Media.MIME_TYPE, "image/jpeg")
        }
        val uri = checkNotNull(context.contentResolver.insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, values))
        context.contentResolver.openOutputStream(uri)!!.use { writePhoto(it, Color.rgb(180, 90, 40)) }
        return uri
    }

    private fun downloaded(name: String): String? = context.contentResolver.query(
        MediaStore.Downloads.EXTERNAL_CONTENT_URI,
        arrayOf(MediaStore.Downloads._ID),
        "${MediaStore.Downloads.DISPLAY_NAME} = ? AND ${MediaStore.Downloads.IS_PENDING} = 0",
        arrayOf(name),
        null,
    )?.use { cursor ->
        if (!cursor.moveToFirst()) return@use null
        val uri = Uri.withAppendedPath(MediaStore.Downloads.EXTERNAL_CONTENT_URI, cursor.getString(0))
        context.contentResolver.openInputStream(uri)?.use { String(it.readBytes()) }
    }

    /** Spielt Kamera, Galerie, Browser und Teilen-Menü und merkt sich, was die App öffnen wollte. */
    private class OutsideApps(private val context: Context) : Instrumentation.ActivityMonitor() {
        val opened = CopyOnWriteArrayList<Intent>()
        var galleryPhoto: Uri? = null

        override fun onStartActivity(intent: Intent): ActivityResult? {
            if (intent.component?.packageName == context.packageName) return null
            opened += intent
            return when (intent.action) {
                MediaStore.ACTION_IMAGE_CAPTURE -> {
                    val target = checkNotNull(IntentCompat.getParcelableExtra(intent, MediaStore.EXTRA_OUTPUT, Uri::class.java))
                    context.contentResolver.openOutputStream(target)!!.use { writePhoto(it, Color.rgb(40, 90, 180)) }
                    ActivityResult(Activity.RESULT_OK, null)
                }
                Intent.ACTION_GET_CONTENT -> ActivityResult(Activity.RESULT_OK, Intent().setData(galleryPhoto))
                else -> ActivityResult(Activity.RESULT_CANCELED, null)
            }
        }
    }

    private companion object {
        const val WAIT = 40_000L

        fun writePhoto(out: java.io.OutputStream, color: Int) {
            Bitmap.createBitmap(640, 480, Bitmap.Config.ARGB_8888).apply { eraseColor(color) }
                .compress(Bitmap.CompressFormat.JPEG, 85, out)
        }
    }
}
