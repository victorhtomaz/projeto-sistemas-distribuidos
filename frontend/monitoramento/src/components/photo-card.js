import { getPhotoImageUrl } from '../services/photos-api.js';
import {
  describeOcr,
  formatCapturedAt,
  formatConfidence,
  labelForClass,
  statusStyle,
} from '../utils/photo-labels.js';
import { createPhotoReadingCompact } from './photo-reading-badge.js';

export function createDetectionChips(detections) {
  const list = document.createElement('ul');
  list.className = 'flex flex-wrap gap-1.5';

  const fragment = document.createDocumentFragment();
  for (const detection of detections) {
    const chip = document.createElement('li');
    chip.className =
      'rounded-full bg-teal-50 px-2.5 py-0.5 text-xs font-medium text-teal-800 dark:bg-teal-950/50 dark:text-teal-200';
    chip.textContent = `${labelForClass(detection.classe)} ${formatConfidence(detection.confianca)}`;
    fragment.appendChild(chip);
  }

  if (detections.length === 0) {
    const none = document.createElement('li');
    none.className = 'text-xs text-ink-muted dark:text-slate-400';
    none.textContent = 'Nenhum objeto identificado';
    fragment.appendChild(none);
  }

  list.appendChild(fragment);
  return list;
}

export function createOcrBlock(photo) {
  const { text, muted } = describeOcr(photo);
  const block = document.createElement('p');
  block.className = muted
    ? 'text-xs text-ink-muted dark:text-slate-400'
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
    img.className = 'h-full w-full object-cover';
    slot.replaceChildren(img);
  } catch {
    slot.textContent = 'Imagem indisponível';
  }
}

export function createPhotoCard(photo) {
  const card = document.createElement('article');
  card.dataset.js = 'photo-card';
  card.className =
    'overflow-hidden rounded-2xl border border-border-subtle bg-surface shadow-xs dark:border-border-subtle-dark dark:bg-surface-dark';

  const openBtn = document.createElement('button');
  openBtn.type = 'button';
  openBtn.dataset.js = 'open-photo';
  openBtn.dataset.photoId = photo.id;
  openBtn.setAttribute('aria-label', 'Ver foto ampliada');
  openBtn.className =
    'block aspect-[4/3] w-full bg-canvas focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-teal-600 dark:bg-canvas-dark';

  const slot = document.createElement('div');
  slot.dataset.js = 'photo-image-slot';
  slot.dataset.photoId = photo.id;
  slot.className = 'flex h-full w-full items-center justify-center text-xs text-ink-muted dark:text-slate-400';
  slot.textContent = 'Carregando imagem…';
  openBtn.appendChild(slot);

  const body = document.createElement('div');
  body.className = 'space-y-3 p-4';

  const top = document.createElement('div');
  top.className = 'flex flex-wrap items-center justify-between gap-2';

  const date = document.createElement('time');
  date.dateTime = photo.captured_at;
  date.className = 'text-sm font-semibold text-ink dark:text-white';
  date.textContent = formatCapturedAt(photo.captured_at);

  const status = statusStyle(photo.status);
  const badge = document.createElement('span');
  badge.className = `rounded-full px-2.5 py-0.5 text-xs font-medium ${status.className}`;
  badge.textContent = status.label;

  top.append(date, badge);
  body.append(top, createDetectionChips(photo.detections || []));

  const readingBlock = createPhotoReadingCompact(photo);
  if (readingBlock) {
    body.appendChild(readingBlock);
  }

  body.appendChild(createOcrBlock(photo));
  card.append(openBtn, body);
  return card;
}
