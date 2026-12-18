import { EBAY_FULFILLMENT_SCOPE_NOTICE } from '../../domain/ebay/fulfillment-scope';
import { readEbayOfferSyncSettings } from '../../domain/ebay/offer-sync';
import { readEbayOrderSyncSettings } from '../../domain/ebay/order-sync-settings';
import { readBackupSettings } from '../backup/backup-settings';

export type OpsSeverity = 'info' | 'warn' | 'error';

export interface OpsWarning {
  code: string;
  severity: OpsSeverity;
  message: string;
}

export interface OpsThresholds {
  diskWarnBytes: number;
  diskErrorBytes: number;
  backupMaxAgeMs: number;
  ebayRefreshWarnMs: number;
  jobGraceRatio: number;
}

export const DEFAULT_DISK_WARN_BYTES = 5 * 1024 * 1024 * 1024;
export const DEFAULT_DISK_ERROR_BYTES = 1 * 1024 * 1024 * 1024;
export const DEFAULT_BACKUP_MAX_AGE_MS = 26 * 60 * 60 * 1000;
export const DEFAULT_EBAY_REFRESH_WARN_MS = 14 * 24 * 60 * 60 * 1000;
export const DEFAULT_JOB_GRACE_RATIO = 0.25;

const DAY_MS = 24 * 60 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;

export interface JobFacts {
  key: string;
  label: string;
  enabled: boolean;
  intervalMs: number | null;
  nextRunAt: string | null;
  /** false: Redis war da, der Scheduler fehlt. null: Redis hat nicht geantwortet. */
  schedulerPresent: boolean | null;
  historyKnown: boolean;
  lastSuccessAt: string | null;
  lastFailureAt: string | null;
  lastFailureError: string | null;
  running: boolean;
}

export interface EbayFacts {
  known: boolean;
  connected: boolean;
  source: 'database' | 'environment' | null;
  health: 'ok' | 'error' | 'unknown';
  healthMessage: string | null;
  refreshExpiresAt: string | null;
  accessExpiresAt: string | null;
  accessRemainingMs: number | null;
  fulfillmentScope: 'granted' | 'missing' | 'unknown';
}

export type DiskKind = 'local' | 's3' | 'none';
export type DiskProblem = 'missing' | 'unreadable' | null;

export interface DiskFacts {
  id: 'backup' | 'photos';
  label: string;
  kind: DiskKind;
  path: string | null;
  freeBytes: number | null;
  totalBytes: number | null;
  problem: DiskProblem;
}

export interface OpsFacts {
  now: Date;
  jobs: JobFacts[];
  jobsUnreadable: boolean;
  ebay: EbayFacts;
  disks: DiskFacts[];
  database: 'ok' | 'down' | 'unknown';
  redis: 'ok' | 'down' | 'unknown';
  version: string | null;
  commit: string | null;
}

export interface OpsJobView {
  key: string;
  label: string;
  enabled: boolean;
  intervalMs: number | null;
  nextRunAt: string | null;
  lastSuccessAt: string | null;
  lastFailureAt: string | null;
  lastFailureError: string | null;
  lastFinishedStatus: 'succeeded' | 'failed' | null;
  running: boolean;
}

export interface OpsEbayView {
  connected: boolean;
  source: 'database' | 'environment' | null;
  health: 'ok' | 'error' | 'unknown';
  refreshExpiresAt: string | null;
  refreshRemainingMs: number | null;
  accessExpiresAt: string | null;
  accessRemainingMs: number | null;
}

export interface OpsDiskView {
  id: 'backup' | 'photos';
  label: string;
  kind: DiskKind;
  path: string | null;
  freeBytes: number | null;
  totalBytes: number | null;
  note: string | null;
}

export interface OpsStatusView {
  checkedAt: string;
  version: string | null;
  commit: string | null;
  jobs: OpsJobView[];
  ebay: OpsEbayView;
  disks: OpsDiskView[];
  dependencies: { database: 'ok' | 'down' | 'unknown'; redis: 'ok' | 'down' | 'unknown' };
  warnings: OpsWarning[];
}

