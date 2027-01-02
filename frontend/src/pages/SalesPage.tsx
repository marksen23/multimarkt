import { Fragment, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ApiRequestError } from '../api/client';
import { salesApi, type SalesOverview, type SalesPeriod, type SoldSaleItem } from '../api/sales';
import { ListSkeleton } from '../components/Skeleton';
import { formatEuro } from '../lib/format';
import { saveFile } from '../lib/save-file';
import { dac7Line, dac7Summary, profitHint, SALES_PERIODS } from '../sales/report';
import { DetectedSalesSection } from '../components/DetectedSalesSection';
import { ExpensesSection } from '../components/ExpensesSection';
import { SaleAdjustments } from '../components/SaleAdjustments';
import { Button, Card, Disclosure, EmptyState, Icon, LoadError, Notice, PageHeader, SectionLabel } from '../ui';

function money(value: number | null | undefined): string {
  return value == null ? '—' : formatEuro(value);
}

function formatDay(iso: string | null): string {
  if (!iso) return '—';
  const [year, month, day] = iso.split('-');
  if (!year || !month || !day) return '—';
  return `${day}.${month}.${year}`;
}

function formatDays(value: number | null): string {
  if (value == null) return '—';
  return value.toLocaleString('de-DE', { maximumFractionDigits: 1 });
}

function itemTitle(title: string | null, id: string): string {
  return title ?? `Artikel ${id.slice(0, 8)}`;
}

