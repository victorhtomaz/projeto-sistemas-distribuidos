import { createAlertBanner } from '../components/alert-banner.js';
import { createAppHeader } from '../components/app-header.js';
import { createReadingsPanel } from '../components/readings-panel.js';
import { logout } from '../services/auth-api.js';
import { listReadings } from '../services/readings-api.js';
import { getAuthState } from '../state/auth-store.js';
import { fromDatetimeLocalValue, rangeFromPreset, toDatetimeLocalValue } from '../utils/period.js';

const INPUT_CLASS =
  'h-10 w-full rounded-xl border border-border-input bg-surface px-3 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 dark:border-border-input-dark dark:bg-canvas-dark dark:text-slate-100';
const GHOST_BTN_CLASS =
  'inline-flex h-9 items-center justify-center rounded-xl border border-border-input px-3.5 text-xs font-medium text-ink transition hover:bg-canvas focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 dark:border-border-input-dark dark:text-slate-200 dark:hover:bg-canvas-dark';

const WINDOW_OPTIONS = [
  ['', 'Detalhado'],
  ['10m', '10 minutos'],
  ['1h', '1 hora'],
  ['6h', '6 horas'],
  ['1d', '1 dia'],
];

function createField(labelText, inputElement) {
  const label = document.createElement('label');
  label.className = 'block space-y-1 text-xs font-medium text-ink-muted dark:text-slate-400';
  label.textContent = labelText;
  label.appendChild(inputElement);
  return label;
}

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

  const header = createAppHeader({ onLogout: handleLogout });
  header.setUser({ name: user?.profile?.name, email: user?.profile?.email });

  const panel = createReadingsPanel();
  const feedbackSlot = document.createElement('div');
  feedbackSlot.className = 'empty:hidden';

  const filterForm = document.createElement('form');
  filterForm.dataset.js = 'readings-filter-form';
  filterForm.noValidate = true;
  filterForm.className =
    'space-y-4 rounded-2xl border border-border-subtle bg-surface p-5 shadow-xs sm:p-6 dark:border-border-subtle-dark dark:bg-surface-dark';

  const fromInput = document.createElement('input');
  fromInput.type = 'datetime-local';
  fromInput.name = 'from';
  fromInput.dataset.js = 'readings-from';
  fromInput.className = INPUT_CLASS;

  const toInput = document.createElement('input');
  toInput.type = 'datetime-local';
  toInput.name = 'to';
  toInput.dataset.js = 'readings-to';
  toInput.className = INPUT_CLASS;

  const windowSelect = document.createElement('select');
  windowSelect.name = 'window';
  windowSelect.dataset.js = 'readings-window';
  windowSelect.className = INPUT_CLASS;
  for (const [value, text] of WINDOW_OPTIONS) {
    const option = document.createElement('option');
    option.value = value;
    option.textContent = text;
    windowSelect.appendChild(option);
  }

  const deviceInput = document.createElement('input');
  deviceInput.type = 'text';
  deviceInput.name = 'device';
  deviceInput.placeholder = 'Todos os sensores';
  deviceInput.dataset.js = 'readings-device';
  deviceInput.className = INPUT_CLASS;

  const fieldsGrid = document.createElement('div');
  fieldsGrid.className = 'grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4';
  fieldsGrid.append(
    createField('De', fromInput),
    createField('Até', toInput),
    createField('Agrupamento', windowSelect),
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
  searchBtn.dataset.js = 'readings-search';
  searchBtn.className =
    'inline-flex h-9 items-center justify-center rounded-xl bg-teal-700 px-4 text-xs font-semibold text-white transition hover:bg-teal-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-teal-600 dark:hover:bg-teal-500 dark:focus-visible:ring-offset-surface-dark';
  searchBtn.textContent = 'Buscar';
  presets.appendChild(searchBtn);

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
    panel.setLoading();

    try {
      const payload = await listReadings({
        from,
        to,
        device: deviceInput.value,
        window: windowSelect.value,
      });
      const readings = Array.isArray(payload?.readings) ? payload.readings : [];
      if (!disposed && current === requestId) panel.setReadings(readings);
    } catch (error) {
      if (!disposed && current === requestId) panel.setError(error);
    } finally {
      if (!disposed && current === requestId) searchBtn.disabled = false;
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

  const backLink = document.createElement('a');
  backLink.href = '/';
  backLink.dataset.js = 'nav-link';
  backLink.className = 'text-sm font-medium text-teal-700 hover:underline dark:text-teal-400';
  backLink.textContent = '← Voltar ao painel';

  const main = document.createElement('main');
  main.className = 'mx-auto max-w-4xl space-y-6 px-4 py-6 sm:px-6 sm:py-10';
  main.append(backLink, feedbackSlot, filterForm, panel.element);

  const page = document.createElement('div');
  page.className = 'min-h-dvh bg-canvas dark:bg-canvas-dark';
  page.append(header.element, main);
  container.replaceChildren(page);

  setPeriod(rangeFromPreset('24h'));
  search();

  return () => {
    disposed = true;
    panel.dispose();
  };
}
