import { Link } from 'react-router-dom';
import { itemsApi } from '../api/items';
import type { ReviewQueue, ReviewQueueEntry } from '../api/types';
import { reviewAction, reviewKindLabel } from '../lib/review-queue';
import { Button, Card, Icon, SectionLabel } from '../ui';

export function ReviewQueueSection({
  queue,
  onRetry,
}: {
  queue: ReviewQueue;
  onRetry: () => void;
}) {
  if (queue.entries.length === 0) return null;
  return (
    <section aria-label="Zu prüfen" className="space-y-2">
      <SectionLabel>Zu prüfen · {queue.entries.length}</SectionLabel>
      {queue.entries.map((entry) => (
        <ReviewRow key={entry.item.id} entry={entry} onRetry={onRetry} />
      ))}
    </section>
  );
}

function ReviewRow({ entry, onRetry }: { entry: ReviewQueueEntry; onRetry: () => void }) {
  const failed = entry.kind === 'failed';
  return (
    <Card className="p-3 flex items-center gap-3">
      {entry.thumbnailUrl ? (
        <img src={entry.thumbnailUrl} alt="" className="w-14 h-14 rounded-control object-cover border border-line shrink-0" />
      ) : (
        <span className="w-14 h-14 rounded-control bg-surface-hover border border-line shrink-0 flex items-center justify-center text-ink-faint">
          <Icon name="camera" size={20} />
        </span>
      )}
      <div className="min-w-0 flex-1">
        <Link to={`/items/${entry.item.id}?review=1`} className="tw-tap text-body font-semibold text-ink block">
          <span className="block truncate">{entry.item.title ?? 'Unbenannter Artikel'}</span>
        </Link>
        <p className={`text-label ${failed ? 'text-danger' : 'text-ink-muted'}`}>
          {reviewKindLabel(entry.kind)}
          {failed && entry.analysisError ? ` · ${entry.analysisError}` : ''}
        </p>
      </div>
      {failed ? (
        <Button
          size="sm"
          variant="secondary"
          onClick={() => {
            void itemsApi.retryAnalysis(entry.item.id).then(onRetry);
          }}
        >
          Erneut analysieren
        </Button>
      ) : (
        <Link
          to={`/items/${entry.item.id}?review=1`}
          className="shrink-0 inline-flex items-center gap-1 h-11 sm:h-8 px-3 rounded-full bg-accent-soft text-accent text-label"
        >
          {reviewAction(entry.kind)}
          <Icon name="chevronRight" size={14} strokeWidth={2.4} />
        </Link>
      )}
    </Card>
  );
}
