import { createAlertBanner } from '../components/alert-banner.js';
import { createAppHeader } from '../components/app-header.js';
import { createPhotosPanel } from '../components/photos-panel.js';
import { createReadingsSummaryCards } from '../components/readings-summary-cards.js';
import { logout } from '../services/auth-api.js';
import { listPhotos } from '../services/photos-api.js';
import { listReadings } from '../services/readings-api.js';
import { getAuthState } from '../state/auth-store.js';
import { isAdminUser } from '../utils/format.js';
import { fromDatetimeLocalValue, rangeFromPreset, toDatetimeLocalValue } from '../utils/period.js';
import {
  attachNearestReadings,
  expandRangeForMatching,
  filterReadingsInRange,
} from '../utils/photo-reading-match.js';

const INPUT_CLASS =
  'h-10 w-full rounded-xl border border-border-input bg-surface px-3 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 dark:border-border-input-dark dark:bg-canvas-dark dark:text-slate-100';
const GHOST_BTN_CLASS =
  'inline-flex h-9 items-center justify-center rounded-xl border border-border-input px-3.5 text-xs font-medium text-ink transition hover:bg-canvas focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 dark:border-border-input-dark dark:text-slate-200 dark:hover:bg-canvas-dark';

function createField(labelText, inputElement) {
  const label = document.createElement('label');
  label.className = 'block space-y-1 text-xs font-medium text-ink-muted dark:text-slate-400';
  label.textContent = labelText;
  label.appendChild(inputElement);
  return label;
}

function createStatusMessage(text, dashed = false) {
  const p = document.createElement('p');
  p.className = dashed
    ? 'rounded-2xl border border-dashed border-border-input p-8 text-center text-sm text-ink-muted dark:border-border-input-dark dark:text-slate-400'
    : 'py-4 text-sm text-ink-muted dark:text-slate-400';
  p.textContent = text;
  return p;
}

