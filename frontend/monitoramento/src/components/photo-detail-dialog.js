import { getPhotoImageUrl } from '../services/photos-api.js';
import { formatCapturedAt, formatConfidence, labelForClass } from '../utils/photo-labels.js';
import { createDetectionChips, createOcrBlock } from './photo-card.js';
import { createPhotoReadingDetails } from './photo-reading-badge.js';

const SVG_NS = 'http://www.w3.org/2000/svg';

/** Desenha as caixas de detecção sobre a imagem (coordenadas em pixels da foto original). */
function createBoxOverlay(img, detections) {
  const width = img.naturalWidth;
  const height = img.naturalHeight;
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
  svg.setAttribute('preserveAspectRatio', 'none');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('class', 'pointer-events-none absolute inset-0 h-full w-full');

  const stroke = Math.max(2, Math.round(width / 250));
  const fontSize = Math.max(14, Math.round(width / 45));

  for (const detection of detections) {
    const [x1, y1, x2, y2] = detection.bbox || [];
    if ([x1, y1, x2, y2].some((value) => typeof value !== 'number')) continue;

    const rect = document.createElementNS(SVG_NS, 'rect');
    rect.setAttribute('x', x1);
    rect.setAttribute('y', y1);
    rect.setAttribute('width', x2 - x1);
    rect.setAttribute('height', y2 - y1);
    rect.setAttribute('fill', 'none');
    rect.setAttribute('stroke', '#14b8a6');
    rect.setAttribute('stroke-width', stroke);

    const label = document.createElementNS(SVG_NS, 'text');
    label.setAttribute('x', x1 + stroke);
    label.setAttribute('y', Math.max(fontSize, y1 - stroke * 2));
    label.setAttribute('font-size', fontSize);
    label.setAttribute('font-weight', '600');
    label.setAttribute('fill', '#ffffff');
    label.setAttribute('stroke', '#0f766e');
    label.setAttribute('stroke-width', Math.max(1, stroke / 2));
    label.setAttribute('paint-order', 'stroke');
    label.textContent = `${labelForClass(detection.classe)} ${formatConfidence(detection.confianca)}`;

    svg.append(rect, label);
  }
  return svg;
}

