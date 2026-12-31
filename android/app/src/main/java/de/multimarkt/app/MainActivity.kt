package de.multimarkt.app

import android.annotation.SuppressLint
import android.app.Activity
import android.content.ActivityNotFoundException
import android.content.ClipData
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.Color
import android.net.Uri
import android.os.Bundle
import android.provider.MediaStore
import android.view.View
import android.view.inputmethod.EditorInfo
import android.view.inputmethod.InputMethodManager
import android.webkit.RenderProcessGoneDetail
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Button
import android.widget.EditText
import android.widget.FrameLayout
import android.widget.TextView
import android.widget.Toast
import androidx.activity.ComponentActivity
import androidx.activity.addCallback
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.core.content.IntentCompat
import androidx.core.content.edit
import androidx.core.graphics.ColorUtils
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.isVisible
import androidx.core.view.updatePadding
import java.io.IOException
import java.util.concurrent.Executors

/**
 * Zeigt das eigene Multimarkt in einer WebView. Die Oberfläche kommt vom
 * Server, ein Deploy dort braucht also keine neue App. Die App liefert dazu,
 * was am Handy sonst fehlt: Kamera, Galerie, Teilen in beide Richtungen,
 * Downloads und eine verständliche Meldung, wenn der PC aus ist.
 */
class MainActivity : ComponentActivity(), WebBridge.Host {

    private val worker = Executors.newSingleThreadExecutor()
    private val files by lazy { PhotoFiles(applicationContext) }
    private val preferences by lazy { getSharedPreferences("server", MODE_PRIVATE) }

    private lateinit var root: View
    private lateinit var container: FrameLayout
    private lateinit var setup: View
    private lateinit var error: View
    private lateinit var address: EditText
    private lateinit var setupError: TextView
    private lateinit var connect: Button

    private var origin: String? = null
    private var webView: WebView? = null
    private var bridge: WebBridge? = null

    /** Geteilte Fotos, die kamen, bevor eine Adresse eingerichtet war. */
    private val early = mutableListOf<IncomingPhoto>()

    private var fileCallback: ValueCallback<Array<Uri>>? = null
    private var cameraPhoto: Uri? = null
    private val filePicker = registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { result ->
        val chosen = if (result.resultCode == Activity.RESULT_OK) chosenFiles(result.data) else emptyList()
        fileCallback?.onReceiveValue(chosen.toTypedArray())
        fileCallback = null
        cameraPhoto = null
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        setContentView(R.layout.activity_main)
        root = findViewById(R.id.root)
        container = findViewById(R.id.web_container)
        setup = findViewById(R.id.setup)
        error = findViewById(R.id.error)
        address = findViewById(R.id.address)
        setupError = findViewById(R.id.setup_error)
        connect = findViewById(R.id.connect)

        ViewCompat.setOnApplyWindowInsetsListener(root) { view, insets ->
            val bars = insets.getInsets(
                WindowInsetsCompat.Type.systemBars() or
                    WindowInsetsCompat.Type.displayCutout() or
                    WindowInsetsCompat.Type.ime(),
            )
            view.updatePadding(bars.left, bars.top, bars.right, bars.bottom)
            WindowInsetsCompat.CONSUMED
        }
        onPageColor(getColor(R.color.bg))

        connect.setOnClickListener { checkAddress() }
        address.setOnEditorActionListener { _, action, _ ->
            (action == EditorInfo.IME_ACTION_GO).also { if (it) checkAddress() }
        }
        findViewById<View>(R.id.retry).setOnClickListener { webView?.reload() }
        findViewById<View>(R.id.change).setOnClickListener { showSetup() }
        onBackPressedDispatcher.addCallback(this) {
            val web = webView
            when {
                setup.isVisible && web != null -> setup.isVisible = false
                !setup.isVisible && web?.canGoBack() == true -> web.goBack()
                else -> {
                    isEnabled = false
                    onBackPressedDispatcher.onBackPressed()
                    isEnabled = true
                }
            }
        }

        worker.execute { files.removeOld() }
        origin = preferences.getString(KEY_ORIGIN, null)
        val fresh = savedInstanceState == null
        val known = origin
        if (known == null) {
            showSetup()
        } else {
            openServer(known, savedInstanceState?.getString(KEY_URL) ?: startPage(known, intent))
        }
        if (fresh) handleIntent(intent)
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        if (intent.action == ACTION_NEW_ITEM) origin?.let { webView?.loadUrl("$it$NEW_ITEM_PATH") }
        handleIntent(intent)
    }

