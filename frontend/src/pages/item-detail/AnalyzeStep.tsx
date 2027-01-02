import { useState } from 'react';
import { CaptureProgress } from '../../components/CaptureProgress';
import { PhotoCapture } from '../../components/PhotoCapture';
import { Button, Notice, SectionLabel } from '../../ui';

export function AnalyzeStep({
  itemId,
  analyzing,
  failed,
  analysisError,
  busy,
  onAnalyze,
  onRetry,
}: {
  itemId: string;
  analyzing: boolean;
  failed?: boolean;
  analysisError?: string | null;
  busy: boolean;
  onAnalyze: (files: File[], onProgress?: (fraction: number) => void) => Promise<void>;
  onRetry?: () => Promise<void>;
}) {
  const [photos, setPhotos] = useState<File[]>([]);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploaded, setUploaded] = useState(false);

  const start = async () => {
    setUploadProgress(0);
    setUploaded(false);
    await onAnalyze(photos, (fraction) => {
      setUploadProgress(fraction);
      if (fraction >= 0.999) setUploaded(true);
    });
  };

  if (failed) {
    return (
      <section aria-label="Analyse fehlgeschlagen" className="space-y-3">
        <Notice tone="danger">{analysisError ?? 'Die Analyse ist fehlgeschlagen. Der Artikel bleibt erhalten.'}</Notice>
        <Button size="lg" block loading={busy} onClick={() => void onRetry?.()}>
          Erneut analysieren
        </Button>
      </section>
    );
  }

  if (analyzing) {
    return <CaptureProgress stage="analyzing" leaveHint />;
  }

  return (
    <section aria-label="Fotos hinzufügen" className="space-y-3">
      <SectionLabel>Fotos hinzufügen</SectionLabel>
      <PhotoCapture files={photos} onChange={setPhotos} itemId={itemId} />
      <div className="sticky bottom-above-nav z-10 -mx-4 px-4 pt-3 pb-6 sm:pb-3 bg-gradient-to-t from-bg via-bg/95 to-transparent space-y-2">
        {busy && (
          <CaptureProgress
            stage={uploaded ? 'analyzing' : 'uploading'}
            uploadPercent={uploadProgress * 100}
          />
        )}
        <Button size="lg" block icon="sparkle" loading={busy} disabled={photos.length === 0} onClick={() => void start()}>
          {busy && uploaded ? 'KI analysiert…' : busy ? `Lädt hoch… ${Math.round(uploadProgress * 100)} %` : 'Analysieren'}
        </Button>
      </div>
    </section>
  );
}
