import { createAlertBanner } from '../components/alert-banner.js';
import { createBrandMark } from '../components/brand-mark.js';
import { setButtonLoading } from '../components/submit-button.js';
import { renderAccountPage } from '../pages/account-page.js';
import { renderCallbackPage } from '../pages/callback-page.js';
import { renderDashboardPage } from '../pages/dashboard-page.js';
import { renderLoginPage } from '../pages/login-page.js';
import { renderNotFoundPage } from '../pages/not-found-page.js';
import { renderPhotosPage } from '../pages/photos-page.js';
import { renderReadingsPage } from '../pages/readings-page.js';
import { renderRegisterPage } from '../pages/register-page.js';
import { startLoginRedirect } from '../services/oidc-service.js';
import { isAuthenticated, subscribeAuth } from '../state/auth-store.js';
import { getReturnUrlParam } from './dom.js';

const PROTECTED_ROUTES = new Map([
  ['/', renderDashboardPage],
  ['/fotos', renderPhotosPage],
  ['/leituras', renderReadingsPage],
  ['/conta', renderAccountPage],
]);

let appContainer = null;
let currentCleanup = null;

function normalizePathname(pathname) {
  if (!pathname || pathname === '/') return '/';
  return pathname.replace(/\/+$/, '') || '/';
}

async function renderRedirectingToAuthorize(container) {
  document.title = 'Autenticando — Monitoramento';

  const main = document.createElement('main');
  main.id = 'main-content';
  main.tabIndex = -1;
  main.className = 'flex min-h-dvh flex-col items-center justify-center px-4 py-8 focus:outline-none';

  const wrap = document.createElement('div');
  wrap.className = 'w-full max-w-md space-y-6';

  const brandWrap = document.createElement('div');
  brandWrap.className = 'flex justify-center';
  brandWrap.appendChild(createBrandMark());

  const card = document.createElement('section');
  card.className =
    'w-full space-y-4 rounded-2xl border border-border-subtle bg-surface p-6 text-center shadow-xs sm:p-8 dark:border-border-subtle-dark dark:bg-surface-dark';

  function showLoadingState() {
    card.replaceChildren();

    const spinner = document.createElement('div');
    spinner.className =
      'mx-auto h-10 w-10 animate-spin rounded-full border-4 border-teal-100 border-t-teal-700 dark:border-border-subtle-dark dark:border-t-teal-400';
    spinner.setAttribute('aria-hidden', 'true');

    const title = document.createElement('h1');
    title.className = 'text-lg font-semibold text-ink dark:text-white';
    title.textContent = 'Iniciando autenticação…';

    const desc = document.createElement('p');
    desc.className = 'text-sm text-ink-muted dark:text-slate-400';
    desc.textContent = 'Redirecionando para o serviço de acesso. Aguarde um instante.';

    card.append(spinner, title, desc);
  }

  function showErrorState() {
    card.replaceChildren();

    const title = document.createElement('h1');
    title.className = 'text-lg font-semibold text-ink dark:text-white';
    title.textContent = 'Não foi possível iniciar o acesso';

    const alert = createAlertBanner({
      variant: 'error',
      title: 'Serviço de autenticação indisponível',
      detail: 'Não foi possível conectar ao servidor para validar sua sessão. Tente novamente ou acesse a tela de login.',
    });

    const actions = document.createElement('div');
    actions.className = 'flex flex-col gap-2.5 pt-1 sm:flex-row';

    const retryBtn = document.createElement('button');
    retryBtn.type = 'button';
    retryBtn.dataset.js = 'retry-authorize-btn';
    retryBtn.className =
      'inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-teal-700 px-4 text-sm font-semibold text-white shadow-xs transition hover:bg-teal-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-teal-700 dark:hover:bg-teal-600';
    retryBtn.textContent = 'Tentar novamente';
    retryBtn.addEventListener('click', async () => {
      setButtonLoading(retryBtn, true, 'Conectando…', 'Tentar novamente');
      try {
        await startLoginRedirect();
      } catch {
        setButtonLoading(retryBtn, false, 'Conectando…', 'Tentar novamente');
      }
    });

    const loginLink = document.createElement('a');
    loginLink.href = '/login';
    loginLink.dataset.js = 'nav-link';
    loginLink.className =
      'inline-flex h-11 flex-1 items-center justify-center rounded-xl border border-border-input bg-surface px-4 text-sm font-semibold text-ink transition hover:bg-canvas focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 dark:border-border-input-dark dark:bg-surface-dark dark:text-slate-200 dark:hover:bg-canvas-dark';
    loginLink.textContent = 'Ir para o login';

    actions.append(retryBtn, loginLink);
    card.append(title, alert, actions);
  }

  showLoadingState();
  wrap.append(brandWrap, card);
  main.appendChild(wrap);
  container.replaceChildren(main);

  try {
    await startLoginRedirect();
  } catch {
    showErrorState();
  }
}

