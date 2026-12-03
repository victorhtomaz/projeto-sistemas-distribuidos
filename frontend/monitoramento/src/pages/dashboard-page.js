import { createAlertBanner } from '../components/alert-banner.js';
import { createAppHeader } from '../components/app-header.js';
import { createPeriodFilterForm } from '../components/period-filter-form.js';
import { createPhotosPanel } from '../components/photos-panel.js';
import { createReadingsSummaryCards } from '../components/readings-summary-cards.js';
import { createSummaryCardsSkeleton } from '../components/skeleton.js';
import { logout } from '../services/auth-api.js';
import { listPhotos } from '../services/photos-api.js';
import { listReadings } from '../services/readings-api.js';
import { getAuthState } from '../state/auth-store.js';
import { isAdminUser } from '../utils/format.js';
import {
  attachNearestReadings,
  expandRangeForMatching,
  filterReadingsInRange,
} from '../utils/photo-reading-match.js';

function createDashboardSummarySection({ onRetry, onExpandPeriod }) {
  const summaryCards = createReadingsSummaryCards();

  const summarySection = document.createElement('section');
  summarySection.dataset.js = 'dashboard-summary-section';
  summarySection.className = 'space-y-4';

  const summaryHeader = document.createElement('div');
  summaryHeader.className = 'flex items-baseline justify-between gap-3';

  const summaryTitle = document.createElement('h2');
  summaryTitle.className = 'text-lg font-semibold text-ink dark:text-white';
  summaryTitle.textContent = 'Resumo dos sensores';

  const summaryCount = document.createElement('p');
  summaryCount.dataset.js = 'dashboard-readings-count';
  summaryCount.className = 'text-sm tabular-nums text-ink-muted dark:text-slate-400';

  summaryHeader.append(summaryTitle, summaryCount);

  const summarySlot = document.createElement('div');
  summarySection.append(summaryHeader, summarySlot);

  function setLoading() {
    summaryCount.textContent = '';
    summarySlot.replaceChildren(createSummaryCardsSkeleton());
  }

  function setError(error) {
    summaryCount.textContent = '';
    summarySlot.replaceChildren(
      createAlertBanner({
        variant: 'error',
        title: error?.title || 'Falha ao carregar as leituras',
        detail: error?.detail || 'Não foi possível consultar os dados dos sensores.',
        action: onRetry ? { label: 'Tentar novamente', onClick: onRetry } : null,
      })
    );
  }

  function setReadings(items) {
    summaryCount.textContent = items.length === 1 ? '1 leitura' : `${items.length} leituras`;

    if (items.length === 0) {
      const emptyBox = document.createElement('div');
      emptyBox.className =
        'space-y-3 rounded-2xl border border-dashed border-border-input p-8 text-center dark:border-border-input-dark';

      const emptyText = document.createElement('p');
      emptyText.className = 'text-sm text-ink-muted dark:text-slate-400';
      emptyText.textContent = 'Nenhuma leitura registrada neste período.';
      emptyBox.appendChild(emptyText);

      if (onExpandPeriod) {
        const expandBtn = document.createElement('button');
        expandBtn.type = 'button';
        expandBtn.className =
          'inline-flex h-9 items-center justify-center rounded-xl border border-border-input bg-surface px-3.5 text-xs font-medium text-ink transition hover:bg-canvas focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 dark:border-border-input-dark dark:bg-surface-dark dark:text-slate-200 dark:hover:bg-canvas-dark';
        expandBtn.textContent = 'Ampliar para 30 dias';
        expandBtn.addEventListener('click', onExpandPeriod);
        emptyBox.appendChild(expandBtn);
      }

      summarySlot.replaceChildren(emptyBox);
      return;
    }

    summaryCards.update(items);
    summarySlot.replaceChildren(summaryCards.element);
  }

  return { element: summarySection, setLoading, setError, setReadings };
}

export function renderDashboardPage(container, { navigate }) {
  document.title = 'Dashboard — Monitoramento';

  let disposed = false;
  let requestId = 0;
  const user = getAuthState();

  async function handleLogout() {
    header.setLogoutDisabled(true);
    await logout();
    if (!disposed) await navigate('/login', { replace: true });
  }

  const header = createAppHeader({ onLogout: handleLogout, currentPath: '/' });
  header.setUser({ name: user?.profile?.name, email: user?.profile?.email });

  function triggerExpand30d() {
    filterForm.applyPreset('30d', { triggerSearch: true });
  }

  function triggerRetry() {
    filterForm.submitSearch();
  }

  const photosPanel = createPhotosPanel({ onRetry: triggerRetry, onExpandPeriod: triggerExpand30d });
  const summarySection = createDashboardSummarySection({
    onRetry: triggerRetry,
    onExpandPeriod: triggerExpand30d,
  });

  const filterForm = createPeriodFilterForm({
    dataJsPrefix: 'dashboard',
    formDataJs: 'dashboard-filter-form',
    showDevice: true,
    deviceHint: 'Aplica-se apenas às medições dos sensores.',
    actionLink: isAdminUser(user) ? { href: '/fotos', label: 'Enviar foto' } : null,
    onSearch: runSearch,
  });

  async function runSearch({ from, to, device }) {
    const current = ++requestId;
    filterForm.setLoading(true);
    summarySection.setLoading();
    photosPanel.setLoading();

    const expanded = expandRangeForMatching({ from, to });

    const [photosResult, readingsResult] = await Promise.allSettled([
      listPhotos({ from, to }),
      listReadings({ from: expanded.from, to: expanded.to, device }),
    ]);

    if (disposed || current !== requestId) return;

    filterForm.setLoading(false);

    const readingsUnavailable = readingsResult.status === 'rejected';
    const allReadings =
      readingsResult.status === 'fulfilled' && Array.isArray(readingsResult.value?.readings)
        ? readingsResult.value.readings
        : [];

    if (readingsUnavailable) {
      summarySection.setError(readingsResult.reason);
    } else {
      filterForm.updateDeviceSuggestions(allReadings);
      summarySection.setReadings(filterReadingsInRange(allReadings, { from, to }));
    }

    if (photosResult.status === 'rejected') {
      photosPanel.setError(photosResult.reason);
    } else {
      const photos = Array.isArray(photosResult.value) ? photosResult.value : [];
      photosPanel.setPhotos(attachNearestReadings(photos, allReadings, { readingsUnavailable }));
    }
  }

  const heading = document.createElement('div');
  heading.className = 'space-y-1';

  const title = document.createElement('h1');
  title.className = 'text-xl font-semibold text-ink dark:text-white';
  title.textContent = 'Dashboard';

  const subtitle = document.createElement('p');
  subtitle.className = 'text-sm text-ink-muted dark:text-slate-400';
  subtitle.textContent = 'Resumo das medições ambientais e galeria de fotos correlacionadas.';

  heading.append(title, subtitle);

  const main = document.createElement('main');
  main.id = 'main-content';
  main.tabIndex = -1;
  main.className = 'mx-auto max-w-4xl space-y-6 px-4 py-6 focus:outline-none sm:px-6 sm:py-10';
  main.append(heading, filterForm.element, summarySection.element, photosPanel.element);

  const page = document.createElement('div');
  page.className = 'min-h-dvh bg-canvas dark:bg-canvas-dark';
  page.append(header.element, main);
  container.replaceChildren(page);

  filterForm.applyPreset('7d', { triggerSearch: true });

  return () => {
    disposed = true;
    photosPanel.dispose();
    header.dispose();
  };
}
