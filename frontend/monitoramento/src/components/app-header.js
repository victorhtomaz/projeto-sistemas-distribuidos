import { createBrandMark } from './brand-mark.js';

const NAV_ITEMS = Object.freeze([
  { path: '/', label: 'Dashboard' },
  { path: '/fotos', label: 'Fotos' },
  { path: '/leituras', label: 'Leituras' },
  { path: '/conta', label: 'Conta' },
]);

function createNavList(currentPath, extraClass) {
  const nav = document.createElement('nav');
  nav.dataset.js = 'main-nav';
  nav.setAttribute('aria-label', 'Navegação principal');
  nav.className = extraClass;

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
        'inline-flex h-9 items-center rounded-xl bg-teal-50 px-3 text-sm font-semibold text-teal-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 dark:bg-teal-950/60 dark:text-teal-200';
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

  const inner = document.createElement('div');
  inner.className = 'mx-auto max-w-4xl space-y-2.5 px-4 py-3 sm:px-6 md:space-y-0';

  const topRow = document.createElement('div');
  topRow.className = 'flex items-center justify-between gap-4';

  const brandLink = document.createElement('a');
  brandLink.href = '/';
  brandLink.dataset.js = 'nav-link';
  brandLink.className =
    'rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600';
  brandLink.appendChild(createBrandMark());

  const desktopNav = createNavList(currentPath, 'hidden items-center gap-1 md:flex');

  const actions = document.createElement('div');
  actions.className = 'flex items-center gap-3';

  const userBadge = document.createElement('div');
  userBadge.className = 'hidden text-right sm:block';

  const userNameEl = document.createElement('p');
  userNameEl.dataset.js = 'header-user-name';
  userNameEl.className = 'text-sm font-semibold text-ink dark:text-white';
  userNameEl.textContent = 'Carregando…';

  const userEmailEl = document.createElement('p');
  userEmailEl.dataset.js = 'header-user-email';
  userEmailEl.className = 'text-xs text-ink-muted dark:text-slate-400';

  userBadge.append(userNameEl, userEmailEl);

  const logoutBtn = document.createElement('button');
  logoutBtn.type = 'button';
  logoutBtn.dataset.js = 'header-logout-btn';
  logoutBtn.className =
    'inline-flex h-9 items-center justify-center rounded-xl border border-border-input bg-surface px-3.5 text-sm font-medium text-ink transition hover:bg-canvas focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 disabled:cursor-not-allowed disabled:opacity-50 dark:border-border-input-dark dark:bg-surface-dark dark:text-slate-200 dark:hover:bg-canvas-dark';
  logoutBtn.textContent = 'Sair';
  logoutBtn.addEventListener('click', onLogout);

  actions.append(userBadge, logoutBtn);
  topRow.append(brandLink, desktopNav, actions);

  const mobileNav = createNavList(
    currentPath,
    'flex flex-wrap items-center gap-1 border-t border-border-subtle pt-2 dark:border-border-subtle-dark md:hidden'
  );

  inner.append(topRow, mobileNav);
  header.appendChild(inner);

  function setUser({ name, email }) {
    userNameEl.textContent = name || email || 'Usuário';
    userEmailEl.textContent = email || '';
  }

  function setLogoutDisabled(disabled) {
    logoutBtn.disabled = disabled;
  }

  return { element: header, setUser, setLogoutDisabled };
}
