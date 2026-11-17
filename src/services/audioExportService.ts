import { Book } from '../types';

export interface AudioExportOptions {
  book: Book;
  scope: 'current-page' | 'whole-book';
  pageIndex?: number;
  voiceName?: string;
  rate?: number;
}

export interface AudioExportResult {
  blob: Blob;
  blobUrl: string;
  filename: string;
  fileSizeBytes: number;
  durationSeconds: number;
  voiceName: string;
  wordsCount: number;
  scope: 'current-page' | 'whole-book';
  pageNumber?: number;
}

export function formatAudioDuration(seconds: number): string {
  if (!seconds || seconds <= 0) return '0s';
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  if (mins === 0) return `${secs} sec`;
  if (secs === 0) return `${mins} min`;
  return `${mins} min ${secs} sec`;
}

export function formatAudioFileSize(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 B';
  if (bytes > 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(1).replace('.', ',')} MB`;
  }
  return `${Math.round(bytes / 1024)} KB`;
}

export function downloadAudioBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, 1000);
}

// Convert base64 data to Blob
function base64ToBlob(base64: string, mimeType: string = 'audio/wav'): Blob {
  const cleanBase64 = base64.includes(',') ? base64.split(',')[1] : base64;
  const binaryString = window.atob(cleanBase64);
  const len = binaryString.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  return new Blob([bytes], { type: mimeType });
}

export async function exportBookToAudio(
  options: AudioExportOptions,
  onProgress?: (step: string, percent: number) => void
): Promise<AudioExportResult> {
  const { book, scope, pageIndex = 0, voiceName = 'Kore', rate = 1.0 } = options;

  let textToExport = '';
  let wordsCount = 0;
  let pageDisplayNumber: number | undefined;

  if (scope === 'current-page') {
    const rawPage = book.pages[pageIndex] || '';
    textToExport = rawPage.trim();
    pageDisplayNumber = pageIndex + 1;
  } else {
    textToExport = (book.pages || []).join('\n\n').trim();
  }

  if (!textToExport) {
    throw new Error('Il contenuto del libro selezionato è vuoto.');
  }

  wordsCount = textToExport.split(/\s+/).filter(Boolean).length;

  onProgress?.('Connessione al motore vocale...', 15);

  const safeBookTitle = (book.title || 'audiolibro')
    .toLowerCase()
    .replace(/[^a-z0-9àèéìòù]+/gi, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 40) || 'audiolibro';

  const defaultFilename =
    scope === 'current-page'
      ? `${safeBookTitle}_pag_${(pageIndex || 0) + 1}.wav`
      : `${safeBookTitle}_completo.wav`;

  onProgress?.('Sintesi vocale in corso...', 35);

  const response = await fetch('/api/tts/export', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      text: textToExport,
      title: scope === 'current-page' ? `${book.title} (Pagina ${pageIndex + 1})` : book.title,
      voiceName,
      rate,
    }),
  });

  if (!response.ok) {
    throw new Error(`Errore server durante la generazione audio (HTTP ${response.status})`);
  }

  onProgress?.('Elaborazione file audio WAV...', 75);

  const data = await response.json();

  if (!data.success || !data.audio) {
    throw new Error(data.error || 'Impossibile generare il file audio.');
  }

  onProgress?.('Finalizzazione download...', 95);

  const blob = base64ToBlob(data.audio, data.mimeType || 'audio/wav');
  const blobUrl = URL.createObjectURL(blob);
  const filename = data.filename || defaultFilename;

  onProgress?.('File pronto!', 100);

  return {
    blob,
    blobUrl,
    filename,
    fileSizeBytes: data.fileSizeBytes || blob.size,
    durationSeconds: data.durationSeconds || Math.round(blob.size / 48000),
    voiceName: data.voiceName || voiceName,
    wordsCount,
    scope,
    pageNumber: pageDisplayNumber,
  };
}
