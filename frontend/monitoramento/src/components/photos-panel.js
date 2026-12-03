import { clearPhotoImageCache } from '../services/photos-api.js';
import { createAlertBanner } from './alert-banner.js';
import { createPhotoCard, loadCardImage } from './photo-card.js';
import { createPhotoDetailDialog } from './photo-detail-dialog.js';

/**
 * Lista de fotos de um período (componente do módulo de visão).
 * A página que o usa decide o período e chama setLoading / setPhotos / setError.
 */
export function createPhotosPanel() {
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
  count.className = 'text-sm text-ink-muted dark:text-slate-400';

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

  // Delegação de eventos: um único listener para todos os cartões.
  grid.addEventListener('click', (event) => {
    const trigger = event.target.closest('[data-js="open-photo"]');
    if (!trigger) return;
    const photo = photos.find((item) => item.id === trigger.dataset.photoId);
    if (photo) dialog.open(photo);
  });

  function setLoading() {
    stopObserver();
    photos = [];
    grid.replaceChildren();
    count.textContent = '';
    const text = document.createElement('p');
    text.className = 'py-6 text-sm text-ink-muted dark:text-slate-400';
    text.textContent = 'Carregando fotos…';
    stateSlot.replaceChildren(text);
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
      })
    );
  }

  function setPhotos(items) {
    photos = items;
    count.textContent = items.length === 1 ? '1 foto' : `${items.length} fotos`;

    if (items.length === 0) {
      stopObserver();
      grid.replaceChildren();
      const empty = document.createElement('p');
      empty.className =
        'rounded-2xl border border-dashed border-border-input p-8 text-center text-sm text-ink-muted dark:border-border-input-dark dark:text-slate-400';
      empty.textContent = 'Nenhuma foto neste período.';
      stateSlot.replaceChildren(empty);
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
