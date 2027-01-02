import { Route, Routes } from 'react-router-dom';
import { AppShell } from './components/AppShell';
import { ScrollManager } from './components/ScrollManager';
import { TokenGate } from './components/TokenGate';
import { ToastProvider } from './components/Toast';
import { ItemsProvider } from './contexts/ItemsContext';
import { HeutePage } from './pages/HeutePage';
import { BestandPage } from './pages/BestandPage';
import { MehrPage } from './pages/MehrPage';
import { NewItemPage } from './pages/NewItemPage';
import { ItemDetailPage } from './pages/ItemDetailPage';
import { BundlesPage } from './pages/BundlesPage';
import { NewBundlePage } from './pages/NewBundlePage';
import { BundleDetailPage } from './pages/BundleDetailPage';
import { AccountPage } from './pages/AccountPage';
import { AnkaufPage } from './pages/AnkaufPage';
import { NegotiationPage } from './pages/NegotiationPage';
import { NotFoundPage } from './pages/NotFoundPage';
import { SalesPage } from './pages/SalesPage';
import { SicherungPage } from './pages/SicherungPage';
import { EinkaufspreisePage } from './pages/EinkaufspreisePage';
import { EinrichtungPage } from './pages/EinrichtungPage';
import { EtikettenPage } from './pages/EtikettenPage';
import { MitteilungenPage } from './pages/MitteilungenPage';
import { VorlagenPage } from './pages/VorlagenPage';
import { WiedervorlagePage } from './pages/WiedervorlagePage';

function App() {
  return (
    <ToastProvider>
      <TokenGate>
        <ItemsProvider>
          <AppShell>
            <ScrollManager />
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
          </AppShell>
        </ItemsProvider>
      </TokenGate>
    </ToastProvider>
  );
}

export default App;
