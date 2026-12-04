import { createAlertBanner } from '../components/alert-banner.js';
import { createAppHeader } from '../components/app-header.js';
import { createSessionStatusCard } from '../components/session-status-card.js';
import { createUserProfileCard } from '../components/user-profile-card.js';
import { getUserInfo, logout } from '../services/auth-api.js';
import { refreshAccessToken } from '../services/oidc-service.js';
import { getAuthState, subscribeAuth } from '../state/auth-store.js';
import { ApiError } from '../utils/errors.js';

export function renderAccountPage(container, { navigate }) {
  document.title = 'Conta — Monitoramento';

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

  const initialUser = getAuthState();
  const header = createAppHeader({ onLogout: handleLogout, currentPath: '/conta' });
  header.setUser({ name: initialUser?.profile?.name, email: initialUser?.profile?.email });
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

  const heading = document.createElement('div');
  heading.className = 'space-y-1';

  const title = document.createElement('h1');
  title.className = 'text-xl font-semibold text-ink dark:text-white';
  title.textContent = 'Minha conta';

  const subtitle = document.createElement('p');
  subtitle.className = 'text-sm text-ink-muted dark:text-slate-400';
  subtitle.textContent = 'Dados do seu perfil e controle da sessão ativa.';

  heading.append(title, subtitle);

  const main = document.createElement('main');
  main.id = 'main-content';
  main.tabIndex = -1;
  main.className = 'mx-auto max-w-4xl space-y-6 px-4 py-6 focus:outline-none sm:px-6 sm:py-10';

  const grid = document.createElement('div');
  grid.className = 'grid grid-cols-1 gap-6 lg:grid-cols-3';
  grid.append(profileCard.element, sessionCard.element);

  main.append(heading, feedbackSlot, grid);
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
    header.dispose();
  };
}
