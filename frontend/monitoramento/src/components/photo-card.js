import { getPhotoImageUrl } from '../services/photos-api.js';
import {
  describeOcr,
  formatCapturedAt,
  formatConfidence,
  labelForClass,
  statusStyle,
} from '../utils/photo-labels.js';
import { createPhotoReadingCompact } from './photo-reading-badge.js';

const PLACEHOLDER_SVG =
  '<svg class="h-7 w-7 opacity-40" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2" /><circle cx="8.5" cy="10" r="1.5" /><path stroke-linecap="round" stroke-linejoin="round" d="m21 15-4.5-4.5a1.5 1.5 0 0 0-2.12 0L6 19" /></svg>';

export function createDetectionChips(detections) {
  if (!Array.isArray(detections) || detections.length === 0) {
    return null;
  }

  const list = document.createElement('ul');
  list.className = 'flex flex-wrap gap-1.5';

  const fragment = document.createDocumentFragment();
  for (const detection of detections) {
    const chip = document.createElement('li');
    chip.className =
      'rounded-full bg-teal-50 px-2.5 py-0.5 text-xs font-medium text-teal-800 dark:bg-teal-950/60 dark:text-teal-200';
    chip.textContent = `${labelForClass(detection.classe)} ${formatConfidence(detection.confianca)}`;
    fragment.appendChild(chip);
  }

  list.appendChild(fragment);
  return list;
}

export function createOcrBlock(photo) {
  const { text, muted } = describeOcr(photo);
  const block = document.createElement('p');
  block.className = muted
    ? 'text-xs leading-relaxed text-ink-muted dark:text-slate-400'
    : 'whitespace-pre-line rounded-lg bg-canvas px-3 py-2 text-sm text-ink dark:bg-canvas-dark dark:text-slate-100';
  block.textContent = text;
  return block;
}

/** Baixa a imagem do cartão (chamado quando ele aparece na tela). */
export async function loadCardImage(slot, photo) {
  if (slot.dataset.loaded) return;
  slot.dataset.loaded = 'true';

  try {
    const url = await getPhotoImageUrl(photo);
    const img = document.createElement('img');
    img.src = url;
    img.alt = `Foto capturada em ${formatCapturedAt(photo.captured_at)}`;
    img.className =
      'h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.03]';
    slot.classList.remove('animate-pulse', 'motion-reduce:animate-none');
    slot.replaceChildren(img);
  } catch {
    slot.classList.remove('animate-pulse', 'motion-reduce:animate-none');
    slot.textContent = 'Imagem indisponível';
  }
}

export function createPhotoCard(photo) {
  const card = document.createElement('article');
  card.dataset.js = 'photo-card';
  card.className =
    'flex flex-col overflow-hidden rounded-2xl border border-border-subtle bg-surface shadow-xs transition hover:border-border-input dark:border-border-subtle-dark dark:bg-surface-dark dark:hover:border-border-input-dark';

  const openBtn = document.createElement('button');
  openBtn.type = 'button';
  openBtn.dataset.js = 'open-photo';
  openBtn.dataset.photoId = photo.id;
  openBtn.setAttribute('aria-label', `Ampliar foto de ${formatCapturedAt(photo.captured_at)}`);
  openBtn.className =
    'group relative block aspect-[4/3] w-full overflow-hidden bg-canvas focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-teal-600 dark:bg-canvas-dark';

  const slot = document.createElement('div');
  slot.dataset.js = 'photo-image-slot';
  slot.dataset.photoId = photo.id;
  slot.className =
    'flex h-full w-full animate-pulse motion-reduce:animate-none flex-col items-center justify-center gap-1.5 text-xs text-ink-muted dark:text-slate-400';
  slot.innerHTML = `${PLACEHOLDER_SVG}<span class="sr-only">Carregando imagem…</span>`;

  const zoomHint = document.createElement('span');
  zoomHint.setAttribute('aria-hidden', 'true');
  zoomHint.className =
    'pointer-events-none absolute bottom-2.5 right-2.5 rounded-lg bg-black/65 px-2.5 py-1 text-[11px] font-medium text-white opacity-0 backdrop-blur-xs transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100';
  zoomHint.textContent = 'Ampliar';

  openBtn.append(slot, zoomHint);

  const body = document.createElement('div');
  body.className = 'flex flex-1 flex-col gap-3 p-4';

  const top = document.createElement('div');
  top.className = 'flex items-center justify-between gap-2';

  const date = document.createElement('time');
  date.dateTime = photo.captured_at;
  date.className = 'truncate text-xs font-semibold tabular-nums text-ink sm:text-sm dark:text-white';
  date.textContent = formatCapturedAt(photo.captured_at);

  const status = statusStyle(photo.status);
  const badge = document.createElement('span');
  badge.className = `shrink-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-medium ${status.className}`;
  badge.textContent = status.label;

  top.append(date, badge);
  body.appendChild(top);

  if (photo.status === 'concluida') {
    const chips = createDetectionChips(photo.detections || []);
    if (chips) {
      body.appendChild(chips);
    }
  }

  const readingBlock = createPhotoReadingCompact(photo);
  if (readingBlock) {
    body.appendChild(readingBlock);
  }

  body.appendChild(createOcrBlock(photo));
  card.append(openBtn, body);
  return card;
}