export function readOpsThresholds(env: NodeJS.ProcessEnv): OpsThresholds {
  const diskWarnBytes = positiveNumber(env.STATUS_DISK_WARN_BYTES, DEFAULT_DISK_WARN_BYTES);
  let diskErrorBytes = positiveNumber(env.STATUS_DISK_ERROR_BYTES, DEFAULT_DISK_ERROR_BYTES);
  if (diskErrorBytes >= diskWarnBytes) diskErrorBytes = Math.max(1, Math.floor(diskWarnBytes / 2));
  return {
    diskWarnBytes,
    diskErrorBytes,
    backupMaxAgeMs: positiveNumber(env.STATUS_BACKUP_MAX_AGE_HOURS, DEFAULT_BACKUP_MAX_AGE_MS / HOUR_MS) * HOUR_MS,
    ebayRefreshWarnMs:
      positiveNumber(env.STATUS_EBAY_REFRESH_WARN_DAYS, DEFAULT_EBAY_REFRESH_WARN_MS / DAY_MS) * DAY_MS,
    jobGraceRatio: graceRatio(env.STATUS_JOB_GRACE_RATIO, DEFAULT_JOB_GRACE_RATIO),
  };
}

export function readRevision(env: NodeJS.ProcessEnv): { version: string | null; commit: string | null } {
  const commit =
    cleanToken(env.GIT_COMMIT) ?? cleanToken(env.SOURCE_COMMIT) ?? cleanToken(env.COOLIFY_COMMIT);
  return { version: cleanToken(env.APP_VERSION), commit: commit ? commit.slice(0, 12) : null };
}

/** Abstand des Cron, oder null wenn das Muster nicht fünf Felder hat. */
export function minimumCronIntervalMs(cron: string): number | null {
  const parsed = parseCron(cron);
  if (!parsed) return null;
  const start = Date.UTC(2026, 0, 1);
  const simple = parsed.stars[2] && parsed.stars[3] && parsed.stars[4];
  const horizon = start + (simple ? 3 : 370) * DAY_MS;
  let previous: number | null = null;
  let min = Number.POSITIVE_INFINITY;
  for (let t = start; t < horizon; t += 60_000) {
    if (!cronMatches(t, parsed)) continue;
    if (previous != null) min = Math.min(min, t - previous);
    previous = t;
  }
  return Number.isFinite(min) ? min : null;
}

export function configuredIntervalMs(key: string, env: NodeJS.ProcessEnv): number | null {
  if (key === 'backup') return minimumCronIntervalMs(readBackupSettings(env).cron);
  if (key === 'price-markdown') return positiveMs(env.MARKDOWN_TICK_MS, 60 * 60 * 1000, 60_000);
  if (key === 'sale-conflict-sweep') return positiveMs(env.SALE_CONFLICT_SWEEP_INTERVAL_MS, 5 * 60 * 1000, 1_000);
  if (key === 'ebay-order-sync') return readEbayOrderSyncSettings(env).enabled ? readEbayOrderSyncSettings(env).intervalMs : null;
  if (key === 'ebay-offer-sync') return readEbayOfferSyncSettings(env).enabled ? readEbayOfferSyncSettings(env).intervalMs : null;
  return null;
}

export function jobAllowedAgeMs(job: Pick<JobFacts, 'key' | 'intervalMs'>, thresholds: OpsThresholds): number | null {
  const interval = job.intervalMs;
  if (interval == null || !Number.isFinite(interval) || interval <= 0) {
    return job.key === 'backup' ? thresholds.backupMaxAgeMs : null;
  }
  const byGrace = interval * (1 + thresholds.jobGraceRatio);
  if (job.key !== 'backup') return byGrace;
  const slack = Math.max(0, thresholds.backupMaxAgeMs - DAY_MS);
  const byBackup = interval <= DAY_MS ? thresholds.backupMaxAgeMs : interval + slack;
  return Math.min(byGrace, byBackup);
}

export function buildOpsStatus(facts: OpsFacts, thresholds: OpsThresholds): OpsStatusView {
  const warnings: OpsWarning[] = [];
  const jobs = facts.jobs.map((job) => decorateJob(job, facts, thresholds, warnings));
  warnings.push(...ebayWarnings(facts, thresholds));
  const disks = facts.disks.map((disk) => decorateDisk(disk, thresholds, warnings));
  if (facts.database === 'down') {
    warnings.push({ code: 'dependency.database', severity: 'error', message: 'Die Datenbank antwortet nicht.' });
  }
  if (facts.redis === 'down') {
    warnings.push({
      code: 'dependency.redis',
      severity: 'error',
      message: 'Redis antwortet nicht. Geplante Jobs laufen dann nicht.',
    });
  }
  if (facts.jobsUnreadable && facts.database !== 'down') {
    warnings.push({
      code: 'check.jobs',
      severity: 'warn',
      message: 'Die letzten Job-Läufe konnten nicht gelesen werden.',
    });
  }
  warnings.sort(bySeverity);

  return {
    checkedAt: facts.now.toISOString(),
    version: facts.version,
    commit: facts.commit,
    jobs,
    ebay: ebayView(facts),
    disks,
    dependencies: { database: facts.database, redis: facts.redis },
    warnings,
  };
}

