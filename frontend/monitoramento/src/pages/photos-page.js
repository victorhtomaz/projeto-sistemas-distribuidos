import { createAlertBanner } from '../components/alert-banner.js';
import { createAppHeader } from '../components/app-header.js';
import { createPhotosPanel } from '../components/photos-panel.js';
import { createPhotoUploadForm } from '../components/photo-upload-form.js';
import { logout } from '../services/auth-api.js';
import { listPhotos, uploadPhoto } from '../services/photos-api.js';
import { getAuthState } from '../state/auth-store.js';
import { decodeJwtPayload } from '../utils/format.js';
import { fromDatetimeLocalValue, rangeFromPreset, toDatetimeLocalValue } from '../utils/period.js';

const INPUT_CLASS =
  'h-10 w-full rounded-xl border border-border-input bg-surface px-3 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 dark:border-border-input-dark dark:bg-canvas-dark dark:text-slate-100';
const GHOST_BTN_CLASS =
  'inline-flex h-9 items-center justify-center rounded-xl border border-border-input px-3.5 text-xs font-medium text-ink transition hover:bg-canvas focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 dark:border-border-input-dark dark:text-slate-200 dark:hover:bg-canvas-dark';

function isAdmin(user) {
  const role = decodeJwtPayload(user?.access_token)?.role;
  return Array.isArray(role) ? role.includes('admin') : role === 'admin';
}

function createLabeledInput(label, name) {
  const wrap = document.createElement('label');
  wrap.className = 'block space-y-1 text-xs font-medium text-ink-muted dark:text-slate-400';
  wrap.textContent = label;

  const input = document.createElement('input');
  input.type = 'datetime-local';
  input.name = name;
  input.dataset.js = `period-${name}`;
  input.className = INPUT_CLASS;

  wrap.appendChild(input);
  return { wrap, input };
}

export function renderPhotosPage(container, { navigate }) {
  document.title = 'Fotos — Monitoramento';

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

  const panel = createPhotosPanel();
  const feedbackSlot = document.createElement('div');
  feedbackSlot.className = 'empty:hidden';

  // --- período ---------------------------------------------------------
  const periodForm = document.createElement('form');
  periodForm.dataset.js = 'period-form';
  periodForm.noValidate = true;
  periodForm.className =
    'space-y-4 rounded-2xl border border-border-subtle bg-surface p-5 shadow-xs sm:p-6 dark:border-border-subtle-dark dark:bg-surface-dark';

  const fromField = createLabeledInput('De', 'from');
  const toField = createLabeledInput('Até', 'to');

  const fields = document.createElement('div');
  fields.className = 'grid grid-cols-1 gap-3 sm:grid-cols-2';
  fields.append(fromField.wrap, toField.wrap);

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
  searchBtn.dataset.js = 'period-search';
  searchBtn.className =
    'inline-flex h-9 items-center justify-center rounded-xl bg-teal-700 px-4 text-xs font-semibold text-white transition hover:bg-teal-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-2 dark:bg-teal-600 dark:hover:bg-teal-500 dark:focus-visible:ring-offset-surface-dark';
  searchBtn.textContent = 'Buscar';
  presets.appendChild(searchBtn);

  periodForm.append(fields, presets);

  function setPeriod({ from, to }) {
    fromField.input.value = toDatetimeLocalValue(from);
    toField.input.value = toDatetimeLocalValue(to);
  }

  async function search() {
    const from = fromDatetimeLocalValue(fromField.input.value);
    const to = fromDatetimeLocalValue(toField.input.value);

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
    panel.setLoading();

    try {
      const photos = await listPhotos({ from, to });
      if (!disposed && current === requestId) panel.setPhotos(photos);
    } catch (error) {
      if (!disposed && current === requestId) panel.setError(error);
    }
  }

  periodForm.addEventListener('submit', (event) => {
    event.preventDefault();
    search();
  });

  periodForm.addEventListener('click', (event) => {
    const btn = event.target.closest('[data-js="period-preset"]');
    if (!btn) return;
    setPeriod(rangeFromPreset(btn.dataset.preset));
    search();
  });

  // --- envio (somente admin) -------------------------------------------
  async function handleUpload(file) {
    const photo = await uploadPhoto(file);

    // Garante que a foto enviada apareça: amplia o período se ela ficar de fora.
    const captured = new Date(photo.captured_at);
    const from = fromDatetimeLocalValue(fromField.input.value) ?? captured;
    const to = fromDatetimeLocalValue(toField.input.value) ?? captured;
    if (captured < from) {
      const startOfDay = new Date(captured);
      startOfDay.setHours(0, 0, 0, 0);
      fromField.input.value = toDatetimeLocalValue(startOfDay);
    }
    if (captured > to) {
      toField.input.value = toDatetimeLocalValue(new Date(captured.getTime() + 60 * 1000));
    }

    search();
    return photo;
  }

  // --- montagem --------------------------------------------------------
  const backLink = document.createElement('a');
  backLink.href = '/';
  backLink.dataset.js = 'nav-link';
  backLink.className = 'text-sm font-medium text-teal-700 hover:underline dark:text-teal-400';
  backLink.textContent = '← Voltar ao painel';

  const main = document.createElement('main');
  main.className = 'mx-auto max-w-4xl space-y-6 px-4 py-6 sm:px-6 sm:py-10';
  main.append(backLink, feedbackSlot);

  if (isAdmin(user)) {
    main.appendChild(createPhotoUploadForm({ onUpload: handleUpload }).element);
  }
  main.append(periodForm, panel.element);

  const page = document.createElement('div');
  page.className = 'min-h-dvh bg-canvas dark:bg-canvas-dark';
  page.append(header.element, main);
  container.replaceChildren(page);

  setPeriod(rangeFromPreset('7d'));
  search();

  return () => {
    disposed = true;
    panel.dispose();
  };
}
