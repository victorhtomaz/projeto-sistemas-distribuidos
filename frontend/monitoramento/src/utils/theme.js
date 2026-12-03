const STORAGE_KEY = 'monitoramento.theme';
const VALID_PREFERENCES = new Set(['system', 'light', 'dark']);
const CYCLE_ORDER = ['system', 'light', 'dark'];

let preference = 'system';
let initialized = false;
let mediaQuery = null;
const listeners = new Set();

function readStoredPreference() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    return VALID_PREFERENCES.has(raw) ? raw : 'system';
  } catch {
    return 'system';
  }
}

function writeStoredPreference(value) {
  try {
    window.localStorage.setItem(STORAGE_KEY, value);
  } catch {
    // Ignora falhas de persistência em modos restritos.
  }
}

function resolveDark(pref) {
  if (pref === 'dark') return true;
  if (pref === 'light') return false;
  return Boolean(mediaQuery?.matches ?? window.matchMedia?.('(prefers-color-scheme: dark)').matches);
}

function applyTheme() {
  const dark = resolveDark(preference);
  document.documentElement.classList.toggle('dark', dark);
  for (const listener of listeners) {
    try {
      listener({ preference, isDark: dark });
    } catch {
      // Isola falhas individuais de assinantes.
    }
  }
}

export function initTheme() {
  if (initialized) return;
  initialized = true;

  preference = readStoredPreference();
  if (typeof window !== 'undefined' && window.matchMedia) {
    mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
    mediaQuery.addEventListener('change', () => {
      if (preference === 'system') {
        applyTheme();
      }
    });
  }

  applyTheme();
}

export function getThemePreference() {
  return preference;
}

export function isDarkTheme() {
  return resolveDark(preference);
}

export function setThemePreference(next) {
  const normalized = VALID_PREFERENCES.has(next) ? next : 'system';
  preference = normalized;
  writeStoredPreference(normalized);
  applyTheme();
}

export function cycleThemePreference() {
  const idx = CYCLE_ORDER.indexOf(preference);
  const next = CYCLE_ORDER[(idx + 1) % CYCLE_ORDER.length];
  setThemePreference(next);
  return next;
}

export function subscribeTheme(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
