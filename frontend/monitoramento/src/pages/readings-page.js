import { createAppHeader } from '../components/app-header.js';
import { createPeriodFilterForm } from '../components/period-filter-form.js';
import { createReadingsPanel } from '../components/readings-panel.js';
import { logout } from '../services/auth-api.js';
import { listReadings } from '../services/readings-api.js';
import { getAuthState } from '../state/auth-store.js';

const WINDOW_OPTIONS = [
  ['', 'Detalhado'],
  ['10m', '10 minutos'],
  ['1h', '1 hora'],
  ['6h', '6 horas'],
  ['1d', '1 dia'],
];

export function renderReadingsPage(container, { navigate }) {
  document.title = 'Leituras — Monitoramento';

  let disposed = false;
  let requestId = 0;
  const user = getAuthState();

  async function handleLogout() {
    header.setLogoutDisabled(true);
    await logout();
    if (!disposed) await navigate('/login', { replace: true });
  }

  const header = createAppHeader({ onLogout: handleLogout, currentPath: '/leituras' });
  header.setUser({ name: user?.profile?.name, email: user?.profile?.email });

  const panel = createReadingsPanel({
    onRetry: () => filterForm.submitSearch(),
    onExpandPeriod: () => filterForm.applyPreset('30d', { triggerSearch: true }),
  });

  const filterForm = createPeriodFilterForm({
    dataJsPrefix: 'readings',
    formDataJs: 'readings-filter-form',
    showDevice: true,
    windowOptions: WINDOW_OPTIONS,
    onSearch: runSearch,
  });

  async function runSearch({ from, to, device, window: windowSize }) {
    const current = ++requestId;
    filterForm.setLoading(true);
    panel.setLoading();

    try {
      const payload = await listReadings({
        from,
        to,
        device,
        window: windowSize,
      });
      const readings = Array.isArray(payload?.readings) ? payload.readings : [];
      if (!disposed && current === requestId) {
        filterForm.updateDeviceSuggestions(readings);
        panel.setReadings(readings);
      }
    } catch (error) {
      if (!disposed && current === requestId) panel.setError(error);
    } finally {
      if (!disposed && current === requestId) filterForm.setLoading(false);
    }
  }

  const heading = document.createElement('div');
  heading.className = 'space-y-1';

  const title = document.createElement('h1');
  title.className = 'text-xl font-semibold text-ink dark:text-white';
  title.textContent = 'Leituras';

  const subtitle = document.createElement('p');
  subtitle.className = 'text-sm text-ink-muted dark:text-slate-400';
  subtitle.textContent = 'Evolução temporal, resumo estatístico e histórico completo dos sensores.';

  heading.append(title, subtitle);

  const main = document.createElement('main');
  main.id = 'main-content';
  main.tabIndex = -1;
  main.className = 'mx-auto max-w-4xl space-y-6 px-4 py-6 focus:outline-none sm:px-6 sm:py-10';
  main.append(heading, filterForm.element, panel.element);

  const page = document.createElement('div');
  page.className = 'min-h-dvh bg-canvas dark:bg-canvas-dark';
  page.append(header.element, main);
  container.replaceChildren(page);

  filterForm.applyPreset('24h', { triggerSearch: true });

  return () => {
    disposed = true;
    panel.dispose();
    header.dispose();
  };
}
