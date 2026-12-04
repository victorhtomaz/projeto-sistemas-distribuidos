import { ApiError } from '../utils/errors.js';
import { createAlertBanner } from './alert-banner.js';
import { createSubmitButton, setButtonLoading } from './submit-button.js';

const SUBMIT_LABEL = 'Enviar e analisar';
const MAX_FILE_BYTES = 25 * 1024 * 1024;
const JPEG_NAME_REGEX = /\.jpe?g$/i;

const UPLOAD_ICON_SVG =
  '<svg class="h-6 w-6 text-teal-700 dark:text-teal-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" d="M12 16V4m0 0-4 4m4-4 4 4M4 16v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" /></svg>';

function formatFileSize(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1).replace('.', ',')} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2).replace('.', ',')} MB`;
}

function validateFile(file) {
  const isJpeg = file.type === 'image/jpeg' || JPEG_NAME_REGEX.test(file.name);
  if (!isJpeg) {
    return {
      title: 'Formato não suportado',
      detail: 'Selecione uma foto no formato JPEG (.jpg ou .jpeg) original da câmera.',
    };
  }
  if (file.size > MAX_FILE_BYTES) {
    return {
      title: 'Arquivo grande demais',
      detail: 'O tamanho máximo permitido é de 25 MB.',
    };
  }
  return null;
}

/**
 * Formulário de envio de foto (visível só para administradores).
 * `onUpload(file)` deve devolver a foto analisada ou lançar um ApiError.
 */
export function createPhotoUploadForm({ onUpload }) {
  let selectedFile = null;
  let previewUrl = null;
  let uploading = false;

  const form = document.createElement('form');
  form.dataset.js = 'photo-upload-form';
  form.noValidate = true;
  form.className =
    'space-y-4 rounded-2xl border border-border-subtle bg-surface p-5 shadow-xs sm:p-6 dark:border-border-subtle-dark dark:bg-surface-dark';

  const header = document.createElement('div');
  header.className = 'space-y-1';

  const title = document.createElement('h2');
  title.className = 'text-lg font-semibold text-ink dark:text-white';
  title.textContent = 'Enviar foto';

  const hint = document.createElement('p');
  hint.className = 'text-xs text-ink-muted dark:text-slate-400';
  hint.textContent =
    'Envie o JPEG original da câmera (até 25 MB). Capturas de tela e fotos recebidas pelo WhatsApp perdem a data e a hora e são recusadas.';

  header.append(title, hint);

  const input = document.createElement('input');
  input.id = 'photo-file-input';
  input.type = 'file';
  input.accept = 'image/jpeg,.jpg,.jpeg';
  input.dataset.js = 'photo-file-input';
  input.setAttribute('aria-label', 'Arquivo da foto (JPEG)');
  input.className = 'sr-only';

  const dropzone = document.createElement('label');
  dropzone.htmlFor = input.id;
  dropzone.dataset.js = 'photo-dropzone';
  dropzone.className =
    'flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border-input bg-canvas/70 px-4 py-5 text-center transition hover:border-teal-600 hover:bg-canvas focus-within:ring-2 focus-within:ring-teal-600 dark:border-border-input-dark dark:bg-canvas-dark/70 dark:hover:border-teal-500 dark:hover:bg-canvas-dark';

  const dropContent = document.createElement('div');
  dropContent.className = 'flex flex-col items-center gap-1.5';
  dropzone.append(input, dropContent);

  const actionsRow = document.createElement('div');
  actionsRow.className = 'flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-end';

  const clearBtn = document.createElement('button');
  clearBtn.type = 'button';
  clearBtn.dataset.js = 'photo-clear-file';
  clearBtn.className =
    'hidden h-11 items-center justify-center rounded-xl border border-border-input px-4 text-sm font-medium text-ink transition hover:bg-canvas focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 disabled:cursor-not-allowed disabled:opacity-50 dark:border-border-input-dark dark:text-slate-200 dark:hover:bg-canvas-dark';
  clearBtn.textContent = 'Remover seleção';

  const submit = createSubmitButton(SUBMIT_LABEL);
  submit.classList.replace('w-full', 'sm:w-auto');
  submit.classList.add('w-full', 'shrink-0');

  actionsRow.append(clearBtn, submit);

  const feedback = document.createElement('div');
  feedback.className = 'empty:hidden';

  form.append(header, dropzone, actionsRow, feedback);

  function revokePreview() {
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
      previewUrl = null;
    }
  }

  function renderDropContent() {
    dropContent.replaceChildren();

    if (!selectedFile) {
      clearBtn.classList.add('hidden');
      clearBtn.classList.remove('inline-flex');

      const iconWrap = document.createElement('span');
      iconWrap.innerHTML = UPLOAD_ICON_SVG;

      const primary = document.createElement('p');
      primary.className = 'text-sm font-medium text-ink dark:text-slate-100';
      primary.textContent = 'Clique para escolher ou arraste um arquivo JPEG aqui';

      const secondary = document.createElement('p');
      secondary.className = 'text-xs text-ink-muted dark:text-slate-400';
      secondary.textContent = 'Formato .jpg ou .jpeg · Máximo 25 MB';

      dropContent.append(iconWrap, primary, secondary);
      return;
    }

    clearBtn.classList.remove('hidden');
    clearBtn.classList.add('inline-flex');

    const previewRow = document.createElement('div');
    previewRow.className = 'flex w-full max-w-md items-center gap-3 text-left';

    if (previewUrl) {
      const thumb = document.createElement('img');
      thumb.src = previewUrl;
      thumb.alt = `Prévia de ${selectedFile.name}`;
      thumb.className = 'h-14 w-14 shrink-0 rounded-lg border border-border-subtle object-cover dark:border-border-subtle-dark';
      previewRow.appendChild(thumb);
    }

    const meta = document.createElement('div');
    meta.className = 'min-w-0 flex-1';

    const fileName = document.createElement('p');
    fileName.className = 'break-all text-sm font-medium text-ink dark:text-slate-100';
    fileName.textContent = selectedFile.name;

    const fileSize = document.createElement('p');
    fileSize.className = 'text-xs tabular-nums text-ink-muted dark:text-slate-400';
    fileSize.textContent = `${formatFileSize(selectedFile.size)} · Clique na área para trocar`;

    meta.append(fileName, fileSize);
    previewRow.appendChild(meta);
    dropContent.appendChild(previewRow);
  }

  function selectFile(file) {
    feedback.replaceChildren();
    revokePreview();

    if (!file) {
      selectedFile = null;
      input.value = '';
      renderDropContent();
      return;
    }

    const validationError = validateFile(file);
    if (validationError) {
      selectedFile = null;
      input.value = '';
      renderDropContent();
      feedback.replaceChildren(createAlertBanner({ variant: 'error', ...validationError }));
      return;
    }

    selectedFile = file;
    previewUrl = URL.createObjectURL(file);
    renderDropContent();
  }

  input.addEventListener('change', () => {
    selectFile(input.files?.[0] || null);
  });

  clearBtn.addEventListener('click', () => {
    if (uploading) return;
    selectFile(null);
  });

  dropzone.addEventListener('dragover', (event) => {
    if (uploading) return;
    event.preventDefault();
    dropzone.classList.add('border-teal-600', 'bg-teal-50/50', 'dark:bg-teal-950/30');
  });

  dropzone.addEventListener('dragleave', () => {
    dropzone.classList.remove('border-teal-600', 'bg-teal-50/50', 'dark:bg-teal-950/30');
  });

  dropzone.addEventListener('drop', (event) => {
    event.preventDefault();
    dropzone.classList.remove('border-teal-600', 'bg-teal-50/50', 'dark:bg-teal-950/30');
    if (uploading) return;
    const dropped = event.dataTransfer?.files?.[0];
    if (dropped) selectFile(dropped);
  });

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    feedback.replaceChildren();

    const file = selectedFile || input.files?.[0];
    if (!file) {
      feedback.replaceChildren(
        createAlertBanner({
          variant: 'error',
          title: 'Escolha uma foto',
          detail: 'Selecione um arquivo JPEG para enviar.',
        })
      );
      return;
    }

    const validationError = validateFile(file);
    if (validationError) {
      feedback.replaceChildren(createAlertBanner({ variant: 'error', ...validationError }));
      return;
    }

    uploading = true;
    setButtonLoading(submit, true, 'Analisando…', SUBMIT_LABEL);
    input.disabled = true;
    clearBtn.disabled = true;
    dropzone.classList.add('pointer-events-none', 'opacity-60');

    try {
      const photo = await onUpload(file);
      selectFile(null);
      feedback.replaceChildren(
        createAlertBanner({
          variant: photo?.status === 'erro' ? 'error' : 'success',
          title: photo?.status === 'erro' ? 'Foto salva, mas a análise falhou' : 'Foto enviada e analisada',
          detail: photo?.status === 'erro' ? photo.error || '' : 'Ela já aparece na lista abaixo.',
        })
      );
    } catch (error) {
      const isApiError = error instanceof ApiError;
      feedback.replaceChildren(
        createAlertBanner({
          variant: 'error',
          title: isApiError ? error.title : 'Falha ao enviar a foto',
          detail: isApiError ? error.detail : 'Não foi possível enviar a foto.',
        })
      );
    } finally {
      uploading = false;
      setButtonLoading(submit, false, '', SUBMIT_LABEL);
      input.disabled = false;
      clearBtn.disabled = false;
      dropzone.classList.remove('pointer-events-none', 'opacity-60');
    }
  });

  renderDropContent();

  return { element: form, dispose: revokePreview };
}