export function clipJobError(error: string | null | undefined): string | null {
  if (!error) return null;
  const flat = error.replace(/\s+/g, ' ').trim();
  if (!flat) return null;
  return flat.length > 400 ? `${flat.slice(0, 397)}...` : flat;
}

function decorateJob(
  job: JobFacts,
  facts: OpsFacts,
  thresholds: OpsThresholds,
  warnings: OpsWarning[],
): OpsJobView {
  const lastFinishedStatus = finishedStatus(job);
  const enabled = job.enabled;
  const nextRunAt = enabled ? job.nextRunAt : null;
  if (job.historyKnown && lastFinishedStatus === 'failed') {
    const detail = clipJobError(job.lastFailureError);
    warnings.push({
      code: `job.${job.key}.failed`,
      severity: 'error',
      message: detail
        ? `${job.label}: der letzte Lauf ist fehlgeschlagen. ${detail}`
        : `${job.label}: der letzte Lauf ist fehlgeschlagen.`,
    });
  }
  const allowed = jobAllowedAgeMs(job, thresholds);
  const successAt = time(job.lastSuccessAt);
  if (
    enabled &&
    job.historyKnown &&
    lastFinishedStatus === 'succeeded' &&
    successAt != null &&
    allowed != null &&
    facts.now.getTime() - successAt > allowed
  ) {
    warnings.push({
      code: `job.${job.key}.stale`,
      severity: 'warn',
      message: `${job.label}: der letzte Erfolg ist ${formatDuration(facts.now.getTime() - successAt)} her. Erlaubt sind etwa ${formatDuration(allowed)}.`,
    });
  }
  if (enabled && job.schedulerPresent === false && facts.redis !== 'down') {
    warnings.push({
      code: `job.${job.key}.unscheduled`,
      severity: 'warn',
      message: `${job.label}: der Zeitplan ist nicht registriert. Ein Neustart der App legt ihn wieder an.`,
    });
  }
  if (!enabled && job.key === 'backup') {
    warnings.push({
      code: 'job.backup.disabled',
      severity: 'info',
      message: 'Die automatische Sicherung ist aus.',
    });
  }
  return {
    key: job.key,
    label: job.label,
    enabled,
    intervalMs: job.intervalMs,
    nextRunAt,
    lastSuccessAt: job.lastSuccessAt,
    lastFailureAt: job.lastFailureAt,
    lastFailureError: clipJobError(job.lastFailureError),
    lastFinishedStatus,
    running: job.running,
  };
}

function ebayWarnings(facts: OpsFacts, thresholds: OpsThresholds): OpsWarning[] {
  const ebay = facts.ebay;
  if (!ebay.known) {
    if (facts.database === 'down') return [];
    return [
      {
        code: 'check.ebay',
        severity: 'warn',
        message: 'Der eBay-Status konnte nicht gelesen werden.',
      },
    ];
  }
  if (!ebay.connected) {
    return [
      {
        code: 'ebay.disconnected',
        severity: 'info',
        message: 'eBay ist nicht verbunden. Verbinden geht in der Einrichtung.',
      },
    ];
  }
  const warnings: OpsWarning[] = [];
  const expires = time(ebay.refreshExpiresAt);
  if (expires != null && expires <= facts.now.getTime()) {
    warnings.push({
      code: 'ebay.refresh_expired',
      severity: 'error',
      message: 'Das eBay-Refresh-Token ist abgelaufen. In der Einrichtung neu verbinden.',
    });
  } else if (ebay.health === 'error') {
    const detail = clipJobError(ebay.healthMessage);
    warnings.push({
      code: 'ebay.invalid',
      severity: 'error',
      message: detail
        ? `Das eBay-Token ist ungültig: ${detail} In der Einrichtung neu verbinden.`
        : 'Das eBay-Token ist ungültig. In der Einrichtung neu verbinden.',
    });
  } else if (expires != null && expires - facts.now.getTime() <= thresholds.ebayRefreshWarnMs) {
    warnings.push({
      code: 'ebay.refresh_soon',
      severity: 'warn',
      message: `Das eBay-Refresh-Token läuft in ${formatDuration(expires - facts.now.getTime())} ab. In der Einrichtung neu verbinden.`,
    });
  }
  if (ebay.source === 'environment' && expires == null && ebay.health !== 'error') {
    warnings.push({
      code: 'ebay.refresh_unknown',
      severity: 'info',
      message:
        'Das eBay-Refresh-Token kommt aus der Umgebung. Ein Ablaufdatum speichert die App nur nach dem Verbinden in der Einrichtung.',
    });
  }
  if (ebay.fulfillmentScope === 'missing') {
    warnings.push({
      code: 'ebay.fulfillment_scope',
      severity: 'warn',
      message: EBAY_FULFILLMENT_SCOPE_NOTICE,
    });
  }
  return warnings;
}

