import { getPhotoImageUrl } from '../services/photos-api.js';
import { formatCapturedAt, labelForClass, formatConfidence } from '../utils/photo-labels.js';
import { createDetectionChips, createOcrBlock } from './photo-card.js';
import { createPhotoReadingDetails } from './photo-reading-badge.js';

const SVG_NS = 'http://www.w3.org/2000/svg';

/** Desenha as caixas do YOLO sobre a imagem (coordenadas em pixels da foto original). */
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
  const dialog = document.createElement('dialog');
  dialog.dataset.js = 'photo-dialog';
  dialog.className =
    'm-auto w-[min(92vw,56rem)] max-h-[92vh] overflow-y-auto rounded-2xl border border-border-subtle bg-surface p-0 text-ink shadow-lg backdrop:bg-black/60 dark:border-border-subtle-dark dark:bg-surface-dark dark:text-slate-100';

  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.dataset.js = 'close-photo-dialog';
  closeBtn.className =
    'absolute right-3 top-3 z-10 inline-flex h-9 items-center rounded-xl bg-black/60 px-3 text-xs font-medium text-white hover:bg-black/75 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400';
  closeBtn.textContent = 'Fechar';

  const content = document.createElement('div');
  content.className = 'relative';
  dialog.append(closeBtn, content);

  closeBtn.addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', (event) => {
    if (event.target === dialog) dialog.close(); // clique no fundo
  });

  async function open(photo) {
    const imageWrap = document.createElement('div');
    imageWrap.className =
      'relative flex min-h-48 items-center justify-center bg-black text-sm text-slate-300';
    imageWrap.textContent = 'Carregando imagem…';

    const details = document.createElement('div');
    details.className = 'space-y-3 p-5';

    const title = document.createElement('h2');
    title.className = 'text-base font-semibold text-ink dark:text-white';
    title.textContent = `Foto de ${formatCapturedAt(photo.captured_at)}`;
    details.append(title, createDetectionChips(photo.detections || []), createOcrBlock(photo));

    const readingDetails = createPhotoReadingDetails(photo);
    if (readingDetails) {
      details.appendChild(readingDetails);
    }

    content.replaceChildren(imageWrap, details);
    if (!dialog.open) dialog.showModal();

    try {
      const url = await getPhotoImageUrl(photo);
      const holder = document.createElement('div');
      holder.className = 'relative inline-block max-w-full';

      const img = document.createElement('img');
      img.alt = `Foto capturada em ${formatCapturedAt(photo.captured_at)}`;
      img.className = 'block max-h-[65vh] max-w-full';
      img.addEventListener('load', () => {
        holder.appendChild(createBoxOverlay(img, photo.detections || []));
      });
      img.src = url;

      holder.appendChild(img);
      imageWrap.replaceChildren(holder);
    } catch {
      imageWrap.textContent = 'Imagem indisponível';
    }
  }

  return { element: dialog, open };
}
