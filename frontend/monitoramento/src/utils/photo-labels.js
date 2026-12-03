const CLASS_LABELS = {
  cup: 'Copo',
  vase: 'Vaso',
  'potted plant': 'Vaso com planta',
};

const STATUS_STYLES = {
  concluida: {
    label: 'Analisada',
    className: 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200',
  },
  processando: {
    label: 'Processando',
    className: 'bg-amber-50 text-amber-800 dark:bg-amber-950/50 dark:text-amber-200',
  },
  pendente: {
    label: 'Pendente',
    className: 'bg-amber-50 text-amber-800 dark:bg-amber-950/50 dark:text-amber-200',
  },
  erro: {
    label: 'Falha na análise',
    className: 'bg-rose-50 text-rose-800 dark:bg-rose-950/50 dark:text-rose-200',
  },
};

export function labelForClass(className) {
  return CLASS_LABELS[className] || className;
}

export function statusStyle(status) {
  return STATUS_STYLES[status] || { label: status || '—', className: STATUS_STYLES.pendente.className };
}

export function formatCapturedAt(iso) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return '—';
  }
  return date.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'medium' });
}

export function formatConfidence(value) {
  return `${Math.round(Number(value) * 100)}%`;
}

/**
 * Texto lido pelo Tesseract, ou uma explicação do porquê de não haver texto.
 * Devolve { text, muted }: `muted` indica que é uma explicação, não o texto lido.
 */
export function describeOcr(photo) {
  if (photo.status === 'erro') {
    return { text: `Falha na análise${photo.error ? `: ${photo.error}` : '.'}`, muted: true };
  }
  if (photo.status !== 'concluida') {
    return { text: 'Análise em andamento…', muted: true };
  }
  if (!photo.ocr_executed) {
    return { text: 'Nenhum objeto encontrado; o OCR não foi executado.', muted: true };
  }
  if (!photo.ocr_text) {
    return { text: 'Objeto encontrado, mas nenhum texto legível.', muted: true };
  }
  return { text: photo.ocr_text, muted: false };
}