    override fun onSaveInstanceState(outState: Bundle) {
        super.onSaveInstanceState(outState)
        outState.putString(KEY_URL, webView?.url)
    }

    override fun onDestroy() {
        fileCallback?.onReceiveValue(null)
        webView?.destroy()
        worker.shutdown()
        super.onDestroy()
    }

    // --- Einstieg -----------------------------------------------------------

    private fun startPage(origin: String, intent: Intent): String =
        if (intent.action == ACTION_NEW_ITEM) "$origin$NEW_ITEM_PATH" else "$origin/"

    private fun handleIntent(intent: Intent) {
        // Aus der Übersicht geöffnet: Android wiederholt den alten Auftrag, die Fotos sind aber längst da.
        if (intent.flags and Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY != 0) return
        when (intent.action) {
            ACTION_CHANGE_SERVER -> showSetup()
            Intent.ACTION_SEND, Intent.ACTION_SEND_MULTIPLE -> receivePhotos(sharedUris(intent))
        }
    }

    private fun sharedUris(intent: Intent): List<Uri> =
        if (intent.action == Intent.ACTION_SEND_MULTIPLE) {
            IntentCompat.getParcelableArrayListExtra(intent, Intent.EXTRA_STREAM, Uri::class.java).orEmpty()
        } else {
            listOfNotNull(IntentCompat.getParcelableExtra(intent, Intent.EXTRA_STREAM, Uri::class.java))
        }

    private fun receivePhotos(uris: List<Uri>) {
        // Nur content://. Eine fremde App könnte sonst mit file:// auf eigene Dateien der App zeigen.
        val readable = uris.filter { it.scheme == "content" && it.authority != "$packageName.files" }
        if (readable.isEmpty()) return
        worker.execute {
            val photos = try {
                readable.map(files::readIncoming)
            } catch (_: IOException) {
                null
            } catch (_: SecurityException) {
                null
            }
            runOnUiThread {
                val web = webView
                when {
                    photos == null -> toast(getString(R.string.photos_failed))
                    web == null -> early += photos
                    else -> {
                        // Ist das Formular schon offen, kommen die Fotos dort dazu.
                        val formOpen = Uri.parse(web.url.orEmpty()).path == NEW_ITEM_PATH
                        bridge?.offer(photos, now = formOpen)
                        if (!formOpen) web.loadUrl("$origin$NEW_ITEM_PATH")
                    }
                }
            }
        }
    }

    // --- Adresse einrichten ---------------------------------------------------

    private fun showSetup() {
        if (address.text.isEmpty()) address.setText(origin.orEmpty())
        setupError.isVisible = false
        setup.isVisible = true
        address.requestFocus()
    }

    private fun checkAddress() {
        val candidates = ServerAddress.candidates(address.text.toString())
        connect.isEnabled = false
        connect.setText(R.string.setup_checking)
        setupError.isVisible = false
        worker.execute {
            val result = ServerCheck.find(candidates)
            runOnUiThread {
                connect.isEnabled = true
                connect.setText(R.string.setup_connect)
                when (result) {
                    is ServerCheck.Result.Failed -> {
                        setupError.setText(result.message)
                        setupError.isVisible = true
                    }
                    is ServerCheck.Result.Found -> {
                        preferences.edit { putString(KEY_ORIGIN, result.origin) }
                        getSystemService(InputMethodManager::class.java).hideSoftInputFromWindow(address.windowToken, 0)
                        setup.isVisible = false
                        openServer(result.origin, result.origin + if (early.isEmpty()) "/" else NEW_ITEM_PATH)
                    }
                }
            }
        }
    }

