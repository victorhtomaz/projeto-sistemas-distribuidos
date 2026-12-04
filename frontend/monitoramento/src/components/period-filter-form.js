import {
  fromDatetimeLocalEndValue,
  fromDatetimeLocalValue,
  rangeFromPreset,
  toDatetimeLocalValue,
} from '../utils/period.js';
import { createAlertBanner } from './alert-banner.js';

const INPUT_BASE =
  'h-10 w-full rounded-xl border bg-surface px-3 text-sm text-ink transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 dark:bg-canvas-dark dark:text-slate-100';
const INPUT_NORMAL_BORDER = 'border-border-input dark:border-border-input-dark';
const INPUT_ERROR_BORDER = 'border-rose-500 dark:border-rose-500';

const PRESET_IDLE_CLASS =
  'inline-flex h-9 items-center justify-center rounded-xl border border-border-input px-3.5 text-xs font-medium text-ink transition hover:bg-canvas focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 dark:border-border-input-dark dark:text-slate-200 dark:hover:bg-canvas-dark';
const PRESET_ACTIVE_CLASS =
  'inline-flex h-9 items-center justify-center rounded-xl border border-teal-700 bg-teal-50 px-3.5 text-xs font-semibold text-teal-800 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 dark:border-teal-500 dark:bg-teal-950/70 dark:text-teal-200';

const PRESETS = Object.freeze([
  ['24h', 'Últimas 24 h'],
  ['7d', '7 dias'],
  ['30d', '30 dias'],
]);

function createField(labelText, inputElement, hintText = '') {
  const label = document.createElement('label');
  label.className = 'block space-y-1 text-xs font-medium text-ink-muted dark:text-slate-400';
  label.textContent = labelText;
  label.appendChild(inputElement);

  if (hintText) {
    const hint = document.createElement('span');
    hint.className = 'block text-[11px] font-normal text-ink-muted/85 dark:text-slate-500';
    hint.textContent = hintText;
    label.appendChild(hint);
  }

  return label;
}

