function createPulseBar(className) {
  const bar = document.createElement('div');
  bar.className = `animate-pulse motion-reduce:animate-none rounded-lg bg-border-subtle dark:bg-border-subtle-dark ${className}`;
  return bar;
}

export function createSummaryCardsSkeleton() {
  const grid = document.createElement('div');
  grid.className = 'grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4';
  grid.setAttribute('aria-label', 'Carregando resumo dos sensores');

  const fragment = document.createDocumentFragment();
  for (let i = 0; i < 4; i += 1) {
    const card = document.createElement('div');
    card.className =
      'space-y-3 rounded-2xl border border-border-subtle bg-surface p-4 shadow-xs dark:border-border-subtle-dark dark:bg-surface-dark';
    card.append(createPulseBar('h-3 w-20'), createPulseBar('h-7 w-28'), createPulseBar('h-8 w-full'));
    fragment.appendChild(card);
  }
  grid.appendChild(fragment);
  return grid;
}

export function createChartsSkeleton() {
  const grid = document.createElement('div');
  grid.className = 'grid grid-cols-1 gap-4 lg:grid-cols-2';
  grid.setAttribute('aria-label', 'Carregando gráficos das medições');

  const fragment = document.createDocumentFragment();
  for (let i = 0; i < 4; i += 1) {
    const card = document.createElement('div');
    card.className =
      'space-y-3 rounded-2xl border border-border-subtle bg-surface p-5 shadow-xs dark:border-border-subtle-dark dark:bg-surface-dark';
    const header = document.createElement('div');
    header.className = 'flex items-center justify-between gap-2';
    header.append(createPulseBar('h-4 w-24'), createPulseBar('h-3 w-20'));
    card.append(header, createPulseBar('h-44 w-full rounded-xl'));
    fragment.appendChild(card);
  }
  grid.appendChild(fragment);
  return grid;
}

export function createPhotosGridSkeleton(count = 3) {
  const grid = document.createElement('div');
  grid.className = 'grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3';
  grid.setAttribute('aria-label', 'Carregando fotos do período');

  const fragment = document.createDocumentFragment();
  for (let i = 0; i < count; i += 1) {
    const card = document.createElement('div');
    card.className =
      'overflow-hidden rounded-2xl border border-border-subtle bg-surface shadow-xs dark:border-border-subtle-dark dark:bg-surface-dark';

    const media = createPulseBar('aspect-[4/3] w-full rounded-none');
    const body = document.createElement('div');
    body.className = 'space-y-3 p-4';
    const top = document.createElement('div');
    top.className = 'flex items-center justify-between gap-2';
    top.append(createPulseBar('h-4 w-28'), createPulseBar('h-5 w-16 rounded-full'));
    body.append(top, createPulseBar('h-5 w-36 rounded-full'), createPulseBar('h-8 w-full'));

    card.append(media, body);
    fragment.appendChild(card);
  }
  grid.appendChild(fragment);
  return grid;
}

export function createProfileSkeleton() {
  const wrap = document.createElement('div');
  wrap.className = 'divide-y divide-border-subtle pt-1 dark:divide-border-subtle-dark';
  wrap.setAttribute('aria-label', 'Carregando informações da conta');

  const fragment = document.createDocumentFragment();
  for (let i = 0; i < 4; i += 1) {
    const row = document.createElement('div');
    row.className = 'flex items-center justify-between gap-4 py-3.5';
    row.append(createPulseBar('h-4 w-24'), createPulseBar('h-4 w-44'));
    fragment.appendChild(row);
  }
  wrap.appendChild(fragment);
  return wrap;
}