function ebayView(facts: OpsFacts): OpsEbayView {
  const ebay = facts.ebay;
  const expires = time(ebay.refreshExpiresAt);
  return {
    connected: ebay.known && ebay.connected,
    source: ebay.known ? ebay.source : null,
    health: ebay.known ? ebay.health : 'unknown',
    refreshExpiresAt: ebay.refreshExpiresAt,
    refreshRemainingMs: expires == null ? null : expires - facts.now.getTime(),
    accessExpiresAt: ebay.accessExpiresAt,
    accessRemainingMs: ebay.accessRemainingMs,
  };
}

function decorateDisk(disk: DiskFacts, thresholds: OpsThresholds, warnings: OpsWarning[]): OpsDiskView {
  const subject = disk.id === 'backup' ? 'Sicherungen' : 'Fotos';
  const folder = disk.id === 'backup' ? 'Sicherungsordner' : 'Foto-Ordner';
  if (disk.kind === 's3') {
    return {
      ...diskView(disk),
      note: disk.path
        ? `${subject} liegen im Bucket ${disk.path}. Den Speicherplatz prüft die App dort nicht.`
        : `${subject} liegen in einem Bucket. Den Speicherplatz prüft die App dort nicht.`,
    };
  }
  if (disk.kind === 'none') {
    if (disk.problem) {
      warnings.push({
        code: `disk.${disk.id}.missing`,
        severity: 'warn',
        message: 'Kein Sicherungsziel. Setze BACKUP_DIR oder BACKUP_S3_BUCKET.',
      });
    }
    return { ...diskView(disk), note: 'Kein lokaler Sicherungsordner.' };
  }
  if (disk.problem === 'missing') {
    warnings.push({
      code: `disk.${disk.id}.missing`,
      severity: 'warn',
      message: disk.path
        ? `Der ${folder} ${disk.path} ist nicht da.`
        : `Der ${folder} ist nicht da.`,
    });
  } else if (disk.problem === 'unreadable') {
    warnings.push({
      code: `disk.${disk.id}.unreadable`,
      severity: 'warn',
      message: disk.path
        ? `Der ${folder} ${disk.path} lässt sich nicht lesen.`
        : `Der ${folder} lässt sich nicht lesen.`,
    });
  } else if (disk.freeBytes != null) {
    if (disk.freeBytes < thresholds.diskErrorBytes) {
      warnings.push({
        code: `disk.${disk.id}.low`,
        severity: 'error',
        message: `Kaum noch Platz für ${subject}: ${formatBytes(disk.freeBytes)} frei${pathSuffix(disk.path)}.`,
      });
    } else if (disk.freeBytes < thresholds.diskWarnBytes) {
      warnings.push({
        code: `disk.${disk.id}.low`,
        severity: 'warn',
        message: `Wenig Platz für ${subject}: ${formatBytes(disk.freeBytes)} frei${pathSuffix(disk.path)}.`,
      });
    }
  }
  return { ...diskView(disk), note: null };
}

function diskView(disk: DiskFacts): Omit<OpsDiskView, 'note'> {
  return {
    id: disk.id,
    label: disk.label,
    kind: disk.kind,
    path: disk.path,
    freeBytes: disk.freeBytes,
    totalBytes: disk.totalBytes,
  };
}

function finishedStatus(job: JobFacts): 'succeeded' | 'failed' | null {
  const success = time(job.lastSuccessAt);
  const failure = time(job.lastFailureAt);
  if (success == null && failure == null) return null;
  if (failure == null) return 'succeeded';
  if (success == null) return 'failed';
  return failure >= success ? 'failed' : 'succeeded';
}

function pathSuffix(path: string | null): string {
  return path ? ` in ${path}` : '';
}

function bySeverity(a: OpsWarning, b: OpsWarning): number {
  const rank = { error: 0, warn: 1, info: 2 };
  return rank[a.severity] - rank[b.severity] || a.code.localeCompare(b.code);
}