export function createPeriodFilterForm({
  dataJsPrefix,
  formDataJs,
  showDevice = false,
  deviceHint = '',
  windowOptions = null,
  actionLink = null,
  onSearch,
}) {
  const form = document.createElement('form');
  form.dataset.js = formDataJs;
  form.noValidate = true;
  form.className =
    'space-y-4 rounded-2xl border border-border-subtle bg-surface p-5 shadow-xs sm:p-6 dark:border-border-subtle-dark dark:bg-surface-dark';

  const fromInput = document.createElement('input');
  fromInput.type = 'datetime-local';
  fromInput.name = 'from';
  fromInput.dataset.js = `${dataJsPrefix}-from`;
  fromInput.className = `${INPUT_BASE} ${INPUT_NORMAL_BORDER}`;

  const toInput = document.createElement('input');
  toInput.type = 'datetime-local';
  toInput.name = 'to';
  toInput.dataset.js = `${dataJsPrefix}-to`;
  toInput.className = `${INPUT_BASE} ${INPUT_NORMAL_BORDER}`;

  const fields = [createField('De', fromInput), createField('Até', toInput)];

  let windowSelect = null;
  if (Array.isArray(windowOptions) && windowOptions.length > 0) {
    windowSelect = document.createElement('select');
    windowSelect.name = 'window';
    windowSelect.dataset.js = `${dataJsPrefix}-window`;
    windowSelect.className = `${INPUT_BASE} ${INPUT_NORMAL_BORDER}`;
    for (const [value, text] of windowOptions) {
      const option = document.createElement('option');
      option.value = value;
      option.textContent = text;
      windowSelect.appendChild(option);
    }
    fields.push(createField('Agrupamento', windowSelect));
  }

  let deviceInput = null;
  let deviceDatalist = null;
  if (showDevice) {
    const listId = `${dataJsPrefix}-devices-list`;
    deviceInput = document.createElement('input');
    deviceInput.type = 'text';
    deviceInput.name = 'device';
    deviceInput.placeholder = 'Todos os sensores';
    deviceInput.dataset.js = `${dataJsPrefix}-device`;
    deviceInput.setAttribute('list', listId);
    deviceInput.className = `${INPUT_BASE} ${INPUT_NORMAL_BORDER}`;

    deviceDatalist = document.createElement('datalist');
    deviceDatalist.id = listId;
    fields.push(createField('Sensor (opcional)', deviceInput, deviceHint));
  }

  const gridCols =
    fields.length >= 4
      ? 'grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4'
      : fields.length === 3
        ? 'grid grid-cols-1 gap-3 sm:grid-cols-3'
        : 'grid grid-cols-1 gap-3 sm:grid-cols-2';

  const fieldsGrid = document.createElement('div');
  fieldsGrid.className = gridCols;
  fieldsGrid.append(...fields);
  if (deviceDatalist) fieldsGrid.appendChild(deviceDatalist);

  const presetsRow = document.createElement('div');
  presetsRow.className = 'flex flex-wrap items-center gap-2';

  let activePreset = null;
  const presetButtons = new Map();

  for (const [preset, label] of PRESETS) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.dataset.js = 'period-preset';
    btn.dataset.preset = preset;
    btn.setAttribute('aria-pressed', 'false');
    btn.className = PRESET_IDLE_CLASS;
    btn.textContent = label;
    presetButtons.set(preset, btn);
    presetsRow.appendChild(btn);
  }

  const searchBtn = document.createElement('button');
  searchBtn.type = 'submit';
  searchBtn.dataset.js = `${dataJsPrefix}-search`;
  searchBtn.className =
    'inline-flex h-9 items-center justify-center rounded-xl bg-teal-700 px-4 text-xs font-semibold text-white transition hover:bg-teal-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-teal-700 dark:hover:bg-teal-600 dark:focus-visible:ring-offset-surface-dark';
  searchBtn.textContent = 'Buscar';
  presetsRow.appendChild(searchBtn);

  if (actionLink) {
    const link = document.createElement('a');
    link.href = actionLink.href;
    link.dataset.js = 'nav-link';
    link.className =
      'inline-flex h-9 items-center justify-center rounded-xl border border-teal-700 px-3.5 text-xs font-semibold text-teal-700 transition hover:bg-teal-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-2 sm:ml-auto dark:border-teal-500 dark:text-teal-300 dark:hover:bg-teal-950/50 dark:focus-visible:ring-offset-surface-dark';
    link.textContent = actionLink.label;
    presetsRow.appendChild(link);
  }

  const errorSlot = document.createElement('div');
  errorSlot.className = 'empty:hidden';

  form.append(fieldsGrid, presetsRow, errorSlot);

  function setDateInvalid(invalid) {
    for (const input of [fromInput, toInput]) {
      if (invalid) {
        input.setAttribute('aria-invalid', 'true');
        input.classList.remove(...INPUT_NORMAL_BORDER.split(' '));
        input.classList.add(...INPUT_ERROR_BORDER.split(' '));
      } else {
        input.removeAttribute('aria-invalid');
        input.classList.remove(...INPUT_ERROR_BORDER.split(' '));
        input.classList.add(...INPUT_NORMAL_BORDER.split(' '));
      }
    }
  }

  function updatePresetVisual(nextPreset) {
    activePreset = nextPreset;
    for (const [preset, btn] of presetButtons.entries()) {
      const isActive = preset === activePreset;
      btn.setAttribute('aria-pressed', String(isActive));
      btn.className = isActive ? PRESET_ACTIVE_CLASS : PRESET_IDLE_CLASS;
    }
  }

  function clearError() {
    setDateInvalid(false);
    errorSlot.replaceChildren();
  }

  function setPeriod({ from, to }, preset = null) {
    fromInput.value = toDatetimeLocalValue(from);
    toInput.value = toDatetimeLocalValue(to);
    updatePresetVisual(preset);
    clearError();
  }

  function applyPreset(preset, { triggerSearch = false } = {}) {
    setPeriod(rangeFromPreset(preset), preset);
    if (triggerSearch) submitSearch();
  }

  function getValues() {
    return {
      from: fromDatetimeLocalValue(fromInput.value),
      to: fromDatetimeLocalEndValue(toInput.value),
      device: deviceInput ? deviceInput.value : '',
      window: windowSelect ? windowSelect.value : '',
    };
  }

  function submitSearch() {
    const values = getValues();
    if (!values.from || !values.to || values.to < values.from) {
      setDateInvalid(true);
      errorSlot.replaceChildren(
        createAlertBanner({
          variant: 'error',
          title: 'Período inválido',
          detail: 'Informe as duas datas, com o início anterior ou igual ao fim.',
        })
      );
      fromInput.focus();
      return false;
    }

    clearError();
    onSearch(values);
    return true;
  }

  function setLoading(loading) {
    searchBtn.disabled = loading;
    searchBtn.textContent = loading ? 'Buscando…' : 'Buscar';
  }

  function updateDeviceSuggestions(readings) {
    if (!deviceDatalist || !Array.isArray(readings)) return;
    const devices = [...new Set(readings.map((r) => r?.device).filter(Boolean))].sort();
    if (devices.length === 0) return;

    const fragment = document.createDocumentFragment();
    for (const dev of devices) {
      const option = document.createElement('option');
      option.value = dev;
      fragment.appendChild(option);
    }
    deviceDatalist.replaceChildren(fragment);
  }

  for (const input of [fromInput, toInput]) {
    input.addEventListener('input', () => {
      updatePresetVisual(null);
      clearError();
    });
  }

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    submitSearch();
  });

  form.addEventListener('click', (event) => {
    const btn = event.target.closest('[data-js="period-preset"]');
    if (!btn) return;
    applyPreset(btn.dataset.preset, { triggerSearch: true });
  });

  return {
    element: form,
    fromInput,
    toInput,
    setPeriod,
    applyPreset,
    getValues,
    submitSearch,
    setLoading,
    updateDeviceSuggestions,
  };
}
