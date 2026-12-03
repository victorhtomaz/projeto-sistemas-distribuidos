import { createAlertBanner } from '../components/alert-banner.js';
import { createAppHeader } from '../components/app-header.js';
import { createSessionStatusCard } from '../components/session-status-card.js';
import { createUserProfileCard } from '../components/user-profile-card.js';
import { getUserInfo, logout } from '../services/auth-api.js';
import { refreshAccessToken } from '../services/oidc-service.js';
import { getAuthState, subscribeAuth } from '../state/auth-store.js';
import { ApiError } from '../utils/errors.js';

export function renderHomePage(container, { navigate }) {
  document.title = 'Painel — Monitoramento';

  let disposed = false;

  const page = document.createElement('div');
  page.className = 'min-h-dvh bg-canvas dark:bg-canvas-dark';

  const feedbackSlot = document.createElement('div');
  feedbackSlot.className = 'empty:hidden';

  async function handleLogout() {
    header.setLogoutDisabled(true);
    sessionCard.setLogoutDisabled(true);
    await logout();
    if (!disposed) {
      await navigate('/login', { replace: true });
    }
  }

  async function loadUserInfo() {
    profileCard.setLoading();

    try {
      const info = await getUserInfo();
      if (disposed) return;

      header.setUser({ name: info.name, email: info.email });
      profileCard.setClaims(info);
      sessionCard.updateUser(getAuthState());
    } catch (error) {
      if (disposed || !getAuthState()) return;

      profileCard.setEmpty();
      const title = error instanceof ApiError ? error.title : 'Falha ao obter perfil';
      const detail = error instanceof ApiError ? error.detail : 'Não foi possível carregar os dados da sua conta.';
      feedbackSlot.replaceChildren(createAlertBanner({ variant: 'error', title, detail }));
    }
  }

  async function handleRefresh() {
    sessionCard.setRefreshing(true);
    feedbackSlot.replaceChildren();

    try {
      const refreshedUser = await refreshAccessToken({ force: true });
      if (disposed) return;

      sessionCard.updateUser(refreshedUser);
      feedbackSlot.replaceChildren(
        createAlertBanner({
          variant: 'success',
          title: 'Sessão atualizada',
          detail: 'Sua sessão foi renovada com sucesso.',
        })
      );
    } catch (error) {
      if (disposed || !getAuthState()) return;

      const detail = error instanceof ApiError ? error.detail : 'Não foi possível renovar sua sessão.';
      feedbackSlot.replaceChildren(
        createAlertBanner({ variant: 'error', title: 'Falha ao renovar sessão', detail })
      );
    } finally {
      if (!disposed) {
        sessionCard.setRefreshing(false);
      }
    }
  }

  const header = createAppHeader({ onLogout: handleLogout });
  const profileCard = createUserProfileCard({
    onReload: () => {
      feedbackSlot.replaceChildren();
      loadUserInfo();
    },
  });
  const sessionCard = createSessionStatusCard({
    onRefresh: handleRefresh,
    onLogout: handleLogout,
  });

  const photosCard = document.createElement('section');
  photosCard.className =
    'flex flex-col justify-between gap-4 rounded-2xl border border-border-subtle bg-surface p-5 shadow-xs sm:p-6 dark:border-border-subtle-dark dark:bg-surface-dark';

  const photosText = document.createElement('div');
  photosText.className = 'space-y-1';

  const photosTitle = document.createElement('h2');
  photosTitle.className = 'text-lg font-semibold text-ink dark:text-white';
  photosTitle.textContent = 'Fotos';

  const photosDescription = document.createElement('p');
  photosDescription.className = 'text-sm text-ink-muted dark:text-slate-400';
  photosDescription.textContent = 'Veja as fotos por período, com os objetos identificados e o texto lido.';

  photosText.append(photosTitle, photosDescription);

  const photosLink = document.createElement('a');
  photosLink.href = '/fotos';
  photosLink.dataset.js = 'nav-link';
  photosLink.className =
    'inline-flex h-10 shrink-0 items-center justify-center self-start rounded-xl bg-teal-700 px-5 text-sm font-semibold text-white shadow-xs transition hover:bg-teal-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-2 dark:bg-teal-600 dark:hover:bg-teal-500 dark:focus-visible:ring-offset-surface-dark';
  photosLink.textContent = 'Ver fotos';

  photosCard.append(photosText, photosLink);

  const readingsCard = document.createElement('section');
  readingsCard.className =
    'flex flex-col justify-between gap-4 rounded-2xl border border-border-subtle bg-surface p-5 shadow-xs sm:p-6 dark:border-border-subtle-dark dark:bg-surface-dark';

  const readingsText = document.createElement('div');
  readingsText.className = 'space-y-1';

  const readingsTitle = document.createElement('h2');
  readingsTitle.className = 'text-lg font-semibold text-ink dark:text-white';
  readingsTitle.textContent = 'Leituras dos sensores';

  const readingsDescription = document.createElement('p');
  readingsDescription.className = 'text-sm text-ink-muted dark:text-slate-400';
  readingsDescription.textContent = 'Acompanhe temperatura, umidade, pressão e sinal ao longo do tempo.';

  readingsText.append(readingsTitle, readingsDescription);

  const readingsLink = document.createElement('a');
  readingsLink.href = '/leituras';
  readingsLink.dataset.js = 'nav-link';
  readingsLink.className =
    'inline-flex h-10 shrink-0 items-center justify-center self-start rounded-xl bg-teal-700 px-5 text-sm font-semibold text-white shadow-xs transition hover:bg-teal-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-2 dark:bg-teal-600 dark:hover:bg-teal-500 dark:focus-visible:ring-offset-surface-dark';
  readingsLink.textContent = 'Ver leituras';

  readingsCard.append(readingsText, readingsLink);

  const shortcutsGrid = document.createElement('div');
  shortcutsGrid.className = 'grid grid-cols-1 gap-4 sm:grid-cols-2';
  shortcutsGrid.append(photosCard, readingsCard);

  const main = document.createElement('main');
  main.className = 'mx-auto max-w-4xl space-y-6 px-4 py-6 sm:px-6 sm:py-10';

  const grid = document.createElement('div');
  grid.className = 'grid grid-cols-1 gap-6 lg:grid-cols-3';
  grid.append(profileCard.element, sessionCard.element);

  main.append(feedbackSlot, shortcutsGrid, grid);
  page.append(header.element, main);
  container.replaceChildren(page);

  sessionCard.updateUser(getAuthState());
  loadUserInfo();

  const timerId = window.setInterval(() => {
    const user = getAuthState();
    if (user) {
      sessionCard.updateCountdown(user);
    }
  }, 1000);

  const unsubscribe = subscribeAuth((user) => {
    if (user) {
      sessionCard.updateUser(user);
    }
  });

  return () => {
    disposed = true;
    window.clearInterval(timerId);
    unsubscribe();
  };
}