export function SalesPage() {
  const navigate = useNavigate();
  const [period, setPeriod] = useState<SalesPeriod>('this_month');
  const [overview, setOverview] = useState<SalesOverview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [downloading, setDownloading] = useState<'csv' | 'archive' | null>(null);
  const [downloadError, setDownloadError] = useState<{ kind: 'csv' | 'archive'; message: string } | null>(null);
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    let active = true;
    salesApi
      .overview(period)
      .then((next) => {
        if (!active) return;
        setError(null);
        setOverview(next);
      })
      .catch((e) => {
        if (!active) return;
        setError(e instanceof ApiRequestError ? e.body.message : 'Unbekannter Fehler');
      });
    return () => {
      active = false;
    };
  }, [period, revision]);

  const download = async (kind: 'csv' | 'archive') => {
    setDownloading(kind);
    setDownloadError(null);
    try {
      const file = await salesApi[kind](period);
      saveFile(file.blob, file.filename ?? (kind === 'csv' ? 'verkaeufe.csv' : 'unterlagen.zip'));
    } catch (e) {
      setDownloadError({
        kind,
        message: e instanceof ApiRequestError ? e.body.message : 'Der Download ist abgebrochen. Versuche es noch einmal.',
      });
    } finally {
      setDownloading(null);
    }
  };

  const reload = () => setRevision((value) => value + 1);
  const hint = overview ? profitHint(overview.kpis) : null;

  return (
    <div className="max-w-2xl lg:max-w-6xl mx-auto px-4 pt-6 pb-8 space-y-6">
      <button
        type="button"
        onClick={() => navigate(-1)}
        aria-label="Zurück"
        className="inline-flex items-center gap-1 h-11 pl-1 pr-3 -ml-1 rounded-full text-body text-ink-muted hover:bg-surface-hover hover:text-ink sm:hidden"
      >
        <Icon name="chevronLeft" size={20} />
        Mehr
      </button>
      <PageHeader
        title="Verkäufe & Gewinn"
        subtitle="Erlös, Kosten und Gewinn für deine Unterlagen. Keine Steuerberatung."
        action={
          <Button
            variant="secondary"
            size="sm"
            icon="download"
            loading={downloading === 'csv'}
            disabled={!overview || downloading !== null}
            onClick={() => void download('csv')}
          >
            CSV
          </Button>
        }
      />

      <div role="tablist" aria-label="Zeitraum" className="flex gap-1 overflow-x-auto"> {/* tw-ok: Filter-Pills unterschiedlicher Breite, scrollbar – Farbe wechselt sofort, kein gleitender Indikator */}
        {SALES_PERIODS.map((option) => {
          const selected = period === option.id;
          return (
            <button
              key={option.id}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => setPeriod(option.id)}
              className={`shrink-0 h-11 sm:h-9 px-3.5 sm:px-3 rounded-full text-label outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                selected ? 'bg-ink text-bg font-semibold' : 'bg-surface text-ink-muted border border-line hover:text-ink'
              }`}
            >
              {option.label}
            </button>
          );
        })}
      </div>

      <DetectedSalesSection />

      {error && <LoadError message={error} onRetry={reload} />}
      {downloadError?.kind === 'csv' && <Notice tone="danger">{downloadError.message}</Notice>}
      {!overview && !error && <ListSkeleton />}

      {overview && (
        <>
          <p className="text-label font-normal text-ink-faint">
            {overview.from && overview.to
              ? `${formatDay(overview.from)}–${formatDay(overview.to)}`
              : 'Alle erfassten Verkäufe'}
          </p>

          <div className="space-y-6 lg:space-y-0 lg:grid lg:grid-cols-2 lg:gap-6 lg:items-start">
            <div className="space-y-6">
              <section aria-label="Kennzahlen">
                <div className="grid grid-cols-2 gap-2">
                  <Kpi
                    label="Netto-Gewinn"
                    value={money(overview.kpis.netProfitEur)}
                    negative={overview.kpis.netProfitEur != null && overview.kpis.netProfitEur < 0}
                    hint={overview.expenses.items.length > 0 ? 'vor Ausgaben' : undefined}
                  />
                  {overview.expenses.items.length > 0 ? (
                    <Kpi
                      label="Gewinn nach Ausgaben"
                      value={money(overview.expenses.profitAfterExpensesEur)}
                      negative={
                        overview.expenses.profitAfterExpensesEur != null && overview.expenses.profitAfterExpensesEur < 0
                      }
                    />
                  ) : (
                    <Kpi label="Verkäufe" value={String(overview.kpis.salesCount)} />
                  )}
                </div>
                <div className="mt-2">
                  <Disclosure title="Weitere Zahlen" summary={`Erlös ${money(overview.kpis.proceedsEur)}`}>
                    <dl className="divide-y divide-line">
                      <Figure label="Verkäufe" value={String(overview.kpis.salesCount)} />
                      <Figure label="Gesamterlös" value={money(overview.kpis.proceedsEur)} />
                      <Figure label="Gebühren & Versand" value={money(overview.kpis.feesAndShippingEur)} />
                      <Figure
                        label="Einkaufskosten"
                        value={money(overview.kpis.purchaseCostEur)}
                        hint={
                          overview.kpis.purchaseMissingCount > 0
                            ? `${overview.kpis.purchaseRecordedCount} von ${overview.kpis.salesCount} erfasst`
                            : undefined
                        }
                      />
                      {overview.expenses.items.length > 0 && (
                        <Figure label="Ausgaben" value={money(overview.expenses.totalEur)} hint="ohne Artikelbezug" />
                      )}
                      <Figure
                        label="Ø Verkaufsdauer"
                    value={overview.kpis.averageDaysToSale == null ? '—' : `${formatDays(overview.kpis.averageDaysToSale)} Tage`}
                        hint="von der Erfassung bis zum Verkauf"
                      />
                    </dl>
                  </Disclosure>
                </div>
                {hint && <p className="text-label font-normal text-ink-muted mt-2">{hint}</p>}
                {overview.kpis.proceedsMissingCount > 0 && (
                  <p className="text-label font-normal text-ink-muted mt-1">
                    Bei {overview.kpis.proceedsMissingCount}{' '}
                    {overview.kpis.proceedsMissingCount === 1 ? 'Verkauf' : 'Verkäufen'} fehlt der Verkaufspreis.
                  </p>
                )}
              </section>

              <ExpensesSection
                key={overview.period}
                expenses={overview.expenses}
                from={overview.from}
                to={overview.to}
                onChanged={reload}
              />
            </div>
            <div className="space-y-2">
              <CategorySection categories={overview.categories} />
              <ChannelSection channels={overview.channels} />
              <Dac7Section year={overview.year} rows={overview.dac7} />
              <section aria-label="Unterlagen">
                <Disclosure title="Unterlagen" summary="CSV und Belege">
                  <p className="text-label font-normal text-ink-muted">
                    Verkäufe und Ausgaben als CSV, dazu die Belege: von Ausgaben im gewählten Zeitraum und von Artikeln,
                    die du darin gekauft oder verkauft hast.
                  </p>
                  <Button
                    variant="secondary"
                    size="sm"
                    icon="download"
                    loading={downloading === 'archive'}
                    disabled={downloading !== null}
                    onClick={() => void download('archive')}
                  >
                    Unterlagen als ZIP
                  </Button>
                  {downloadError?.kind === 'archive' && <Notice tone="danger">{downloadError.message}</Notice>}
                  <p className="text-label font-normal text-ink-faint">
                  Die CSV nutzt Semikolon und Dezimalkomma und öffnet in Excel. Gebühr und Versand stehen als echt oder
                  geschätzt. Erstattung, Datum und der korrigierte Gewinn haben eigene Spalten. Die Ausgaben stehen im
                  ZIP unter Unterlagen.
                  </p>
                </Disclosure>
              </section>
            </div>
          </div>
          <SalesList items={overview.items} onChanged={reload} />
        </>
      )}
    </div>
  );
}

