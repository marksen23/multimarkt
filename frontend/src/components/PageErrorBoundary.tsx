import { Component, type ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import { Button, EmptyState } from '../ui';

/** Fängt Seiten ab, die nicht laden oder abstürzen. Ohne das bliebe alles weiß. */
export function PageErrorBoundary({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  return <Boundary pathname={pathname}>{children}</Boundary>;
}

class Boundary extends Component<{ pathname: string; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  /** Die Navigation führt auf andere Seiten, auch wenn eine hakt. */
  componentDidUpdate(previous: { pathname: string }) {
    if (this.state.failed && previous.pathname !== this.props.pathname) this.setState({ failed: false });
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="max-w-2xl mx-auto px-4 pt-10">
        <EmptyState
          icon="alert"
          title="Die Seite lädt gerade nicht"
          text="Lade sie neu. Hilft das nicht, prüfe deine Verbindung."
          action={
            <Button icon="refresh" onClick={() => window.location.reload()}>
              Neu laden
            </Button>
          }
        />
      </div>
    );
  }
}
