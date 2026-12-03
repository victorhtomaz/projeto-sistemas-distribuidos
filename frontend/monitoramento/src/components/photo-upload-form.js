import { ApiError } from '../utils/errors.js';
import { createAlertBanner } from './alert-banner.js';
import { createSubmitButton, setButtonLoading } from './submit-button.js';

const SUBMIT_LABEL = 'Enviar e analisar';

/**
 * Formulário de envio de foto (visível só para administradores).
 * `onUpload(file)` deve devolver a foto analisada ou lançar um ApiError.
 */
export function createPhotoUploadForm({ onUpload }) {
  const form = document.createElement('form');
  form.dataset.js = 'photo-upload-form';
  form.noValidate = true;
  form.className =
    'space-y-3 rounded-2xl border border-border-subtle bg-surface p-5 shadow-xs sm:p-6 dark:border-border-subtle-dark dark:bg-surface-dark';

  const title = document.createElement('h2');
  title.className = 'text-lg font-semibold text-ink dark:text-white';
  title.textContent = 'Enviar foto';

  const hint = document.createElement('p');
  hint.className = 'text-xs text-ink-muted dark:text-slate-400';
  hint.textContent =
    'Envie o JPEG original da câmera. Capturas de tela e fotos recebidas pelo WhatsApp perdem a data e a hora e são recusadas.';

  const row = document.createElement('div');
  row.className = 'flex flex-col gap-3 sm:flex-row sm:items-center';

  const input = document.createElement('input');
  input.type = 'file';
  input.accept = 'image/jpeg';
  input.dataset.js = 'photo-file-input';
  input.setAttribute('aria-label', 'Arquivo da foto (JPEG)');
  input.className =
    'block w-full text-sm text-ink file:mr-3 file:h-10 file:rounded-xl file:border-0 file:bg-canvas file:px-4 file:text-sm file:font-medium file:text-ink hover:file:bg-border-subtle dark:text-slate-200 dark:file:bg-canvas-dark dark:file:text-slate-200';

  const submit = createSubmitButton(SUBMIT_LABEL);
  submit.classList.replace('w-full', 'sm:w-auto');
  submit.classList.add('w-full', 'shrink-0');

  row.append(input, submit);

  const feedback = document.createElement('div');
  feedback.className = 'empty:hidden';

  form.append(title, hint, row, feedback);

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    feedback.replaceChildren();

    const file = input.files?.[0];
    if (!file) {
      feedback.replaceChildren(
        createAlertBanner({ variant: 'error', title: 'Escolha uma foto', detail: 'Selecione um arquivo JPEG para enviar.' })
      );
      return;
    }

    setButtonLoading(submit, true, 'Analisando…', SUBMIT_LABEL);
    input.disabled = true;

    try {
      const photo = await onUpload(file);
      input.value = '';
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
      setButtonLoading(submit, false, '', SUBMIT_LABEL);
      input.disabled = false;
    }
  });

  return { element: form };
}
