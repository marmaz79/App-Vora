/**
 * Lettura e scrittura dei documenti Word (.docx) interamente nel browser.
 *
 * Un DOCX è un archivio ZIP in formato OOXML: estraiamo `word/document.xml` con JSZip
 * (la stessa libreria già usata per gli EPUB) e ricostruiamo il documento con lo stesso
 * standard. Nessuna chiamata al server, quindi funziona anche nella versione pubblica.
 */

const JSZIP_CDN = 'https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js';
const WORD_NS = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';

export const MIME_DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

async function caricaJSZip(): Promise<any> {
  const esistente = (window as any).JSZip;
  if (esistente) return esistente;

  await new Promise<void>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = JSZIP_CDN;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error('Impossibile caricare la libreria ZIP necessaria per i file Word.'));
    document.head.appendChild(script);
  });

  const libreria = (window as any).JSZip;
  if (!libreria) throw new Error('Libreria ZIP non disponibile.');
  return libreria;
}

function estensione(file: File): string {
  return file.name.split('.').pop()?.toLowerCase() || '';
}

function escapeXml(testo: string): string {
  return testo
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/**
 * Estrae i paragrafi del documento mantenendo tabulazioni e interruzioni di riga interne.
 */
async function estraiParagrafi(file: File, onProgress?: (message: string) => void): Promise<string[]> {
  if (estensione(file) === 'doc') {
    throw new Error(
      'Il formato Word 97-2003 (.doc) è binario e non leggibile nel browser: apr' + "ilo in Word e salvalo come .docx."
    );
  }

  onProgress?.('Apertura del documento Word...');
  const JSZip = await caricaJSZip();
  const archivio = await JSZip.loadAsync(await file.arrayBuffer());
  const voce = archivio.file('word/document.xml');

  if (!voce) {
    throw new Error('Il file non sembra un documento Word valido (manca word/document.xml).');
  }

  onProgress?.('Estrazione del testo...');
  const xml = await voce.async('string');
  const documento = new DOMParser().parseFromString(xml, 'application/xml');

  if (documento.getElementsByTagName('parsererror').length > 0) {
    throw new Error('Il contenuto del documento Word non è leggibile (XML non valido).');
  }

  const paragrafi: string[] = [];
  const nodiParagrafo = documento.getElementsByTagNameNS(WORD_NS, 'p');

  for (let i = 0; i < nodiParagrafo.length; i++) {
    const nodoParagrafo = nodiParagrafo[i];
    const figli = nodoParagrafo.getElementsByTagName('*');
    let testo = '';

    for (let j = 0; j < figli.length; j++) {
      const figlio = figli[j];
      if (figlio.namespaceURI !== WORD_NS) continue;
      if (figlio.localName === 't') {
        testo += figlio.textContent || '';
      } else if (figlio.localName === 'tab') {
        testo += '\t';
      } else if (figlio.localName === 'br' || figlio.localName === 'cr') {
        testo += '\n';
      }
    }

    const pulito = testo.replace(/\u00A0/g, ' ').replace(/[ \t]+$/gm, '').replace(/\n{3,}/g, '\n\n').trim();
    if (pulito) paragrafi.push(pulito);
  }

  if (paragrafi.length === 0) {
    throw new Error('Il documento Word non contiene testo leggibile (potrebbe essere composto solo da immagini o campi).');
  }

  return paragrafi;
}

/**
 * Genera un .docx valido (OOXML minimo) a partire da titolo e pagine/testo.
 */
async function createDocxFromPages(
  titolo: string,
  pagine: string[],
  onProgress?: (message: string) => void
): Promise<Blob> {
  const righe: Array<{ testo: string; grassetto: boolean }> = [];

  if (titolo && titolo.trim()) {
    righe.push({ testo: titolo.trim(), grassetto: true });
  }

  for (const pagina of pagine) {
    for (const riga of String(pagina).split(/\r?\n/)) {
      const pulita = riga.replace(/\s+$/, '');
      if (pulita.trim()) righe.push({ testo: pulita, grassetto: false });
    }
  }

  if (righe.length === 0) {
    throw new Error('Non c\'è testo da convertire in Word.');
  }

  const corpo = righe
    .map((riga) => {
      const proprieta = riga.grassetto ? '<w:rPr><w:b/><w:sz w:val="32"/></w:rPr>' : '';
      return `<w:p><w:r>${proprieta}<w:t xml:space="preserve">${escapeXml(riga.testo)}</w:t></w:r></w:p>`;
    })
    .join('');

  const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="${WORD_NS}"><w:body>${corpo}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134" w:header="708" w:footer="708" w:gutter="0"/></w:sectPr></w:body></w:document>`;

  const contentTypes = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`;

  const rels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`;

  onProgress?.('Composizione del documento Word...');
  const JSZip = await caricaJSZip();
  const archivio = new JSZip();
  archivio.file('[Content_Types].xml', contentTypes);
  archivio.folder('_rels').file('.rels', rels);
  archivio.folder('word').file('document.xml', documentXml);

  return archivio.generateAsync({
    type: 'blob',
    mimeType: MIME_DOCX,
    compression: 'DEFLATE',
  });
}

export const docxService = {
  MIME_DOCX,

  /** Riconosce un documento Word modificabile */
  isDocx(file: File): boolean {
    return estensione(file) === 'docx';
  },

  extractParagraphs: estraiParagrafi,

  /** Testo completo del documento, paragrafi separati da riga vuota */
  async extractText(file: File, onProgress?: (message: string) => void): Promise<string> {
    const paragrafi = await estraiParagrafi(file, onProgress);
    return paragrafi.join('\n\n');
  },

  createDocxFromPages,
};
