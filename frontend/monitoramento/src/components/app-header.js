import { cycleThemePreference, getThemePreference, subscribeTheme } from '../utils/theme.js';
import { createBrandMark } from './brand-mark.js';

const NAV_ITEMS = Object.freeze([
  { path: '/', label: 'Dashboard' },
  { path: '/fotos', label: 'Fotos' },
  { path: '/leituras', label: 'Leituras' },
  { path: '/conta', label: 'Conta' },
]);

const THEME_META = Object.freeze({
  system: {
    label: 'Tema: automático (sistema). Clique para mudar para claro',
    short: 'Auto',
    icon: '<svg class="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><rect x="3" y="4" width="18" height="12" rx="2" /><path stroke-linecap="round" d="M8 20h8M12 16v4" /></svg>',
  },
  light: {
    label: 'Tema: claro. Clique para mudar para escuro',
    short: 'Claro',
    icon: '<svg class="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><circle cx="12" cy="12" r="4" /><path stroke-linecap="round" d="M12 2v2m0 16v2M4.93 4.93l1.41 1.41m11.32 11.32 1.41 1.41M2 12h2m16 0h2M4.93 19.07l1.41-1.41m11.32-11.32 1.41-1.41" /></svg>',
  },
  dark: {
    label: 'Tema: escuro. Clique para mudar para automático',
    short: 'Escuro',
    icon: '<svg class="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79Z" /></svg>',
  },
});

function createNavList(currentPath) {
  const nav = document.createElement('nav');
  nav.dataset.js = 'main-nav';
  nav.setAttribute('aria-label', 'Navegação principal');
  nav.className =
    'order-last flex w-full flex-wrap items-center gap-1 border-t border-border-subtle pt-2.5 md:order-none md:w-auto md:border-t-0 md:pt-0 dark:border-border-subtle-dark';

  const fragment = document.createDocumentFragment();
  for (const item of NAV_ITEMS) {
    const isActive = item.path === currentPath;
    const link = document.createElement('a');
    link.href = item.path;
    link.dataset.js = 'nav-link';
    link.textContent = item.label;

    if (isActive) {
      link.setAttribute('aria-current', 'page');
      link.className =
        'inline-flex h-9 items-center rounded-xl bg-teal-50 px-3 text-sm font-semibold text-teal-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 dark:bg-teal-950/70 dark:text-teal-200';
    } else {
      link.className =
        'inline-flex h-9 items-center rounded-xl px-3 text-sm font-medium text-ink-muted transition hover:bg-canvas hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 dark:text-slate-400 dark:hover:bg-canvas-dark dark:hover:text-white';
    }

    fragment.appendChild(link);
  }

  nav.appendChild(fragment);
  return nav;
}

export function createAppHeader({ onLogout, currentPath = '/' }) {
  const header = document.createElement('header');
  header.className =
    'sticky top-0 z-20 border-b border-border-subtle bg-surface/90 backdrop-blur-md dark:border-border-subtle-dark dark:bg-surface-dark/90';

  const skipLink = document.createElement('a');
  skipLink.href = '#main-content';
  skipLink.className =
    'sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-3 focus:z-50 focus:rounded-xl focus:bg-teal-700 focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white focus:shadow-md focus:outline-none focus:ring-2 focus:ring-teal-400';
  skipLink.textContent = 'Pular para o conteúdo principal';

  const inner = document.createElement('div');
  inner.className = 'mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-x-4 gap-y-2.5 px-4 py-3 sm:px-6';

  const brandLink = document.createElement('a');
  brandLink.href = '/';
  brandLink.dataset.js = 'nav-link';
  brandLink.setAttribute('aria-label', 'Monitoramento — ir para o início');
  brandLink.className =
    'rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600';
  brandLink.appendChild(createBrandMark());

  const mainNav = createNavList(currentPath);

  const actions = document.createElement('div');
  actions.className = 'flex items-center gap-2 sm:gap-2.5';

  const userLink = document.createElement('a');
  userLink.href = '/conta';
  userLink.dataset.js = 'nav-link';
  userLink.className =
    'hidden rounded-xl px-2 py-1 text-right transition hover:bg-canvas focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 sm:block dark:hover:bg-canvas-dark';

  const userNameEl = document.createElement('p');
  userNameEl.dataset.js = 'header-user-name';
  userNameEl.className = 'text-sm font-semibold text-ink dark:text-white';
  userNameEl.textContent = 'Usuário';

  const userEmailEl = document.createElement('p');
  userEmailEl.dataset.js = 'header-user-email';
  userEmailEl.className = 'text-xs text-ink-muted dark:text-slate-400';

  userLink.append(userNameEl, userEmailEl);

  const themeBtn = document.createElement('button');
  themeBtn.type = 'button';
  themeBtn.dataset.js = 'theme-toggle-btn';
  themeBtn.className =
    'inline-flex h-9 w-9 items-center justify-center rounded-xl border border-border-input bg-surface text-ink-muted transition hover:bg-canvas hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 dark:border-border-input-dark dark:bg-surface-dark dark:text-slate-300 dark:hover:bg-canvas-dark dark:hover:text-white';

  function renderThemeButton(pref) {
    const meta = THEME_META[pref] || THEME_META.system;
    themeBtn.innerHTML = meta.icon;
    themeBtn.setAttribute('aria-label', meta.label);
    themeBtn.title = `Tema: ${meta.short}`;
  }

  renderThemeButton(getThemePreference());
  themeBtn.addEventListener('click', () => {
    const next = cycleThemePreference();
    renderThemeButton(next);
  });

  const unsubscribeTheme = subscribeTheme(({ preference }) => {
    if (!header.isConnected) {
      unsubscribeTheme();
      return;
    }
    renderThemeButton(preference);
  });

  const logoutBtn = document.createElement('button');
  logoutBtn.type = 'button';
  logoutBtn.dataset.js = 'header-logout-btn';
  logoutBtn.className =
    'inline-flex h-9 items-center justify-center rounded-xl border border-border-input bg-surface px-3.5 text-sm font-medium text-ink transition hover:bg-canvas focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 disabled:cursor-not-allowed disabled:opacity-50 dark:border-border-input-dark dark:bg-surface-dark dark:text-slate-200 dark:hover:bg-canvas-dark';
  logoutBtn.textContent = 'Sair';
  logoutBtn.addEventListener('click', onLogout);

  actions.append(userLink, themeBtn, logoutBtn);
  inner.append(brandLink, mainNav, actions);
  header.append(skipLink, inner);

  function setUser({ name, email }) {
    userNameEl.textContent = name || email || 'Usuário';
    userEmailEl.textContent = email || '';
  }

  function setLogoutDisabled(disabled) {
    logoutBtn.disabled = disabled;
  }

  return {
    element: header,
    setUser,
    setLogoutDisabled,
    dispose: unsubscribeTheme,
  };
}
