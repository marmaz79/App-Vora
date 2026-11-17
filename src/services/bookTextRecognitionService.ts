import { Book } from '../types';
import { pdfStorage } from './pdfStorage';
import { pdfjsLib } from './pdfRenderer';
import { tesseractOcr } from './tesseractOcr';
import { fileParser } from './fileParser';
import { storageService } from './storageService';

export interface RecognitionProgress {
  stage: 'init' | 'extracting' | 'ocr' | 'cleaning' | 'complete' | 'error';
  current: number;
  total: number;
  message: string;
  percent: number;
  isOcr?: boolean;
}

/**
 * Checks if the pages of a book consist solely of placeholder strings
 * generated during upload or camera scanning before OCR is performed.
 */
export function isPlaceholderPages(pages?: string[]): boolean {
  if (!pages || pages.length === 0) return true;

  return pages.every((p) => {
    const trimmed = (p || '').trim();
    if (!trimmed) return true;
    if (/^Pagina \d+ del documento/i.test(trimmed)) return true;
    if (/^Documento PDF scansionato/i.test(trimmed)) return true;
    if (trimmed === 'Documento PDF scansionato pronto per la lettura.') return true;
    if (trimmed === '(Nessun testo presente in questa pagina.)') return true;
    if (trimmed === '(Nessun testo trovato nel PDF)') return true;
    if (trimmed === 'Il documento PDF non contiene testo estraibile.') return true;
    return false;
  });
}

/**
 * Determines whether a book requires text recognition / OCR when the user
 * clicks on "Leggi" or "Leggi libro".
 */
export function needsTextRecognition(book: Book): boolean {
  if (isPlaceholderPages(book.pages)) {
    return (
      book.file_type === 'pdf' ||
      book.file_type === 'scan' ||
      Boolean(book.imageUrls && book.imageUrls.length > 0) ||
      Boolean(book.pdfUrl)
    );
  }
  return false;
}

/**
 * Performs full text recognition on a book:
 * - For digital PDFs: extracts authentic text via PDF.js with line detection in milliseconds
 * - For scanned PDFs: renders pages onto canvas and runs Tesseract OCR per page
 * - For camera scans (imageUrls): runs Tesseract OCR per page
 * - Updates the book in localStorage and cloud and returns the updated book
 */
