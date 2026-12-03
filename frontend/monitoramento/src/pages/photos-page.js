import { createAppHeader } from '../components/app-header.js';
import { createPeriodFilterForm } from '../components/period-filter-form.js';
import { createPhotoUploadForm } from '../components/photo-upload-form.js';
import { createPhotosPanel } from '../components/photos-panel.js';
import { logout } from '../services/auth-api.js';
import { listPhotos, uploadPhoto } from '../services/photos-api.js';
import { getAuthState } from '../state/auth-store.js';
import { isAdminUser } from '../utils/format.js';
import { fromDatetimeLocalValue, toDatetimeLocalValue } from '../utils/period.js';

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

  const header = createAppHeader({ onLogout: handleLogout, currentPath: '/fotos' });
  header.setUser({ name: user?.profile?.name, email: user?.profile?.email });

  const panel = createPhotosPanel({
    onRetry: () => filterForm.submitSearch(),
    onExpandPeriod: () => filterForm.applyPreset('30d', { triggerSearch: true }),
  });

  const filterForm = createPeriodFilterForm({
    dataJsPrefix: 'period',
    formDataJs: 'period-form',
    onSearch: runSearch,
  });

  async function runSearch({ from, to }) {
    const current = ++requestId;
    filterForm.setLoading(true);
    panel.setLoading();

    try {
      const photos = await listPhotos({ from, to });
      if (!disposed && current === requestId) panel.setPhotos(photos);
    } catch (error) {
      if (!disposed && current === requestId) panel.setError(error);
    } finally {
      if (!disposed && current === requestId) filterForm.setLoading(false);
    }
  }

  // --- envio (somente admin) -------------------------------------------
  async function handleUpload(file) {
    const photo = await uploadPhoto(file);
    if (disposed) return photo;

    // Garante que a foto enviada apareça: amplia o período se ela ficar de fora.
    const captured = new Date(photo.captured_at);
    const from = fromDatetimeLocalValue(filterForm.fromInput.value) ?? captured;
    const to = fromDatetimeLocalValue(filterForm.toInput.value) ?? captured;

    let nextFrom = from;
    let nextTo = to;
    let changed = false;

    if (captured < from) {
      const startOfDay = new Date(captured);
      startOfDay.setHours(0, 0, 0, 0);
      nextFrom = startOfDay;
      changed = true;
    }
    if (captured > to) {
      nextTo = new Date(captured.getTime() + 60 * 1000);
      changed = true;
    }

    if (changed) {
      filterForm.setPeriod({ from: nextFrom, to: nextTo }, null);
      filterForm.fromInput.value = toDatetimeLocalValue(nextFrom);
      filterForm.toInput.value = toDatetimeLocalValue(nextTo);
    }

    filterForm.submitSearch();
    return photo;
  }

  const heading = document.createElement('div');
  heading.className = 'space-y-1';

  const title = document.createElement('h1');
  title.className = 'text-xl font-semibold text-ink dark:text-white';
  title.textContent = 'Fotos';

  const subtitle = document.createElement('p');
  subtitle.className = 'text-sm text-ink-muted dark:text-slate-400';
  subtitle.textContent = 'Galeria de imagens capturadas com detecção de objetos e leitura de texto.';

  heading.append(title, subtitle);

  const main = document.createElement('main');
  main.id = 'main-content';
  main.tabIndex = -1;
  main.className = 'mx-auto max-w-4xl space-y-6 px-4 py-6 focus:outline-none sm:px-6 sm:py-10';
  main.appendChild(heading);

  let uploadForm = null;
  if (isAdminUser(user)) {
    uploadForm = createPhotoUploadForm({ onUpload: handleUpload });
    main.appendChild(uploadForm.element);
  }
  main.append(filterForm.element, panel.element);

  const page = document.createElement('div');
  page.className = 'min-h-dvh bg-canvas dark:bg-canvas-dark';
  page.append(header.element, main);
  container.replaceChildren(page);

  filterForm.applyPreset('7d', { triggerSearch: true });

  return () => {
    disposed = true;
    panel.dispose();
    uploadForm?.dispose();
    header.dispose();
  };
}