function createDashboardSummarySection() {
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
  summaryCount.className = 'text-sm text-ink-muted dark:text-slate-400';

  summaryHeader.append(summaryTitle, summaryCount);

  const summarySlot = document.createElement('div');
  summarySection.append(summaryHeader, summarySlot);

  function setLoading() {
    summaryCount.textContent = '';
    summarySlot.replaceChildren(createStatusMessage('Carregando resumo dos sensores…'));
  }

  function setError(error) {
    summaryCount.textContent = '';
    const banner = createAlertBanner({
      variant: 'error',
      title: error?.title || 'Falha ao carregar as leituras',
      detail: error?.detail || 'Não foi possível consultar os dados dos sensores.',
    });
    summarySlot.replaceChildren(banner);
  }

  function setReadings(items) {
    summaryCount.textContent = items.length === 1 ? '1 leitura' : `${items.length} leituras`;

    if (items.length === 0) {
      summarySlot.replaceChildren(createStatusMessage('Nenhuma leitura neste período.', true));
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

  const photosPanel = createPhotosPanel();
  const summarySection = createDashboardSummarySection();
  const feedbackSlot = document.createElement('div');
  feedbackSlot.className = 'empty:hidden';

  const filterForm = document.createElement('form');
  filterForm.dataset.js = 'dashboard-filter-form';
  filterForm.noValidate = true;
  filterForm.className =
    'space-y-4 rounded-2xl border border-border-subtle bg-surface p-5 shadow-xs sm:p-6 dark:border-border-subtle-dark dark:bg-surface-dark';

  const fromInput = document.createElement('input');
  fromInput.type = 'datetime-local';
  fromInput.name = 'from';
  fromInput.dataset.js = 'dashboard-from';
  fromInput.className = INPUT_CLASS;

  const toInput = document.createElement('input');
  toInput.type = 'datetime-local';
  toInput.name = 'to';
  toInput.dataset.js = 'dashboard-to';
  toInput.className = INPUT_CLASS;

  const deviceInput = document.createElement('input');
  deviceInput.type = 'text';
  deviceInput.name = 'device';
  deviceInput.placeholder = 'Todos os sensores';
  deviceInput.dataset.js = 'dashboard-device';
  deviceInput.className = INPUT_CLASS;

  const fieldsGrid = document.createElement('div');
  fieldsGrid.className = 'grid grid-cols-1 gap-3 sm:grid-cols-3';
  fieldsGrid.append(
    createField('De', fromInput),
    createField('Até', toInput),
    createField('Sensor (opcional)', deviceInput)
  );

  const presets = document.createElement('div');
  presets.className = 'flex flex-wrap items-center gap-2';
  for (const [preset, label] of [['24h', 'Últimas 24 h'], ['7d', '7 dias'], ['30d', '30 dias']]) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.dataset.js = 'period-preset';
    btn.dataset.preset = preset;
    btn.className = GHOST_BTN_CLASS;
    btn.textContent = label;
    presets.appendChild(btn);
  }

  const searchBtn = document.createElement('button');
  searchBtn.type = 'submit';
  searchBtn.dataset.js = 'dashboard-search';
  searchBtn.className =
    'inline-flex h-9 items-center justify-center rounded-xl bg-teal-700 px-4 text-xs font-semibold text-white transition hover:bg-teal-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-teal-600 dark:hover:bg-teal-500 dark:focus-visible:ring-offset-surface-dark';
  searchBtn.textContent = 'Buscar';
  presets.appendChild(searchBtn);

  if (isAdminUser(user)) {
    const uploadLink = document.createElement('a');
    uploadLink.href = '/fotos';
    uploadLink.dataset.js = 'nav-link';
    uploadLink.className =
      'inline-flex h-9 items-center justify-center rounded-xl border border-teal-700 px-3.5 text-xs font-semibold text-teal-700 transition hover:bg-teal-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-2 sm:ml-auto dark:border-teal-500 dark:text-teal-300 dark:hover:bg-teal-950/50 dark:focus-visible:ring-offset-surface-dark';
    uploadLink.textContent = 'Enviar foto';
    presets.appendChild(uploadLink);
  }

  filterForm.append(fieldsGrid, presets);

  function setPeriod({ from, to }) {
    fromInput.value = toDatetimeLocalValue(from);
    toInput.value = toDatetimeLocalValue(to);
  }

  async function search() {
    const from = fromDatetimeLocalValue(fromInput.value);
    const to = fromDatetimeLocalValue(toInput.value);

    if (!from || !to || to < from) {
      feedbackSlot.replaceChildren(
        createAlertBanner({
          variant: 'error',
          title: 'Período inválido',
          detail: 'Informe as duas datas, com o início anterior ao fim.',
        })
      );
      return;
    }

    feedbackSlot.replaceChildren();
    const current = ++requestId;
    searchBtn.disabled = true;
    summarySection.setLoading();
    photosPanel.setLoading();

    const expanded = expandRangeForMatching({ from, to });

    const [photosResult, readingsResult] = await Promise.allSettled([
      listPhotos({ from, to }),
      listReadings({ from: expanded.from, to: expanded.to, device: deviceInput.value }),
    ]);

    if (disposed || current !== requestId) {
      return;
    }

    searchBtn.disabled = false;

    const readingsUnavailable = readingsResult.status === 'rejected';
    const allReadings =
      readingsResult.status === 'fulfilled' && Array.isArray(readingsResult.value?.readings)
        ? readingsResult.value.readings
        : [];

    if (readingsUnavailable) {
      summarySection.setError(readingsResult.reason);
    } else {
      summarySection.setReadings(filterReadingsInRange(allReadings, { from, to }));
    }

    if (photosResult.status === 'rejected') {
      photosPanel.setError(photosResult.reason);
    } else {
      const photos = Array.isArray(photosResult.value) ? photosResult.value : [];
      photosPanel.setPhotos(
        attachNearestReadings(photos, allReadings, { readingsUnavailable })
      );
    }
  }

  filterForm.addEventListener('submit', (event) => {
    event.preventDefault();
    search();
  });

  filterForm.addEventListener('click', (event) => {
    const btn = event.target.closest('[data-js="period-preset"]');
    if (!btn) return;
    setPeriod(rangeFromPreset(btn.dataset.preset));
    search();
  });

  const main = document.createElement('main');
  main.className = 'mx-auto max-w-4xl space-y-6 px-4 py-6 sm:px-6 sm:py-10';
  main.append(feedbackSlot, filterForm, summarySection.element, photosPanel.element);

  const page = document.createElement('div');
  page.className = 'min-h-dvh bg-canvas dark:bg-canvas-dark';
  page.append(header.element, main);
  container.replaceChildren(page);

  setPeriod(rangeFromPreset('7d'));
  search();

  return () => {
    disposed = true;
    photosPanel.dispose();
  };
}
