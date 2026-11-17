/**
 * Service to store and retrieve authentic original PDF files in IndexedDB.
 * Prevents localStorage QuotaExceededError and preserves 100% of the authentic PDF file.
 */

const DB_NAME = 'vora_pdf_database';
const STORE_NAME = 'pdf_files';
const DB_VERSION = 1;

let dbPromise: Promise<IDBDatabase> | null = null;

function getDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      return reject(new Error('IndexedDB non supportato in questo ambiente'));
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = (e) => {
      const db = (e.target as IDBOpenDBRequest).result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

const urlCache = new Map<string, string>();

export const pdfStorage = {
  /**
   * Stores the original PDF Blob in IndexedDB by bookId
   */
  async savePdfBlob(bookId: string, blob: Blob): Promise<void> {
    try {
      const db = await getDb();
      return new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        const store = tx.objectStore(STORE_NAME);
        const req = store.put(blob, bookId);
        req.onsuccess = () => {
          // Cache URL immediately
          const url = URL.createObjectURL(blob);
          urlCache.set(bookId, url);
          resolve();
        };
        req.onerror = () => reject(req.error);
      });
    } catch (err) {
      console.warn('Errore salvataggio PDF in IndexedDB:', err);
    }
  },

  /**
   * Retrieves the original PDF Blob from IndexedDB
   */
  async getPdfBlob(bookId: string): Promise<Blob | null> {
    try {
      const db = await getDb();
      return new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const store = tx.objectStore(STORE_NAME);
        const req = store.get(bookId);
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => reject(req.error);
      });
    } catch (err) {
      console.warn('Errore recupero PDF da IndexedDB:', err);
      return null;
    }
  },

  /**
   * Gets a valid Blob URL for the PDF, using memory cache or reading from IndexedDB
   */
  async getPdfUrl(bookId: string, fallbackUrl?: string): Promise<string | null> {
    if (urlCache.has(bookId)) {
      return urlCache.get(bookId)!;
    }
    const blob = await this.getPdfBlob(bookId);
    if (blob) {
      const url = URL.createObjectURL(blob);
      urlCache.set(bookId, url);
      return url;
    }
    return fallbackUrl || null;
  },

  /**
   * Removes PDF Blob and releases any active blob URLs
   */
  async deletePdfBlob(bookId: string): Promise<void> {
    try {
      if (urlCache.has(bookId)) {
        try {
          URL.revokeObjectURL(urlCache.get(bookId)!);
        } catch {}
        urlCache.delete(bookId);
      }
      const db = await getDb();
      return new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        const store = tx.objectStore(STORE_NAME);
        const req = store.delete(bookId);
        req.onsuccess = () => resolve();
        req.onerror = () => reject(req.error);
      });
    } catch (err) {
      console.warn('Errore cancellazione PDF da IndexedDB:', err);
    }
  },

  /**
   * Fast, non-destructive page count estimation for PDF files without extracting or converting text
   */
  async getPdfPageCount(file: File | Blob): Promise<number> {
    try {
      const buffer = await file.arrayBuffer();
      const bytes = new Uint8Array(buffer);
      // Fast check in initial dictionary section
      const slice = bytes.slice(0, Math.min(bytes.length, 500000));
      const headText = new TextDecoder('latin1').decode(slice);

      const countMatch =
        headText.match(/\/Type\s*\/Pages[^>]*?\/Count\s+(\d+)/s) || headText.match(/\/Count\s+(\d+)/);
      if (countMatch && parseInt(countMatch[1], 10) > 0) {
        return Math.min(1000, parseInt(countMatch[1], 10));
      }

      // Check full file for /Type /Page markers
      const fullText = new TextDecoder('latin1').decode(bytes);
      const pageMatches = fullText.match(/\/Type\s*\/Page\b/g);
      if (pageMatches && pageMatches.length > 0) {
        return Math.min(1000, pageMatches.length);
      }
    } catch (e) {
      console.warn('Impossibile calcolare il numero esatto di pagine PDF:', e);
    }
    return 1;
  },
};
