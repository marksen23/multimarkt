import { lazy, Suspense } from 'react';
import { Route, Routes } from 'react-router-dom';
import { AppShell } from './components/AppShell';
import { PageErrorBoundary } from './components/PageErrorBoundary';
import { ScrollManager } from './components/ScrollManager';
import { PageSkeleton } from './components/Skeleton';
import { TokenGate } from './components/TokenGate';
import { ToastProvider } from './components/Toast';
import { ItemsProvider } from './contexts/ItemsContext';
import { HeutePage } from './pages/HeutePage';

// Jede Seite ist eine eigene Datei. Nur „Heute“ steckt in der Startdatei.
const BestandPage = lazy(() => import('./pages/BestandPage').then((m) => ({ default: m.BestandPage })));
const MehrPage = lazy(() => import('./pages/MehrPage').then((m) => ({ default: m.MehrPage })));
const NewItemPage = lazy(() => import('./pages/NewItemPage').then((m) => ({ default: m.NewItemPage })));
const ItemDetailPage = lazy(() => import('./pages/ItemDetailPage').then((m) => ({ default: m.ItemDetailPage })));
const BundlesPage = lazy(() => import('./pages/BundlesPage').then((m) => ({ default: m.BundlesPage })));
const NewBundlePage = lazy(() => import('./pages/NewBundlePage').then((m) => ({ default: m.NewBundlePage })));
const BundleDetailPage = lazy(() => import('./pages/BundleDetailPage').then((m) => ({ default: m.BundleDetailPage })));
const AccountPage = lazy(() => import('./pages/AccountPage').then((m) => ({ default: m.AccountPage })));
const AnkaufPage = lazy(() => import('./pages/AnkaufPage').then((m) => ({ default: m.AnkaufPage })));
const NegotiationPage = lazy(() => import('./pages/NegotiationPage').then((m) => ({ default: m.NegotiationPage })));
const NotFoundPage = lazy(() => import('./pages/NotFoundPage').then((m) => ({ default: m.NotFoundPage })));
const SalesPage = lazy(() => import('./pages/SalesPage').then((m) => ({ default: m.SalesPage })));
const SicherungPage = lazy(() => import('./pages/SicherungPage').then((m) => ({ default: m.SicherungPage })));
const EinkaufspreisePage = lazy(() => import('./pages/EinkaufspreisePage').then((m) => ({ default: m.EinkaufspreisePage })));
const EinrichtungPage = lazy(() => import('./pages/EinrichtungPage').then((m) => ({ default: m.EinrichtungPage })));
const EtikettenPage = lazy(() => import('./pages/EtikettenPage').then((m) => ({ default: m.EtikettenPage })));
const MitteilungenPage = lazy(() => import('./pages/MitteilungenPage').then((m) => ({ default: m.MitteilungenPage })));
const VorlagenPage = lazy(() => import('./pages/VorlagenPage').then((m) => ({ default: m.VorlagenPage })));
const WiedervorlagePage = lazy(() => import('./pages/WiedervorlagePage').then((m) => ({ default: m.WiedervorlagePage })));

function App() {
  return (
    <ToastProvider>
      <TokenGate>
        <ItemsProvider>
          <AppShell>
            <ScrollManager />
            <PageErrorBoundary>
              <Suspense fallback={<PageSkeleton />}>
                <Routes>
                  <Route path="/" element={<HeutePage />} />
                  <Route path="/bestand" element={<BestandPage />} />
                  <Route path="/mehr" element={<MehrPage />} />
                  <Route path="/new" element={<NewItemPage />} />
                  <Route path="/items/:id" element={<ItemDetailPage />} />
                  <Route path="/items/:id/verhandlung" element={<NegotiationPage />} />
                  <Route path="/verkaeufe" element={<SalesPage />} />
                  <Route path="/sicherung" element={<SicherungPage />} />
                  <Route path="/ankauf" element={<AnkaufPage />} />
                  <Route path="/bundles" element={<BundlesPage />} />
                  <Route path="/bundles/new" element={<NewBundlePage />} />
                  <Route path="/bundles/:id" element={<BundleDetailPage />} />
                  <Route path="/account" element={<AccountPage />} />
                  <Route path="/einrichtung" element={<EinrichtungPage />} />
                  <Route path="/mitteilungen" element={<MitteilungenPage />} />
                  <Route path="/vorlagen" element={<VorlagenPage />} />
                  <Route path="/einkaufspreise" element={<EinkaufspreisePage />} />
                  <Route path="/etiketten" element={<EtikettenPage />} />
                  <Route path="/wiedervorlage" element={<WiedervorlagePage />} />
                  <Route path="*" element={<NotFoundPage />} />
                </Routes>
              </Suspense>
            </PageErrorBoundary>
          </AppShell>
        </ItemsProvider>
      </TokenGate>
    </ToastProvider>
  );
}

export default App;