    // --- WebView ----------------------------------------------------------------

    @SuppressLint("SetJavaScriptEnabled")
    private fun openServer(origin: String, url: String) {
        webView?.let { old ->
            container.removeView(old)
            old.destroy()
        }
        this.origin = origin
        val web = WebView(this)
        web.setBackgroundColor(Color.TRANSPARENT)
        web.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            allowFileAccess = false
            allowContentAccess = false
            mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
        }
        web.webViewClient = PageClient(origin)
        web.webChromeClient = FileChooserClient()
        container.addView(web, FrameLayout.LayoutParams(MATCH, MATCH))
        webView = web
        bridge = WebBridge(applicationContext, files, worker, this).also {
            it.attach(web, origin)
            it.offer(early.toList(), now = false)
            early.clear()
        }
        web.loadUrl(url)
    }

    private inner class PageClient(private val origin: String) : WebViewClient() {
        private var failed = false

        override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
            if (!request.isForMainFrame || isAppPage(request.url)) return false
            openOutside(request.url)
            return true
        }

        /** Einzelne Dateien des Servers öffnen im Browser, sonst wäre die App dahinter weg. */
        private fun isAppPage(url: Uri): Boolean {
            val path = url.path.orEmpty()
            return ServerAddress.originOf(url.toString()) == origin &&
                !path.startsWith("/uploads/") &&
                !path.startsWith("/api/")
        }

        override fun onPageStarted(view: WebView, url: String, favicon: Bitmap?) {
            failed = false
        }

        override fun onPageFinished(view: WebView, url: String) {
            error.isVisible = failed
        }

        override fun onReceivedError(view: WebView, request: WebResourceRequest, detail: WebResourceError) {
            if (request.isForMainFrame) fail()
        }

        override fun onReceivedHttpError(view: WebView, request: WebResourceRequest, response: WebResourceResponse) {
            // Läuft der Container nicht, antwortet der Proxy von Coolify mit 502 bis 504 oder 404.
            if (request.isForMainFrame) fail()
        }

        private fun fail() {
            failed = true
            findViewById<TextView>(R.id.error_text).text = getString(R.string.error_text, origin)
            error.isVisible = true
        }

        override fun onRenderProcessGone(view: WebView, detail: RenderProcessGoneDetail): Boolean {
            // Android hat der Seite den Speicher weggenommen. Neu laden statt abstürzen.
            if (view === webView) openServer(origin, view.url ?: "$origin/")
            return true
        }
    }

    private fun openOutside(url: Uri) {
        if (url.scheme !in OUTSIDE_SCHEMES) return
        start(Intent(Intent.ACTION_VIEW, url).addCategory(Intent.CATEGORY_BROWSABLE))
    }

    private fun start(intent: Intent): Boolean = try {
        startActivity(intent)
        true
    } catch (_: ActivityNotFoundException) {
        toast(getString(R.string.no_app))
        false
    }

    // --- Kamera und Galerie -------------------------------------------------------

    private inner class FileChooserClient : WebChromeClient() {
        override fun onShowFileChooser(
            view: WebView,
            callback: ValueCallback<Array<Uri>>,
            params: FileChooserParams,
        ): Boolean {
            fileCallback?.onReceiveValue(null)
            fileCallback = callback
            val types = params.acceptTypes.filter { it.isNotBlank() }
            val multiple = params.mode == FileChooserParams.MODE_OPEN_MULTIPLE
            val images = types.any { it.startsWith("image/") }
            val intent = when {
                images && params.isCaptureEnabled -> cameraIntent()
                // Ein einzelnes Bild, etwa ein Beleg: Kamera und Dateien zur Wahl.
                images && !multiple -> Intent.createChooser(documentIntent(types, false), null)
                    .putExtra(Intent.EXTRA_INITIAL_INTENTS, arrayOf(cameraIntent()))
                else -> documentIntent(types, multiple)
            }
            try {
                filePicker.launch(intent)
            } catch (_: ActivityNotFoundException) {
                fileCallback = null
                callback.onReceiveValue(null)
                toast(getString(R.string.no_app))
            }
            return true
        }
    }

    private fun cameraIntent(): Intent {
        val photo = files.newCameraPhoto()
        cameraPhoto = photo
        return Intent(MediaStore.ACTION_IMAGE_CAPTURE)
            .putExtra(MediaStore.EXTRA_OUTPUT, photo)
            .addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION or Intent.FLAG_GRANT_READ_URI_PERMISSION)
            .apply { clipData = ClipData.newRawUri(null, photo) }
    }

    private fun documentIntent(types: List<String>, multiple: Boolean): Intent =
        Intent(Intent.ACTION_GET_CONTENT)
            .addCategory(Intent.CATEGORY_OPENABLE)
            .setType(types.singleOrNull { it.contains('/') } ?: if (types.all { it.startsWith("image/") } && types.isNotEmpty()) "image/*" else "*/*")
            .putExtra(Intent.EXTRA_ALLOW_MULTIPLE, multiple)
            .apply { if (types.size > 1) putExtra(Intent.EXTRA_MIME_TYPES, types.filter { it.contains('/') }.toTypedArray()) }

    /** Galerie und Dateien liefern Adressen mit, die Kamera schreibt in die vorbereitete Datei. */
    private fun chosenFiles(data: Intent?): List<Uri> {
        val clip = data?.clipData
        val picked = when {
            clip != null -> (0 until clip.itemCount).mapNotNull { clip.getItemAt(it).uri }
            else -> listOfNotNull(data?.data)
        }
        return picked.ifEmpty { listOfNotNull(cameraPhoto) }
    }

    // --- Aufträge der Seite ---------------------------------------------------------

    override fun onShare(uris: List<Uri>, mime: String, title: String, text: String): Boolean {
        val intent = if (uris.size > 1) {
            Intent(Intent.ACTION_SEND_MULTIPLE).putParcelableArrayListExtra(Intent.EXTRA_STREAM, ArrayList(uris))
        } else {
            Intent(Intent.ACTION_SEND).apply { uris.firstOrNull()?.let { putExtra(Intent.EXTRA_STREAM, it) } }
        }
        intent.type = if (mime.startsWith("image/")) "image/*" else mime
        if (title.isNotEmpty()) intent.putExtra(Intent.EXTRA_SUBJECT, title)
        if (text.isNotEmpty()) intent.putExtra(Intent.EXTRA_TEXT, text)
        if (uris.isNotEmpty()) {
            intent.clipData = ClipData.newRawUri(null, uris.first()).apply {
                uris.drop(1).forEach { addItem(ClipData.Item(it)) }
            }
            intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        }
        return start(Intent.createChooser(intent, null))
    }

    override fun onSaved(name: String, success: Boolean) =
        toast(getString(if (success) R.string.saved else R.string.save_failed, name))

    override fun onPageColor(color: Int) {
        root.setBackgroundColor(color)
        val light = ColorUtils.calculateLuminance(color) > 0.5
        WindowCompat.getInsetsController(window, root).apply {
            isAppearanceLightStatusBars = light
            isAppearanceLightNavigationBars = light
        }
    }

    private fun toast(text: String) = Toast.makeText(this, text, Toast.LENGTH_LONG).show()

    private companion object {
        const val KEY_ORIGIN = "origin"
        const val KEY_URL = "url"
        const val NEW_ITEM_PATH = "/new"
        const val ACTION_NEW_ITEM = "de.multimarkt.app.NEW_ITEM"
        const val ACTION_CHANGE_SERVER = "de.multimarkt.app.CHANGE_SERVER"
        const val MATCH = FrameLayout.LayoutParams.MATCH_PARENT
        val OUTSIDE_SCHEMES = setOf("http", "https", "mailto", "tel")
    }
}
