import { clearPhotoImageCache } from '../services/photos-api.js';
import { createAlertBanner } from './alert-banner.js';
import { createPhotoCard, loadCardImage } from './photo-card.js';
import { createPhotoDetailDialog } from './photo-detail-dialog.js';
import { createPhotosGridSkeleton } from './skeleton.js';

/**
 * Lista de fotos de um período (componente do módulo de visão).
 * A página que o usa decide o período e chama setLoading / setPhotos / setError.
 */
export function createPhotosPanel({ onRetry = null, onExpandPeriod = null } = {}) {
  let photos = [];
  let observer = null;

  const section = document.createElement('section');
  section.dataset.js = 'photos-panel';
  section.className = 'space-y-4';

  const header = document.createElement('div');
  header.className = 'flex items-baseline justify-between gap-3';

  const title = document.createElement('h2');
  title.className = 'text-lg font-semibold text-ink dark:text-white';
  title.textContent = 'Fotos do período';

  const count = document.createElement('p');
  count.dataset.js = 'photos-count';
  count.className = 'text-sm tabular-nums text-ink-muted dark:text-slate-400';

  header.append(title, count);

  const stateSlot = document.createElement('div');
  stateSlot.className = 'empty:hidden';

  const grid = document.createElement('div');
  grid.dataset.js = 'photos-grid';
  grid.className = 'grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3';

  const dialog = createPhotoDetailDialog();
  section.append(header, stateSlot, grid, dialog.element);

  function stopObserver() {
    observer?.disconnect();
    observer = null;
  }

  function observeImages() {
    stopObserver();
    const slots = grid.querySelectorAll('[data-js="photo-image-slot"]');
    const findPhoto = (slot) => photos.find((photo) => photo.id === slot.dataset.photoId);

    if (!('IntersectionObserver' in window)) {
      slots.forEach((slot) => loadCardImage(slot, findPhoto(slot)));
      return;
    }

    // Só baixa a imagem quando o cartão está perto de aparecer na tela.
    observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          observer.unobserve(entry.target);
          loadCardImage(entry.target, findPhoto(entry.target));
        }
      },
      { rootMargin: '200px' }
    );
    slots.forEach((slot) => observer.observe(slot));
  }

  function openPhotoAt(index) {
    const photo = photos[index];
    if (!photo) return;
    dialog.open(photo, {
      index,
      total: photos.length,
      onNavigate: openPhotoAt,
    });
  }

  // Delegação de eventos: um único listener para todos os cartões.
  grid.addEventListener('click', (event) => {
    const trigger = event.target.closest('[data-js="open-photo"]');
    if (!trigger) return;
    const index = photos.findIndex((item) => item.id === trigger.dataset.photoId);
    if (index >= 0) openPhotoAt(index);
  });

  function setLoading() {
    stopObserver();
    photos = [];
    grid.replaceChildren();
    count.textContent = '';
    stateSlot.replaceChildren(createPhotosGridSkeleton(3));
  }

  function setError(error) {
    stopObserver();
    photos = [];
    grid.replaceChildren();
    count.textContent = '';
    stateSlot.replaceChildren(
      createAlertBanner({
        variant: 'error',
        title: error?.title || 'Falha ao carregar as fotos',
        detail: error?.detail || 'Não foi possível consultar o serviço de fotos.',
        action: onRetry ? { label: 'Tentar novamente', onClick: onRetry } : null,
      })
    );
  }

  function setPhotos(items) {
    photos = items;
    count.textContent = items.length === 1 ? '1 foto' : `${items.length} fotos`;

    if (items.length === 0) {
      stopObserver();
      grid.replaceChildren();

      const emptyBox = document.createElement('div');
      emptyBox.className =
        'space-y-3 rounded-2xl border border-dashed border-border-input p-8 text-center dark:border-border-input-dark';

      const emptyText = document.createElement('p');
      emptyText.className = 'text-sm text-ink-muted dark:text-slate-400';
      emptyText.textContent = 'Nenhuma foto encontrada neste período.';
      emptyBox.appendChild(emptyText);

      if (onExpandPeriod) {
        const expandBtn = document.createElement('button');
        expandBtn.type = 'button';
        expandBtn.dataset.js = 'photos-expand-period';
        expandBtn.className =
          'inline-flex h-9 items-center justify-center rounded-xl border border-border-input bg-surface px-3.5 text-xs font-medium text-ink transition hover:bg-canvas focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 dark:border-border-input-dark dark:bg-surface-dark dark:text-slate-200 dark:hover:bg-canvas-dark';
        expandBtn.textContent = 'Ampliar para 30 dias';
        expandBtn.addEventListener('click', onExpandPeriod);
        emptyBox.appendChild(expandBtn);
      }

      stateSlot.replaceChildren(emptyBox);
      return;
    }

    stateSlot.replaceChildren();
    const fragment = document.createDocumentFragment();
    for (const photo of items) {
      fragment.appendChild(createPhotoCard(photo));
    }
    grid.replaceChildren(fragment);
    observeImages();
  }

  function dispose() {
    stopObserver();
    if (dialog.element.open) dialog.element.close();
    clearPhotoImageCache();
  }

  return { element: section, setLoading, setError, setPhotos, dispose };
}