export async function recognizeBookText(
  book: Book,
  onProgress?: (progress: RecognitionProgress) => void,
  abortSignal?: AbortSignal
): Promise<Book> {
  const extractedPages: string[] = [];

  onProgress?.({
    stage: 'init',
    current: 0,
    total: 1,
    message: `Inizializzazione riconoscimento testo per "${book.title}"...`,
    percent: 5,
  });

  // ==========================================
  // CASE 1: PDF DOCUMENT (Uploaded or created)
  // ==========================================
  if (book.file_type === 'pdf' || book.pdfUrl) {
    try {
      let arrayBuffer: ArrayBuffer | null = null;
      const blob = await pdfStorage.getPdfBlob(book.book_id);
      if (blob) {
        arrayBuffer = await blob.arrayBuffer();
      } else if (book.pdfUrl) {
        const res = await fetch(book.pdfUrl);
        arrayBuffer = await res.arrayBuffer();
      }

      if (!arrayBuffer) {
        throw new Error('Sorgente file PDF non disponibile');
      }

      const doc = await pdfjsLib.getDocument({
        data: new Uint8Array(arrayBuffer),
        cMapPacked: true,
      }).promise;

      const numPages = doc.numPages || 1;

      for (let i = 1; i <= numPages; i++) {
        if (abortSignal?.aborted) {
          throw new Error('Riconoscimento annullato');
        }

        const page = await doc.getPage(i);

        // 1. Check for native digital text stream in PDF
        const textContent = await page.getTextContent();
        let lastY: number | null = null;
        const pageLines: string[] = [];
        let currentLine = '';

        for (const item of textContent.items as any[]) {
          const str = item.str || '';
          if (!str) continue;
          const currentY = item.transform ? item.transform[5] : null;
          if (lastY !== null && currentY !== null && Math.abs(currentY - lastY) > 5) {
            if (currentLine.trim()) pageLines.push(currentLine.trim());
            currentLine = str;
          } else {
            currentLine += (currentLine ? ' ' : '') + str;
          }
          lastY = currentY;
        }
        if (currentLine.trim()) pageLines.push(currentLine.trim());
        const digitalText = pageLines.join('\n').trim();

        // If digital text is rich enough (>= 40 chars), use it directly
        if (digitalText.length >= 40) {
          const cleanText = fileParser.cleanCorruptedText(digitalText);
          extractedPages.push(cleanText);

          onProgress?.({
            stage: 'extracting',
            current: i,
            total: numPages,
            message: `Estratto testo digitale pagina ${i} di ${numPages}`,
            percent: Math.round((i / numPages) * 100),
            isOcr: false,
          });
        } else {
          // Scanned page without text layer: render to canvas and run Tesseract OCR
          onProgress?.({
            stage: 'ocr',
            current: i,
            total: numPages,
            message: `Riconoscimento OCR scansione pagina ${i} di ${numPages}...`,
            percent: Math.round(((i - 0.5) / numPages) * 100),
            isOcr: true,
          });

          const viewport = page.getViewport({ scale: 1.75 });
          const canvas = document.createElement('canvas');
          canvas.width = Math.floor(viewport.width);
          canvas.height = Math.floor(viewport.height);
          const ctx = canvas.getContext('2d');

          if (ctx) {
            await (page.render({ canvasContext: ctx, viewport, canvas } as any).promise);
            const dataUrl = canvas.toDataURL('image/jpeg', 0.88);

            const ocrResult = await tesseractOcr.recognize(dataUrl, {
              engine: 'tesseract',
              language: 'ita',
              enhanceContrast: true,
              onProgress: (p) => {
                const step = (p.progress || 0);
                const overallPct = Math.min(
                  98,
                  Math.round(((i - 1 + step) / numPages) * 100)
                );
                onProgress?.({
                  stage: 'ocr',
                  current: i,
                  total: numPages,
                  message: `Pagina ${i}/${numPages}: ${p.message || 'Elaborazione OCR...'}`,
                  percent: overallPct,
                  isOcr: true,
                });
              },
            });

            const recognized = fileParser.cleanCorruptedText(ocrResult.text || '');
            extractedPages.push(
              recognized.trim() || `(Pagina ${i} - nessun testo leggibile rilevato dall'OCR)`
            );
          } else {
            extractedPages.push(`Pagina ${i} del documento`);
          }
        }
      }
    } catch (pdfErr: any) {
      if (pdfErr.message === 'Riconoscimento annullato') throw pdfErr;
      console.warn('Errore elaborazione PDF in bookTextRecognitionService:', pdfErr);
    }
  }

  // ==========================================
  // CASE 2: SCANNED BOOK WITH IMAGE URLS
  // ==========================================
  else if (book.imageUrls && book.imageUrls.length > 0) {
    const total = book.imageUrls.length;
    for (let i = 0; i < total; i++) {
      if (abortSignal?.aborted) {
        throw new Error('Riconoscimento annullato');
      }

      const imgUrl = book.imageUrls[i];
      onProgress?.({
        stage: 'ocr',
        current: i + 1,
        total,
        message: `Riconoscimento OCR scansione pagina ${i + 1} di ${total}...`,
        percent: Math.round((i / total) * 100),
        isOcr: true,
      });

      try {
        const ocrResult = await tesseractOcr.recognize(imgUrl, {
          engine: 'tesseract',
          language: 'ita',
          enhanceContrast: true,
          onProgress: (p) => {
            const step = p.progress || 0;
            const overallPct = Math.min(98, Math.round(((i + step) / total) * 100));
            onProgress?.({
              stage: 'ocr',
              current: i + 1,
              total,
              message: `Scansione ${i + 1}/${total}: ${p.message || 'Analisi OCR...'}`,
              percent: overallPct,
              isOcr: true,
            });
          },
        });

        const recognized = fileParser.cleanCorruptedText(ocrResult.text || '');
        extractedPages.push(
          recognized.trim() || `(Scansione ${i + 1} - nessun testo leggibile rilevato dall'OCR)`
        );
      } catch (ocrErr) {
        console.warn(`Errore OCR immagine ${i + 1}:`, ocrErr);
        extractedPages.push(`Scansione ${i + 1}`);
      }
    }
  }

  // Fallback to existing pages if extraction yielded nothing
  const finalPages = extractedPages.length > 0 ? extractedPages : (book.pages || ['(Testo non disponibile)']);

  onProgress?.({
    stage: 'complete',
    current: finalPages.length,
    total: finalPages.length,
    message: 'Riconoscimento testo completato con successo!',
    percent: 100,
  });

  const updatedBook: Book = {
    ...book,
    pages: finalPages,
    ocr_engine: 'Vora OCR',
  };

  storageService.updateBook(updatedBook);
  return updatedBook;
}