async function renderRoute({ focusMain = false } = {}) {
  if (!appContainer) return;

  if (typeof currentCleanup === 'function') {
    currentCleanup();
    currentCleanup = null;
  }

  const pathname = normalizePathname(window.location.pathname);
  const routeHelpers = { navigate };

  const protectedRenderer = PROTECTED_ROUTES.get(pathname);
  if (protectedRenderer) {
    if (!isAuthenticated()) {
      await renderRedirectingToAuthorize(appContainer);
      return;
    }
    currentCleanup = protectedRenderer(appContainer, routeHelpers) || null;
  } else if (pathname === '/login') {
    if (isAuthenticated() && !getReturnUrlParam()) {
      await navigate('/', { replace: true });
      return;
    }
    currentCleanup = renderLoginPage(appContainer, routeHelpers) || null;
  } else if (pathname === '/register') {
    if (isAuthenticated() && !getReturnUrlParam()) {
      await navigate('/', { replace: true });
      return;
    }
    currentCleanup = renderRegisterPage(appContainer, routeHelpers) || null;
  } else if (pathname === '/callback') {
    currentCleanup = renderCallbackPage(appContainer, routeHelpers) || null;
  } else {
    renderNotFoundPage(appContainer);
  }

  if (focusMain) {
    window.scrollTo({ top: 0, behavior: 'instant' });
    const mainEl = appContainer.querySelector('main');
    if (mainEl) {
      if (!mainEl.hasAttribute('tabindex')) mainEl.tabIndex = -1;
      mainEl.focus({ preventScroll: true });
    }
  }
}

export async function navigate(to, { replace = false } = {}) {
  const targetUrl = new URL(to, window.location.origin);
  const normalizedPath = normalizePathname(targetUrl.pathname);
  const nextHref = normalizedPath + targetUrl.search + targetUrl.hash;
  const currentHref = window.location.pathname + window.location.search + window.location.hash;

  if (nextHref !== currentHref) {
    if (replace) {
      window.history.replaceState(null, '', nextHref);
    } else {
      window.history.pushState(null, '', nextHref);
    }
  }

  await renderRoute({ focusMain: true });
}

export async function initRouter(container) {
  appContainer = container;

  document.addEventListener('click', (event) => {
    if (
      event.defaultPrevented ||
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    ) {
      return;
    }

    const link = event.target.closest('a[data-js="nav-link"]');
    if (!link) return;

    const href = link.getAttribute('href');
    if (!href) return;

    event.preventDefault();
    navigate(href);
  });

  window.addEventListener('popstate', () => {
    renderRoute({ focusMain: true });
  });

  subscribeAuth((user) => {
    const pathname = normalizePathname(window.location.pathname);
    if (!user && PROTECTED_ROUTES.has(pathname)) {
      navigate('/login', { replace: true });
    } else if (user && (pathname === '/login' || pathname === '/register') && !getReturnUrlParam()) {
      navigate('/', { replace: true });
    }
  });

  await renderRoute();
}
