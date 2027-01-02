import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { markdownApi, type MarkdownTask } from '../api/markdown';
import { worklistApi } from '../api/worklist';
import type { ItemListEntry, ReviewQueue, Worklist, WorklistBundleEntry } from '../api/types';
import { DetectedSalesSection } from '../components/DetectedSalesSection';
import { HandoverSection } from '../components/HandoverSection';
import { ItemRow } from '../components/ItemRow';
import { ReservationSection } from '../components/ReservationSection';
import { ReviewQueueSection } from '../components/ReviewQueueSection';
import { MarkdownTaskList } from '../components/MarkdownTaskList';
import { ListSkeleton } from '../components/Skeleton';
import { useToast } from '../components/Toast';
import { useItems } from '../contexts/ItemsContext';
import { ButtonLink, Card, EmptyState, Icon, Notice, PageHeader, SectionLabel, type IconName } from '../ui';
import { formatEuro, realizedPrice } from '../lib/format';
import { dueReservations } from '../lib/reservation';
import { localSlotEntries, reasonMeta, REASON_ACTION, slotTitle, TODO_ORDER, type TodoSlot } from '../lib/todo';

export function HeutePage() {
  const { entries, worklist, error, refresh, pendingCount: todo } = useItems();
  const toast = useToast();
  const [tasks, setTasks] = useState<MarkdownTask[]>([]);
  const [attentionCount, setAttentionCount] = useState(0);
  const [detectedCount, setDetectedCount] = useState(0);
  const [reviewQueue, setReviewQueue] = useState<ReviewQueue | null>(null);

  const loadReview = () => {
    worklistApi
      .review()
      .then(setReviewQueue)
      .catch(() => setReviewQueue({ entries: [], counts: { failed: 0, running: 0, review: 0, listing: 0 } }));
  };

  useEffect(() => {
    refresh();
    loadReview();
  }, [refresh]);

  useEffect(() => {
    if (!reviewQueue?.counts.running) return;
    const interval = setInterval(() => {
      loadReview();
      refresh();
    }, 3000);
    return () => clearInterval(interval);
  }, [reviewQueue?.counts.running, refresh]);

  useEffect(() => {
    let active = true;
    Promise.all([markdownApi.tasks(), markdownApi.attention()])
      .then(([nextTasks, attention]) => {
        if (!active) return;
        setTasks(nextTasks);
        setAttentionCount(attention.length);
      })
      .catch(() => {
        if (!active) return;
        setTasks([]);
        setAttentionCount(0);
      });
    return () => {
      active = false;
    };
  }, [entries]);

  const sections = entries && worklist ? buildSections(worklist, entries) : [];

  const handovers = worklist?.handovers ?? [];
  const reservations = entries ? dueReservations(entries) : [];
  const waiting = todo - handovers.length - reservations.length;

  const listed = entries?.filter((e) => e.item.status === 'LISTED') ?? [];
  const pipeline = listed.reduce((s, e) => s + (e.listings[0]?.sellingPrice ?? 0), 0);
  const sold = entries?.filter((e) => e.item.status === 'SOLD') ?? [];
  const revenue = sold.reduce((s, e) => s + realizedPrice(e), 0);

  return (
    <div className="max-w-2xl mx-auto px-4 pt-6 pb-8 space-y-6">
      <PageHeader
        title="Heute"
        subtitle={
          entries === null
            ? error
              ? undefined
              : 'Lädt…'
            : (() => {
                const analyzing = entries.filter((e) => e.item.status === 'ANALYZING').length;
                const reviewOpen = reviewQueue?.entries.length ?? 0;
                if (todo === 0 && analyzing === 0 && tasks.length === 0 && attentionCount === 0 && detectedCount === 0 && reviewOpen === 0) return 'Nichts zu tun.';
                const parts: string[] = [];
                if (detectedCount > 0) parts.push(`${detectedCount} ${detectedCount === 1 ? 'Verkauf erkannt' : 'Verkäufe erkannt'}`);
                if (handovers.length > 0) parts.push(`${handovers.length} zu verschicken`);
                if (reservations.length > 0) {
                  parts.push(`${reservations.length} ${reservations.length === 1 ? 'Reservierung läuft' : 'Reservierungen laufen'} ab`);
                }
                if (reviewOpen > 0) parts.push(`${reviewOpen} zu prüfen`);
                if (waiting > 0) parts.push(`${waiting} ${waiting === 1 ? 'Artikel wartet' : 'Artikel warten'}`);
                if (tasks.length > 0) parts.push(`${tasks.length} ${tasks.length === 1 ? 'Preis' : 'Preise'}`);
                if (attentionCount > 0) parts.push('Wiedervorlage');
                if (analyzing > 0) parts.push(`${analyzing} wird analysiert`);
                return parts.join(' · ');
              })()
        }
      />

      {error && <Notice tone="danger" onRetry={refresh}>{error}</Notice>}

      <DetectedSalesSection onCount={setDetectedCount} onChanged={refresh} />

      <HandoverSection entries={handovers} onChanged={refresh} />

      <ReservationSection entries={reservations} onChanged={refresh} />

      {reviewQueue && (
        <ReviewQueueSection
          queue={reviewQueue}
          onRetry={() => {
            loadReview();
            refresh();
          }}
        />
      )}

      {entries === null && !error && <ListSkeleton />}

      {entries && entries.length === 0 && <Onboarding />}

      {(tasks.length > 0 || attentionCount > 0) && (
        <section aria-label="Preise und Wiedervorlage" className="space-y-3">
          {tasks.length > 0 && (
            <>
              <SectionLabel>Preise senken · {tasks.length}</SectionLabel>
              <MarkdownTaskList
                tasks={tasks}
                onDone={(result) => {
                  toast(result.message, result.applied ? 'success' : 'error');
                  refresh();
                }}
              />
            </>
          )}
          {attentionCount > 0 && (
            <ButtonLink to="/wiedervorlage" variant="secondary" block>
              Wiedervorlage · {attentionCount === 1 ? '1 Artikel' : `${attentionCount} Artikel`}
            </ButtonLink>
          )}
        </section>
      )}

      {entries && entries.length > 0 && (
        <div className="grid grid-cols-2 gap-2">
          <Stat icon="tag" label="Online" value={String(listed.length)} sub={pipeline > 0 ? formatEuro(pipeline, 0) : undefined} />
          <Stat icon="euro" label="Verkauft" value={String(sold.length)} sub={revenue > 0 ? formatEuro(revenue, 0) : undefined} />
        </div>
      )}

      {sections.map((sec) => (
        <section key={sec.slot} aria-label={sec.title}>
          <SectionLabel>
            {sec.title} · {sec.rows.length}
          </SectionLabel>
          <div className="space-y-2">{sec.rows}</div>
        </section>
      ))}

      {entries && entries.length > 0 && todo === 0 && tasks.length === 0 && attentionCount === 0 && detectedCount === 0 && (reviewQueue?.entries.length ?? 0) === 0 && (
        <EmptyState
          icon="check"
          title="Alles erledigt"
          text="Kein Artikel braucht gerade deine Aufmerksamkeit."
          action={<ButtonLink to="/new" icon="camera">Nächsten Artikel erfassen</ButtonLink>}
        />
      )}
    </div>
  );
}

