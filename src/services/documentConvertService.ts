/**
 * Conversione documenti PDF ↔ DOCX eseguita nel browser.
 *
 * - PDF → DOCX: estrae il testo con il parser PDF già usato dall'app e ricostruisce un .docx.
 * - DOCX → PDF: legge i paragrafi con docxService e impagina un PDF con jsPDF.
 *
 * Il PDF scansionato (solo immagini) non ha testo estraibile: in quel caso la conversione
 * viene rifiutata con un messaggio che rimanda alla scansione OCR, invece di produrre un
 * documento vuoto.
 */

import { docxService } from './docxService';
import { fileParser } from './fileParser';

const JSPDF_CDN = 'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js';

export type DirezioneConversione = 'pdf-docx' | 'docx-pdf';

export interface RisultatoConversione {
  blob: Blob;
  fileName: string;
  parole: number;
  dettaglio: string;
}

async function caricaJsPdf(): Promise<any> {
  const esistente = (window as any).jspdf?.jsPDF;
  if (esistente) return esistente;

  await new Promise<void>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = JSPDF_CDN;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error('Impossibile caricare la libreria PDF necessaria per la conversione.'));
    document.head.appendChild(script);
  });

  const libreria = (window as any).jspdf?.jsPDF;
  if (!libreria) throw new Error('Libreria PDF non disponibile.');
  return libreria;
}

function titoloSenzaEstensione(file: File): string {
  return file.name.replace(/\.[^/.]+$/, '') || 'documento';
}

function contaParole(testo: string): number {
  return testo.split(/\s+/).filter(Boolean).length;
}

// Caratteri tipografici ricondotti alla codifica usata dai font base dei PDF
function sanificaPerPdf(testo: string): string {
  return testo
    .replace(/\u00A0/g, ' ')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\u2026/g, '...')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '');
}

async function creaPdfDaParagrafi(titolo: string, paragrafi: string[]): Promise<Blob> {
  const jsPDF = await caricaJsPdf();
  const pdf = new jsPDF({ unit: 'mm', format: 'a4', compress: true });

  const margine = 18;
  const larghezzaUtile = 210 - margine * 2;
  const altezzaMassima = 297 - margine;
  let y = margine + 2;

  const scrivi = (testo: string, grassetto: boolean, dimensione: number, spazioDopo: number) => {
    pdf.setFont('helvetica', grassetto ? 'bold' : 'normal');
    pdf.setFontSize(dimensione);
    const interlinea = dimensione * 0.5;
    const righe: string[] = pdf.splitTextToSize(sanificaPerPdf(testo), larghezzaUtile);

    for (const riga of righe) {
      if (y + interlinea > altezzaMassima) {
        pdf.addPage();
        y = margine;
      }
      pdf.text(riga, margine, y);
      y += interlinea;
    }
    y += spazioDopo;
  };

  if (titolo.trim()) {
    scrivi(titolo.trim(), true, 15, 4);
  }

  for (const paragrafo of paragrafi) {
    scrivi(paragrafo, false, 11, 3);
  }

  return pdf.output('blob');
}

export const documentConvertService = {
  /**
   * Converte il file nella direzione richiesta e restituisce il nuovo documento.
   */
  async convert(
    file: File,
    direzione: DirezioneConversione,
    onProgress?: (message: string) => void
  ): Promise<RisultatoConversione> {
    if (direzione === 'pdf-docx') {
      if (!file.name.toLowerCase().endsWith('.pdf')) {
        throw new Error('Per la conversione PDF → DOCX scegli un file .pdf.');
      }

      onProgress?.('Lettura del testo del PDF...');
      const testo = await fileParser.extractTextFromPdf(file);

      if (!testo || testo.includes('non contiene testo estraibile')) {
        throw new Error(
          'Questo PDF non contiene testo digitale (è una scansione fotografica). Scansionalo con la fotocamera per ricavarne il testo, poi converti il risultato.'
        );
      }

      onProgress?.('Creazione del documento Word...');
      const blob = await docxService.createDocxFromPages(titoloSenzaEstensione(file), [testo], onProgress);

      return {
        blob,
        fileName: `${titoloSenzaEstensione(file)}.docx`,
        parole: contaParole(testo),
        dettaglio: 'Documento Word generato dal testo del PDF',
      };
    }

    if (!docxService.isDocx(file)) {
      throw new Error('Per la conversione DOCX → PDF scegli un file .docx.');
    }

    onProgress?.('Lettura del documento Word...');
    const paragrafi = await docxService.extractParagraphs(file, onProgress);

    onProgress?.('Impaginazione del PDF...');
    const blob = await creaPdfDaParagrafi(titoloSenzaEstensione(file), paragrafi);

    return {
      blob,
      fileName: `${titoloSenzaEstensione(file)}.pdf`,
      parole: contaParole(paragrafi.join(' ')),
      dettaglio: 'PDF generato dal contenuto del documento Word (solo testo, senza immagini)',
    };
  },

  /** Scarica un blob con il nome file indicato */
  download(blob: Blob, fileName: string): void {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    // Rilascio ritardato: Safari mobile annullerebbe il download se revocato subito
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  },
};
