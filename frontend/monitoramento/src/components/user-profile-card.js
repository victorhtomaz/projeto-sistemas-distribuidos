import { formatRoleLabels } from '../utils/format.js';
import { createProfileSkeleton } from './skeleton.js';

function createClaimRow(label, valueNode) {
  const row = document.createElement('div');
  row.className = 'flex flex-col gap-1 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:gap-4';

  const dt = document.createElement('dt');
  dt.className = 'shrink-0 text-sm text-ink-muted dark:text-slate-400';
  dt.textContent = label;

  const dd = document.createElement('dd');
  dd.className = 'min-w-0 text-sm font-medium text-ink sm:text-right dark:text-slate-100';

  if (valueNode instanceof Node) {
    dd.appendChild(valueNode);
  } else {
    dd.classList.add('break-all');
    dd.textContent = valueNode || '—';
  }

  row.append(dt, dd);
  return row;
}

function createRoleBadges(role) {
  const labels = formatRoleLabels(role);
  if (labels.length === 0) return '—';

  const wrap = document.createElement('span');
  wrap.className = 'inline-flex flex-wrap justify-end gap-1.5';

  for (const label of labels) {
    const badge = document.createElement('span');
    const isAdmin = label === 'Administrador';
    badge.className = isAdmin
      ? 'inline-flex items-center rounded-full bg-teal-50 px-2.5 py-0.5 text-xs font-semibold text-teal-800 dark:bg-teal-950/70 dark:text-teal-200'
      : 'inline-flex items-center rounded-full bg-canvas px-2.5 py-0.5 text-xs font-medium text-ink-muted dark:bg-canvas-dark dark:text-slate-300';
    badge.textContent = label;
    wrap.appendChild(badge);
  }

  return wrap;
}

function createIdentifierValue(sub) {
  if (!sub) return '—';

  const wrap = document.createElement('span');
  wrap.className = 'inline-flex max-w-full items-center gap-2';

  const code = document.createElement('code');
  code.className =
    'break-all rounded-lg bg-canvas px-2 py-0.5 font-mono text-xs text-ink dark:bg-canvas-dark dark:text-slate-200';
  code.textContent = sub;

  const copyBtn = document.createElement('button');
  copyBtn.type = 'button';
  copyBtn.dataset.js = 'copy-sub-btn';
  copyBtn.className =
    'shrink-0 rounded-lg border border-border-input px-2 py-0.5 text-[11px] font-medium text-ink-muted transition hover:bg-canvas hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 dark:border-border-input-dark dark:text-slate-400 dark:hover:bg-canvas-dark dark:hover:text-white';
  copyBtn.textContent = 'Copiar';
  copyBtn.setAttribute('aria-label', 'Copiar identificador da conta');

  copyBtn.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(sub);
      copyBtn.textContent = 'Copiado';
      window.setTimeout(() => {
        copyBtn.textContent = 'Copiar';
      }, 1800);
    } catch {
      copyBtn.textContent = 'Falhou';
      window.setTimeout(() => {
        copyBtn.textContent = 'Copiar';
      }, 1800);
    }
  });

  wrap.append(code, copyBtn);
  return wrap;
}

export function createUserProfileCard({ onReload }) {
  const card = document.createElement('section');
  card.className =
    'rounded-2xl border border-border-subtle bg-surface p-5 shadow-xs sm:p-6 lg:col-span-2 dark:border-border-subtle-dark dark:bg-surface-dark';

  const header = document.createElement('div');
  header.className =
    'flex flex-wrap items-center justify-between gap-3 border-b border-border-subtle pb-4 dark:border-border-subtle-dark';

  const title = document.createElement('h2');
  title.className = 'text-lg font-semibold text-ink dark:text-white';
  title.textContent = 'Dados da conta';

  const reloadBtn = document.createElement('button');
  reloadBtn.type = 'button';
  reloadBtn.dataset.js = 'reload-userinfo-btn';
  reloadBtn.className =
    'inline-flex h-9 items-center justify-center rounded-xl border border-border-input px-3.5 text-xs font-medium text-ink transition hover:bg-canvas focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 disabled:cursor-not-allowed disabled:opacity-50 dark:border-border-input-dark dark:text-slate-200 dark:hover:bg-canvas-dark';
  reloadBtn.textContent = 'Atualizar';
  reloadBtn.addEventListener('click', onReload);

  header.append(title, reloadBtn);

  const bodySlot = document.createElement('div');
  bodySlot.dataset.js = 'claims-container';

  card.append(header, bodySlot);

  function setLoading() {
    reloadBtn.disabled = true;
    bodySlot.replaceChildren(createProfileSkeleton());
  }

  function setClaims(info) {
    reloadBtn.disabled = false;

    const claimsList = document.createElement('dl');
    claimsList.dataset.js = 'claims-list';
    claimsList.className = 'divide-y divide-border-subtle pt-1 dark:divide-border-subtle-dark';

    const rows = [
      ['Nome', info?.name],
      ['E-mail', info?.email],
      ['Perfil', createRoleBadges(info?.role)],
      ['Identificador', createIdentifierValue(info?.sub)],
    ];

    const fragment = document.createDocumentFragment();
    for (const [label, value] of rows) {
      fragment.appendChild(createClaimRow(label, value));
    }
    claimsList.appendChild(fragment);
    bodySlot.replaceChildren(claimsList);
  }

  function setEmpty() {
    reloadBtn.disabled = false;
    const emptyP = document.createElement('p');
    emptyP.className = 'py-4 text-sm text-ink-muted dark:text-slate-400';
    emptyP.textContent = 'Nenhuma informação disponível no momento.';
    bodySlot.replaceChildren(emptyP);
  }

  return { element: card, setLoading, setClaims, setEmpty };
}