export function createPhotoDetailDialog() {
  let openRequestId = 0;
  let navState = null;

  const dialog = document.createElement('dialog');
  dialog.dataset.js = 'photo-dialog';
  dialog.setAttribute('aria-labelledby', 'photo-dialog-title');
  dialog.className =
    'm-auto w-[min(94vw,58rem)] max-h-[92dvh] overflow-y-auto rounded-2xl border border-border-subtle bg-surface p-0 text-ink shadow-xl backdrop:bg-black/65 dark:border-border-subtle-dark dark:bg-surface-dark dark:text-slate-100';

  const topBar = document.createElement('div');
  topBar.className =
    'sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-border-subtle bg-surface/95 px-4 py-3 backdrop-blur-md sm:px-5 dark:border-border-subtle-dark dark:bg-surface-dark/95';

  const title = document.createElement('h2');
  title.id = 'photo-dialog-title';
  title.className = 'truncate text-sm font-semibold tabular-nums text-ink sm:text-base dark:text-white';

  const controls = document.createElement('div');
  controls.className = 'flex shrink-0 items-center gap-1.5';

  const navWrap = document.createElement('div');
  navWrap.className = 'hidden items-center gap-1.5';

  const counterEl = document.createElement('span');
  counterEl.className = 'px-1 text-xs tabular-nums text-ink-muted dark:text-slate-400';

  const navBtnClass =
    'inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border-input bg-surface text-ink transition hover:bg-canvas focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 disabled:cursor-not-allowed disabled:opacity-40 dark:border-border-input-dark dark:bg-surface-dark dark:text-slate-200 dark:hover:bg-canvas-dark';

  const prevBtn = document.createElement('button');
  prevBtn.type = 'button';
  prevBtn.dataset.js = 'photo-dialog-prev';
  prevBtn.className = navBtnClass;
  prevBtn.setAttribute('aria-label', 'Foto anterior');
  prevBtn.textContent = '‹';

  const nextBtn = document.createElement('button');
  nextBtn.type = 'button';
  nextBtn.dataset.js = 'photo-dialog-next';
  nextBtn.className = navBtnClass;
  nextBtn.setAttribute('aria-label', 'Próxima foto');
  nextBtn.textContent = '›';

  navWrap.append(prevBtn, counterEl, nextBtn);

  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.dataset.js = 'close-photo-dialog';
  closeBtn.setAttribute('aria-label', 'Fechar visualização');
  closeBtn.className =
    'inline-flex h-8 items-center gap-1 rounded-lg border border-border-input bg-surface px-2.5 text-xs font-medium text-ink transition hover:bg-canvas focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 dark:border-border-input-dark dark:bg-surface-dark dark:text-slate-200 dark:hover:bg-canvas-dark';
  closeBtn.innerHTML = '<span aria-hidden="true" class="text-base leading-none">&times;</span><span>Fechar</span>';

  controls.append(navWrap, closeBtn);
  topBar.append(title, controls);

  const body = document.createElement('div');
  dialog.append(topBar, body);

  function goRelative(delta) {
    if (!navState?.onNavigate) return;
    const nextIndex = navState.index + delta;
    if (nextIndex < 0 || nextIndex >= navState.total) return;
    navState.onNavigate(nextIndex);
  }

  prevBtn.addEventListener('click', () => goRelative(-1));
  nextBtn.addEventListener('click', () => goRelative(1));
  closeBtn.addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', (event) => {
    if (event.target === dialog) dialog.close();
  });
  dialog.addEventListener('keydown', (event) => {
    if (!dialog.open) return;
    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      goRelative(-1);
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      goRelative(1);
    }
  });

  async function open(photo, navigation = null) {
    const currentRequest = ++openRequestId;
    navState = navigation;

    title.textContent = `Foto de ${formatCapturedAt(photo.captured_at)}`;

    if (navigation && navigation.total > 1) {
      navWrap.classList.remove('hidden');
      navWrap.classList.add('inline-flex');
      counterEl.textContent = `${navigation.index + 1}/${navigation.total}`;
      prevBtn.disabled = navigation.index <= 0;
      nextBtn.disabled = navigation.index >= navigation.total - 1;
    } else {
      navWrap.classList.add('hidden');
      navWrap.classList.remove('inline-flex');
    }

    const imageWrap = document.createElement('div');
    imageWrap.className =
      'relative flex min-h-48 items-center justify-center bg-black px-2 py-2 text-sm text-slate-300';
    imageWrap.textContent = 'Carregando imagem…';

    const details = document.createElement('div');
    details.className = 'space-y-3 p-4 sm:p-5';

    if (photo.status === 'concluida') {
      const chips = createDetectionChips(photo.detections || []);
      if (chips) details.appendChild(chips);
    }

    details.appendChild(createOcrBlock(photo));

    const readingDetails = createPhotoReadingDetails(photo);
    if (readingDetails) {
      details.appendChild(readingDetails);
    }

    body.replaceChildren(imageWrap, details);
    if (!dialog.open) dialog.showModal();
    dialog.scrollTop = 0;

    try {
      const url = await getPhotoImageUrl(photo);
      if (currentRequest !== openRequestId) return;

      const holder = document.createElement('div');
      holder.className = 'relative inline-block max-w-full';

      const img = document.createElement('img');
      img.alt = `Foto capturada em ${formatCapturedAt(photo.captured_at)}`;
      img.className = 'block max-h-[48dvh] max-w-full object-contain';
      img.addEventListener('load', () => {
        if (currentRequest !== openRequestId) return;
        holder.appendChild(createBoxOverlay(img, photo.detections || []));
      });
      img.src = url;

      holder.appendChild(img);
      imageWrap.replaceChildren(holder);
    } catch {
      if (currentRequest === openRequestId) {
        imageWrap.textContent = 'Imagem indisponível';
      }
    }
  }

  return { element: dialog, open };
}
