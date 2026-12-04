import { createBrandMark } from '../components/brand-mark.js';

export function renderNotFoundPage(container) {
  document.title = 'Página não encontrada — Monitoramento';

  const main = document.createElement('main');
  main.id = 'main-content';
  main.tabIndex = -1;
  main.className = 'flex min-h-dvh flex-col items-center justify-center px-4 py-8 focus:outline-none';

  const shell = document.createElement('div');
  shell.className = 'w-full max-w-md space-y-6';

  const brandWrap = document.createElement('div');
  brandWrap.className = 'flex justify-center';
  brandWrap.appendChild(createBrandMark());

  const card = document.createElement('section');
  card.className =
    'w-full space-y-4 rounded-2xl border border-border-subtle bg-surface p-8 text-center shadow-xs dark:border-border-subtle-dark dark:bg-surface-dark';

  const code = document.createElement('p');
  code.className = 'text-sm font-semibold text-teal-700 dark:text-teal-400';
  code.textContent = '404';

  const title = document.createElement('h1');
  title.className = 'text-2xl font-bold text-ink dark:text-white';
  title.textContent = 'Página não encontrada';

  const desc = document.createElement('p');
  desc.className = 'text-sm text-ink-muted dark:text-slate-400';
  desc.textContent = 'A rota informada não existe neste aplicativo.';

  const link = document.createElement('a');
  link.href = '/';
  link.dataset.js = 'nav-link';
  link.className =
    'inline-flex h-11 items-center justify-center rounded-xl bg-teal-700 px-5 text-sm font-semibold text-white transition hover:bg-teal-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 dark:bg-teal-700 dark:hover:bg-teal-600';
  link.textContent = 'Ir para a página inicial';

  card.append(code, title, desc, link);
  shell.append(brandWrap, card);
  main.appendChild(shell);
  container.replaceChildren(main);
}