function buildSections(worklist: Worklist, entries: ItemListEntry[]) {
  const groups = new Map(worklist.groups.map((g) => [g.id as TodoSlot, g.entries]));
  return TODO_ORDER.map((slot) => {
    const title = slotTitle(slot, worklist.staleOnlineDays);
    if (slot === 'AWAITING_CONFIRMATION' || slot === 'PRICE_MISSING' || slot === 'ANALYZING') {
      return { slot, title, rows: [] };
    }
    if (slot === 'PHOTOS') {
      const rows = localSlotEntries('PHOTOS', entries).map((e) => <ItemRow key={e.item.id} entry={e} action="Fotos" />);
      return { slot, title, rows };
    }
    const rows = (groups.get(slot) ?? []).map((e) =>
      e.kind === 'bundle' ? (
        <BundleRow key={e.bundle.id} entry={e} />
      ) : (
        <ItemRow
          key={e.item.id}
          entry={{ ...e, soldPrice: null }}
          action={REASON_ACTION[e.reason]}
          meta={reasonMeta(e)}
        />
      ),
    );
    return { slot, title, rows };
  }).filter((sec) => sec.rows.length > 0);
}

function BundleRow({ entry: { bundle, itemCount, reason } }: { entry: WorklistBundleEntry }) {
  return (
    <Link
      to={`/bundles/${bundle.id}`}
      className="group flex items-center gap-3 bg-surface border border-line rounded-card shadow-card p-3 hover:border-accent/40 outline-none focus-visible:ring-2 focus-visible:ring-accent"
    >
      <span className="w-14 h-14 rounded-control bg-surface-hover border border-line shrink-0 flex items-center justify-center text-ink-faint">
        <Icon name="layers" size={20} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-body font-semibold text-ink truncate">{bundle.title}</p>
        <p className="text-label font-normal text-ink-faint truncate">
          {itemCount === 1 ? '1 Artikel' : `${itemCount} Artikel`} · mindestens 2 nötig
        </p>
      </div>
      <span className="shrink-0 inline-flex items-center gap-1 h-8 px-3 rounded-full bg-accent text-accent-ink text-label">
        {REASON_ACTION[reason]}
        <Icon name="chevronRight" size={14} strokeWidth={2.4} />
      </span>
    </Link>
  );
}