function Kpi({
  label,
  value,
  hint,
  negative,
}: {
  label: string;
  value: string;
  hint?: string;
  negative?: boolean;
}) {
  return (
    <Card className="p-3">
      <p className="text-micro uppercase text-ink-faint">{label}</p>
      <p className={`text-title tabular-nums whitespace-nowrap mt-1 ${negative ? 'text-danger' : 'text-ink'}`}>{value}</p>
      {hint && <p className="text-micro text-ink-faint mt-1">{hint}</p>}
    </Card>
  );
}

function Figure({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3 py-2">
      <dt className="min-w-0 text-body text-ink-muted">
        {label}
        {hint && <span className="block text-label font-normal text-ink-faint">{hint}</span>}
      </dt>
      <dd className="shrink-0 whitespace-nowrap text-body font-bold text-ink tabular-nums">{value}</dd>
    </div>
  );
}

/** Ab so vielen Verkäufen steht der Hinweis auf zu wenige Daten nicht mehr da. */
const ENOUGH_SALES = 10;

function CategorySection({ categories }: { categories: SalesOverview['categories'] }) {
  if (categories.length === 0) return null;
  const total = categories.reduce((sum, entry) => sum + entry.salesCount, 0);
  const unknown = total - categories.reduce((sum, entry) => sum + entry.profitCount, 0);
  return (
    <section aria-label="Was sich lohnt">
      <Disclosure title="Was sich lohnt" summary={categories.length === 1 ? '1 Warenart' : `${categories.length} Warenarten`}>
        <div className="overflow-x-auto" role="region" aria-label="Tabelle nach Warenart" tabIndex={0}>
          <table className="w-full text-label font-normal sm:text-body">
            <caption className="sr-only">Verkäufe nach Warenart</caption>
            <thead>
              <tr className="text-left text-micro uppercase text-ink-faint">
                <th className="py-2 pr-2 sm:pr-3">Warenart</th>
                <th className="py-2 pr-2 sm:pr-3 text-right whitespace-nowrap">Zahl</th>
                <th className="py-2 pr-2 sm:pr-3 text-right whitespace-nowrap">Gewinn</th>
                <th className="py-2 pr-2 sm:pr-3 text-right whitespace-nowrap">Ø je Stück</th>
                <th className="py-2 text-right whitespace-nowrap">Ø Tage</th>
              </tr>
            </thead>
            <tbody>
              {categories.map((entry) => (
                <tr key={entry.category} className="border-t border-line">
                  <td className="py-2 pr-2 sm:pr-3 text-ink">{entry.category}</td>
                  <td className="py-2 pr-2 sm:pr-3 text-right whitespace-nowrap tabular-nums text-ink">{entry.salesCount}</td>
                  <td
                    className={`py-2 pr-2 sm:pr-3 text-right whitespace-nowrap tabular-nums font-bold ${
                      entry.netProfitEur != null && entry.netProfitEur < 0 ? 'text-danger' : 'text-ink'
                    }`}
                  >
                    {money(entry.netProfitEur)}
                  </td>
                  <td className="py-2 pr-2 sm:pr-3 text-right whitespace-nowrap tabular-nums text-ink">{money(entry.averageProfitEur)}</td>
                  <td className="py-2 text-right whitespace-nowrap tabular-nums text-ink">{formatDays(entry.averageDaysToSale)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {(unknown > 0 || total < ENOUGH_SALES) && (
          <p className="text-label font-normal text-ink-muted">
            {[
              unknown > 0 &&
                `Bei ${unknown} ${unknown === 1 ? 'Verkauf' : 'Verkäufen'} ist der Gewinn unbekannt, meist fehlt der Einkaufspreis.`,
              total < ENOUGH_SALES && 'Mit so wenigen Verkäufen ist das nur ein erster Eindruck.',
            ]
              .filter(Boolean)
              .join(' ')}
          </p>
        )}
      </Disclosure>
    </section>
  );
}

function ChannelSection({ channels }: { channels: SalesOverview['channels'] }) {
  if (channels.length === 0) return null;
  return (
    <section aria-label="Nach Kanal">
      <Disclosure title="Nach Kanal" summary={channels.length === 1 ? channels[0].channel : `${channels.length} Kanäle`}>
        <div className="overflow-x-auto" role="region" aria-label="Tabelle nach Kanal" tabIndex={0}>
          <table className="w-full text-label font-normal sm:text-body">
            <caption className="sr-only">Verkäufe nach Kanal</caption>
            <thead>
              <tr className="text-left text-micro uppercase text-ink-faint">
                <th className="py-2 pr-2 sm:pr-3">Kanal</th>
                <th className="py-2 pr-2 sm:pr-3 text-right whitespace-nowrap">Zahl</th>
                <th className="py-2 pr-2 sm:pr-3 text-right whitespace-nowrap">Erlös</th>
                <th className="py-2 pr-2 sm:pr-3 text-right whitespace-nowrap">Abzüge</th>
                <th className="py-2 text-right whitespace-nowrap">Gewinn</th>
              </tr>
            </thead>
            <tbody>
              {channels.map((channel) => (
                <tr key={channel.channel} className="border-t border-line">
                  <td className="py-2 pr-2 sm:pr-3 text-ink">{channel.channel}</td>
                  <td className="py-2 pr-2 sm:pr-3 text-right whitespace-nowrap tabular-nums text-ink">{channel.salesCount}</td>
                  <td className="py-2 pr-2 sm:pr-3 text-right whitespace-nowrap tabular-nums text-ink">{money(channel.proceedsEur)}</td>
                  <td className="py-2 pr-2 sm:pr-3 text-right whitespace-nowrap tabular-nums text-ink">{money(channel.feesAndShippingEur)}</td>
                  <td
                    className={`py-2 text-right whitespace-nowrap tabular-nums font-bold ${
                      channel.netProfitEur != null && channel.netProfitEur < 0 ? 'text-danger' : 'text-ink'
                    }`}
                  >
                    {money(channel.netProfitEur)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-label font-normal text-ink-muted">Abzüge sind Gebühren und Versand.</p>
      </Disclosure>
    </section>
  );
}

function Dac7Section({ year, rows }: { year: number; rows: SalesOverview['dac7'] }) {
  return (
    <section aria-label="Plattform-Zähler">
      <Disclosure title={`Plattform-Zähler ${year}`} summary={dac7Summary(rows)}>
        <p className="text-label font-normal text-ink-muted">
            Manche Plattformen melden Verkäufe, wenn auf derselben Plattform im Kalenderjahr 30 Verkäufe
            oder 2.000 € Erlös zusammenkommen. Der Zähler gilt immer für ein ganzes Kalenderjahr, auch
            wenn oben nur ein Monat gewählt ist. Ein verkauftes Bundle zählt als ein Verkauf. Eine volle Retoure oder Stornierung fällt aus Anzahl und Erlös dieses
            Kanals. Eine Teilerstattung senkt nur den Erlös, die Anzahl bleibt. Er zählt nur, was du hier
          erfasst hast — keine Steuerberatung und keine Meldung.
        </p>
        {rows.length === 0 ? (
          <p className="text-body text-ink">Im Kalenderjahr {year} ist noch kein Verkauf mit Datum erfasst.</p>
        ) : (
          <ul className="space-y-2">
            {rows.map((row) => (
              <li key={row.channel} className="text-body text-ink">
                {dac7Line(row)}
              </li>
            ))}
          </ul>
        )}
      </Disclosure>
    </section>
  );
}

/** Spalten der Verkaufstabelle ab 1024 px: Artikel, fünf Beträge, Knopf. */
const SALE_GRID = 'lg:grid lg:grid-cols-[minmax(0,1fr)_repeat(5,4.75rem)_5.5rem] lg:gap-x-3';

function SalesList({ items, onChanged }: { items: SoldSaleItem[]; onChanged: () => void }) {
  return (
    <section aria-label="Verkaufte Artikel">
      <SectionLabel>Verkäufe ({items.length})</SectionLabel>
      {items.length === 0 ? (
        <EmptyState icon="euro" title="In diesem Zeitraum nichts verkauft." />
      ) : (
        <div className="lg:rounded-card lg:border lg:border-line lg:bg-surface lg:shadow-card">
        <div aria-hidden="true" className={`hidden ${SALE_GRID} px-4 py-2 border-b border-line text-micro uppercase text-ink-faint`}>
            <span>Artikel</span>
            <span className="text-right">Einkauf</span>
            <span className="text-right">Verkauf</span>
            <span className="text-right">Gebühren</span>
            <span className="text-right">Versand</span>
            <span className="text-right">Gewinn</span>
          </div>
          <ul className="space-y-2 lg:space-y-0 lg:divide-y lg:divide-line">
            {items.map((item) => (
              <li key={item.id}>
                <SaleCard item={item} onChanged={onChanged} />
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

function SaleCard({ item, onChanged }: { item: SoldSaleItem; onChanged: () => void }) {
  const [adjusting, setAdjusting] = useState(false);
  const negative = item.netProfitEur != null && item.netProfitEur < 0;
  const refunded = item.refunds.reduce((sum, refund) => sum + refund.amountEur, 0);
  const feeRefund = item.refunds.reduce((sum, refund) => sum + (refund.feeRefundEur ?? 0), 0);
  const fullyRefunded = item.refunds.some((refund) => refund.kind === 'full');
  const refundedOn = item.refunds.reduce<string | null>(
    (latest, refund) => (refund.refundedOn && (latest == null || refund.refundedOn > latest) ? refund.refundedOn : latest),
    null,
  );
  const feeWord = item.feeEur == null ? null : item.feeSource === 'actual' ? 'echt' : 'geschätzt';
  const shippingWord = item.shippingEur == null ? null : item.shippingSource === 'actual' ? 'echt' : 'geschätzt';
  const adjustable = item.saleId != null && item.proceedsEur != null && item.feeEur != null && item.shippingEur != null;
  const amounts = [
    { label: 'Einkauf', value: item.purchasePriceEur, source: null, column: 'lg:col-start-2' },
    { label: 'Verkauf', value: item.proceedsEur, source: null, column: 'lg:col-start-3' },
    { label: 'Gebühren', value: item.feeEur, source: feeWord, column: 'lg:col-start-4' },
    { label: 'Versand', value: item.shippingEur, source: shippingWord, column: 'lg:col-start-5' },
  ];
  return (
    <Card className={`p-4 lg:py-3 lg:border-0 lg:bg-transparent lg:shadow-none ${SALE_GRID}`}>
      <div className="flex items-start justify-between gap-3 lg:contents">
        <Link to={`/items/${item.id}`} className="tw-tap text-body font-bold text-ink hover:text-accent min-w-0 break-words lg:col-start-1 lg:row-start-1">
          {itemTitle(item.title, item.id)}
        </Link>
        <span className={`shrink-0 text-body font-bold tabular-nums whitespace-nowrap lg:col-start-6 lg:row-start-1 lg:text-right ${negative ? 'text-danger' : 'text-ink'}`}>
          {money(item.netProfitEur)}
        </span>
      </div>
      <p className="text-label font-normal text-ink-muted mt-1 lg:mt-0 lg:col-start-1 lg:row-start-2">
        {item.channel} · {formatDay(item.saleDate)}
      </p>
      <p className="text-label font-normal text-ink mt-2 tabular-nums lg:contents">
        {amounts.map(({ label, value, source, column }, index) => (
          <Fragment key={label}>
            {index > 0 && <span className="lg:hidden"> · </span>}
            <span className={`whitespace-nowrap lg:row-start-1 lg:row-span-2 lg:text-right lg:text-body ${column}`}>
              <span className="lg:sr-only">{label} </span>
              {money(value)}
              {source && <span className="lg:block lg:text-label lg:font-normal lg:text-ink-faint"> {source}</span>}
            </span>
          </Fragment>
        ))}
      </p>
      {adjustable && (
        <Button
          variant="ghost"
          size="sm"
          className="max-lg:hidden lg:col-start-7 lg:row-start-1 lg:row-span-2 lg:justify-self-end"
          aria-expanded={adjusting}
          aria-label={`${itemTitle(item.title, item.id)} anpassen`}
          onClick={() => setAdjusting((open) => !open)}
        >
          {adjusting ? 'Schließen' : 'Anpassen'}
        </Button>
      )}
      {refunded > 0 && (
        <p className="text-label font-normal text-ink-muted mt-1 lg:col-span-full">
          Erstattung {money(refunded)}
          {refundedOn ? ` am ${formatDay(refundedOn)}` : ''}
          {feeRefund > 0 ? ` · Gebühr zurück ${money(feeRefund)}` : ''} · {fullyRefunded ? 'volle Retoure' : 'teilweise'}
          {fullyRefunded ? ' · zählt nicht im Plattform-Zähler' : ' · Erlös im Zähler niedriger'}
          {item.restocked ? ' · zurück im Lager' : ''}
        </p>
      )}
      {item.saleId && item.proceedsEur != null && item.feeEur != null && item.shippingEur != null && (
        <div className={`mt-3 lg:col-span-full ${adjusting ? '' : 'lg:hidden'}`}>
          <SaleAdjustments
            key={`${item.saleId}-${item.feeEur}-${item.shippingEur}-${item.refunds.length}`}
            saleId={item.saleId}
            proceedsEur={item.proceedsEur}
            feeEur={item.feeEur}
            shippingEur={item.shippingEur}
            feeSource={item.feeSource}
            shippingSource={item.shippingSource}
            buyerShippingEur={item.buyerShippingEur}
            refundedAmountEur={refunded}
            fullyRefunded={fullyRefunded}
            restocked={item.restocked}
            countsForDac7={!fullyRefunded}
            onChanged={onChanged}
          />
        </div>
      )}
      {(item.buyer || item.notes) && (
        <p className="text-label font-normal text-ink-muted mt-1 lg:col-span-full">
          {[item.buyer, item.notes].filter(Boolean).join(' · ')}
        </p>
      )}
    </Card>
  );
}