function time(value: string | null): number | null {
  if (!value) return null;
  const parsed = new Date(value).getTime();
  return Number.isFinite(parsed) ? parsed : null;
}

export function formatDuration(ms: number): string {
  const minutes = Math.max(1, Math.round(Math.abs(ms) / 60_000));
  if (minutes < 90) return minutes === 1 ? '1 Minute' : `${minutes} Minuten`;
  const hours = minutes / 60;
  if (hours < 36) {
    const rounded = Math.max(1, Math.round(hours));
    return rounded === 1 ? '1 Stunde' : `${rounded} Stunden`;
  }
  const days = Math.max(1, Math.round(hours / 24));
  return days === 1 ? '1 Tag' : `${days} Tage`;
}

export function formatBytes(bytes: number): string {
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let value = Math.max(0, bytes);
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  const digits = unit === 0 || value >= 10 ? 0 : 1;
  return `${value.toFixed(digits).replace('.', ',')} ${units[unit]}`;
}

function graceRatio(value: string | undefined, fallback: number): number {
  if (value == null || value.trim() === '') return fallback;
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < 0 || parsed > 10) return fallback;
  return parsed;
}

function positiveNumber(value: string | undefined, fallback: number): number {
  if (value == null || value.trim() === '') return fallback;
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed <= 0) return fallback;
  return parsed;
}

function positiveMs(value: string | undefined, fallback: number, min: number): number {
  const parsed = positiveNumber(value, fallback);
  return parsed >= min ? parsed : fallback;
}

function cleanToken(value: string | undefined): string | null {
  const trimmed = value?.trim() ?? '';
  if (!trimmed || trimmed.length > 80) return null;
  if (!/^[A-Za-z0-9._+-]+$/.test(trimmed)) return null;
  return trimmed;
}

interface ParsedCron {
  sets: number[][];
  stars: boolean[];
}

function parseCron(cron: string): ParsedCron | null {
  const fields = cron.trim().split(/\s+/);
  if (fields.length !== 5) return null;
  const ranges: Array<[number, number]> = [
    [0, 59],
    [0, 23],
    [1, 31],
    [1, 12],
    [0, 6],
  ];
  const sets: number[][] = [];
  const stars: boolean[] = [];
  for (let i = 0; i < fields.length; i += 1) {
    const expanded = expandField(fields[i], ranges[i][0], ranges[i][1]);
    if (!expanded) return null;
    sets.push(expanded.values);
    stars.push(expanded.star);
  }
  return { sets, stars };
}

function expandField(field: string, min: number, max: number): { values: number[]; star: boolean } | null {
  const values = new Set<number>();
  let star = false;
  for (const part of field.split(',')) {
    if (!part) return null;
    const [range, stepRaw, extra] = part.split('/');
    if (extra != null || range === '') return null;
    const step = stepRaw == null ? 1 : Number(stepRaw);
    if (!Number.isInteger(step) || step <= 0) return null;
    let start = min;
    let end = max;
    if (range === '*') {
      star = step === 1;
    } else {
      const bounds = range.split('-');
      if (bounds.length === 1) {
        start = Number(bounds[0]);
        end = start;
      } else if (bounds.length === 2) {
        start = Number(bounds[0]);
        end = Number(bounds[1]);
      } else {
        return null;
      }
    }
    if (!Number.isInteger(start) || !Number.isInteger(end) || start > end) return null;
    for (let n = start; n <= end; n += step) {
      let value = n;
      if (min === 0 && max === 6 && value === 7) value = 0;
      if (value < min || value > max) return null;
      values.add(value);
    }
  }
  if (values.size === 0) return null;
  return { values: [...values].sort((a, b) => a - b), star };
}

function cronMatches(timestamp: number, parsed: ParsedCron): boolean {
  const date = new Date(timestamp);
  const parts = [
    date.getUTCMinutes(),
    date.getUTCHours(),
    date.getUTCDate(),
    date.getUTCMonth() + 1,
    date.getUTCDay(),
  ];
  if (!parsed.sets[0].includes(parts[0]) || !parsed.sets[1].includes(parts[1]) || !parsed.sets[3].includes(parts[3])) {
    return false;
  }
  const domOk = parsed.sets[2].includes(parts[2]);
  const dowOk = parsed.sets[4].includes(parts[4]);
  if (parsed.stars[2] && parsed.stars[4]) return true;
  if (parsed.stars[2]) return dowOk;
  if (parsed.stars[4]) return domOk;
  return domOk || dowOk;
}