function Stat({ icon, label, value, sub }: { icon: IconName; label: string; value: string; sub?: string }) {
  return (
    <Card className="p-3 flex items-center gap-3">
      <span className="w-9 h-9 rounded-control bg-accent-soft text-accent flex items-center justify-center">
        <Icon name={icon} size={17} />
      </span>
      <div className="min-w-0">
        <p className="text-title text-ink tabular-nums">
          {value}
          {sub && <span className="ml-1.5 text-label text-accent">{sub}</span>}
        </p>
        <p className="text-label font-normal text-ink-faint">{label}</p>
      </div>
    </Card>
  );
}

const STEPS: { icon: IconName; title: string; text: string }[] = [
  { icon: 'camera', title: 'Fotografieren', text: 'Artikel, Etikett oder Typenschild.' },
  { icon: 'sparkle', title: 'KI prüft', text: 'Titel, Zustand und Preis werden vorgeschlagen.' },
  { icon: 'copy', title: 'Inserieren', text: 'Preis prüfen, dann kopieren oder auf eBay einstellen.' },
];

function Onboarding() {
  return (
    <Card className="p-6 space-y-5">
      <div>
        <p className="text-title text-ink">Dein erster Artikel</p>
        <p className="text-body text-ink-muted">Foto machen, der Rest geht fast von selbst.</p>
      </div>
      <ol className="space-y-3">
        {STEPS.map((s, i) => (
          <li key={s.title} className="flex items-center gap-3">
            <span className="w-9 h-9 rounded-full bg-accent-soft text-accent flex items-center justify-center">
              <Icon name={s.icon} size={17} />
            </span>
            <div>
              <p className="text-body font-semibold text-ink">
                {i + 1}. {s.title}
              </p>
              <p className="text-label font-normal text-ink-faint">{s.text}</p>
            </div>
          </li>
        ))}
      </ol>
      <ButtonLink to="/new" block size="lg" icon="camera">
        Ersten Artikel erfassen
      </ButtonLink>
    </Card>
  );
}
