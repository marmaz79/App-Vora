/**
 * OpenCV.js Service for Vora CamScanner Pipeline
 *
 * Implements client-side computer vision:
 * 1. Lazy loading of OpenCV.js WebAssembly runtime with status indicator.
 * 2. Document edge & 4-corner detection (downscale ~800px, grayscale, Gaussian blur, Canny, dilate, findContours, approxPolyDP, >=20% area check).
 * 3. Perspective correction warp (getPerspectiveTransform + warpPerspective).
 * 4. CamScanner cleanup filters:
 *    - 'magic_color' (default): background division shadow removal, contrast/brightness boost, noise reduction.
 *    - 'bw': adaptive thresholding for crisp black text on pure white.
 *    - 'grayscale': normalized clean grayscale.
 *    - 'original': full color preserve.
 * 5. Automatic orientation detection.
 * 6. Strict cv.Mat memory disposal (.delete()) after every operation.
 */

export interface Point {
  x: number; // 0 to 1 normalized
  y: number; // 0 to 1 normalized
}

export interface QuadCorners {
  tl: Point;
  tr: Point;
  br: Point;
  bl: Point;
}

export type OpenCvStatus = 'idle' | 'loading' | 'ready' | 'error';
export type CamScannerFilterType = 'magic_color' | 'bw' | 'grayscale' | 'original';

export interface ProcessedDocumentResult {
  originalFile: File;
  processedFile: File;
  processedUrl: string;
  corners: QuadCorners;
  rotation: number;
  filter: CamScannerFilterType;
  width: number;
  height: number;
}

declare global {
  interface Window {
    cv?: any;
    Module?: any;
  }
}

class OpenCvService {
  private status: OpenCvStatus = 'idle';
  private loadPromise: Promise<any> | null = null;
  private statusListeners: Set<(status: OpenCvStatus, error?: string) => void> = new Set();
  private lastError: string | null = null;

  public getStatus(): OpenCvStatus {
    return this.status;
  }

  public isReady(): boolean {
    return this.status === 'ready' && !!window.cv?.Mat;
  }

  public onStatusChange(listener: (status: OpenCvStatus, error?: string) => void): () => void {
    this.statusListeners.add(listener);
    listener(this.status, this.lastError || undefined);
    return () => {
      this.statusListeners.delete(listener);
    };
  }

  private notifyStatus(status: OpenCvStatus, error?: string) {
    this.status = status;
    if (error) this.lastError = error;
    this.statusListeners.forEach((fn) => {
      try {
        fn(status, error);
      } catch (e) {
        console.warn('OpenCV listener error:', e);
      }
    });
  }

  /**
   * Carica OpenCV.js in modo asincrono e pigro (lazy) da CDN
   */
  public async loadOpenCv(): Promise<any> {
    if (typeof window === 'undefined') return null;

    if (this.status === 'ready' && window.cv?.Mat) {
      return window.cv;
    }

    if (this.loadPromise) {
      return this.loadPromise;
    }

    this.notifyStatus('loading');

    this.loadPromise = new Promise<any>((resolve, reject) => {
      // 1. Controlla se cv è già presente e inizializzato
      if (window.cv && window.cv.Mat) {
        this.notifyStatus('ready');
        resolve(window.cv);
        return;
      }

      // CDN primaria ad alte prestazioni (jsDelivr) con fallback rapido
      const primaryUrl = 'https://cdn.jsdelivr.net/npm/@techstark/opencv-js@4.9.0-release.1/dist/opencv.js';
      const fallbackUrl = 'https://docs.opencv.org/4.10.0/opencv.js';

      const setupScript = (srcUrl: string, isFallback: boolean = false) => {
        // Rimuovi eventuali script precedenti non riusciti
        const existingScript = document.getElementById('opencv-script-tag');
        if (existingScript) {
          existingScript.remove();
        }

        const script = document.createElement('script');
        script.id = 'opencv-script-tag';
        script.async = true;
        script.defer = true;
        script.src = srcUrl;

        let isResolved = false;
        let attachedThenable = false;

        const checkCvReady = () => {
          if (isResolved || !window.cv) return;

          if (window.cv.Mat) {
            isResolved = true;
            clearInterval(pollInterval);
            clearTimeout(timeoutTimer);
            this.notifyStatus('ready');
            resolve(window.cv);
            return;
          }

          if (typeof window.cv.then === 'function' && !attachedThenable) {
            attachedThenable = true;
            try {
              window.cv.then(
                (resolvedCv: any) => {
                  if (resolvedCv && resolvedCv.Mat) {
                    window.cv = resolvedCv;
                  }
                  if (!isResolved && window.cv && window.cv.Mat) {
                    isResolved = true;
                    clearInterval(pollInterval);
                    clearTimeout(timeoutTimer);
                    this.notifyStatus('ready');
                    resolve(window.cv);
                  }
                },
                () => {}
              );
            } catch {
              // Ignora eventuali errori su thenable Emscripten
            }
          }
        };

        // Module config per Emscripten
        window.Module = {
          wasmBinaryFile: '',
          onRuntimeInitialized: () => {
            checkCvReady();
          },
        };

        const pollInterval = setInterval(() => {
          checkCvReady();
        }, 60);

        // Timeout di sicurezza rapido: se la CDN principale impiega troppo, prova il fallback
        const timeoutTimer = setTimeout(() => {
          if (isResolved) return;
          clearInterval(pollInterval);
          if (!isFallback) {
            console.warn('OpenCV primary CDN timeout, trying fallback...');
            setupScript(fallbackUrl, true);
          } else {
            console.warn('OpenCV.js load timeout reached. Fallback local vision will be used.');
            this.notifyStatus('error', 'Timeout caricamento OpenCV.js');
            resolve(null);
          }
        }, isFallback ? 4000 : 3500);

        script.onload = () => {
          checkCvReady();
        };

        script.onerror = () => {
          clearInterval(pollInterval);
          clearTimeout(timeoutTimer);
          if (!isFallback) {
            console.warn('OpenCV script error on primary CDN, trying fallback...');
            setupScript(fallbackUrl, true);
          } else {
            this.notifyStatus('error', 'Impossibile caricare OpenCV.js da CDN');
            resolve(null);
          }
        };

        document.head.appendChild(script);
      };

      setupScript(primaryUrl, false);
    }).catch((err) => {
      this.loadPromise = null;
      return null;
    });

    return this.loadPromise;
  }

  /**
   * Quadrilatero a tutta immagine: nessun ritaglio.
   * È il risultato sicuro quando il rilevamento non è affidabile: meglio
   * non ritagliare che tagliare il documento (e quindi il testo ai margini).
   */
  public fullFrameCorners(): QuadCorners {
    return {
      tl: { x: 0, y: 0 },
      tr: { x: 1, y: 0 },
      br: { x: 1, y: 1 },
      bl: { x: 0, y: 1 },
    };
  }

  /**
   * Valida un quadrilatero normalizzato: restituisce i vertici ripuliti oppure
   * null quando la forma è inaffidabile (lati collassati, area troppo piccola
   * o più grande dell'immagine). Serve a impedire ritagli che tagliano il foglio.
   */
  public sanitizeQuad(corners?: QuadCorners | null): QuadCorners | null {
    if (!corners) return null;

    const clamp = (v: number) => (Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 0);
    const tl = { x: clamp(corners.tl?.x), y: clamp(corners.tl?.y) };
    const tr = { x: clamp(corners.tr?.x), y: clamp(corners.tr?.y) };
    const br = { x: clamp(corners.br?.x), y: clamp(corners.br?.y) };
    const bl = { x: clamp(corners.bl?.x), y: clamp(corners.bl?.y) };

    const dist = (a: Point, b: Point) => Math.hypot(b.x - a.x, b.y - a.y);
    const sides = [dist(tl, tr), dist(tr, br), dist(br, bl), dist(bl, tl)];
    if (sides.some((s) => s < 0.15)) return null;

    const pts = [tl, tr, br, bl];
    let area = 0;
    for (let i = 0; i < 4; i++) {
      const p = pts[i];
      const q = pts[(i + 1) % 4];
      area += p.x * q.y - q.x * p.y;
    }
    area = Math.abs(area / 2);
    if (area < 0.12 || area > 1.001) return null;

    return { tl, tr, br, bl };
  }

  /**
   * Rilevatore di ripiego (solo JS) usato quando OpenCV.js non è ancora pronto.
   * Isola la regione "carta" più estesa con una soglia LOCALE (compensa ombre e
   * luce non uniforme), quindi ne restituisce il riquadro con un piccolo margine
   * verso l'esterno. Se il foglio non viene riconosciuto con sicurezza restituisce
   * l'intera immagine, così un rilevamento incerto non taglia mai il documento.
   */
  public detectDocumentCornersFallback(
    canvas: HTMLCanvasElement,
    targetW?: number,
    targetH?: number
  ): QuadCorners {
    const frame = this.fullFrameCorners();
    const w = targetW || canvas.width;
    const h = targetH || canvas.height;

    if (!w || !h) return frame;

    try {
      // Griglia molto piccola: il rilevamento deve restare istantaneo
      const sampleW = 160;
      const sampleH = Math.max(40, Math.round((h / w) * sampleW));
      const off = document.createElement('canvas');
      off.width = sampleW;
      off.height = sampleH;
      const octx = off.getContext('2d', { willReadFrequently: true });
      if (!octx) return frame;

      octx.drawImage(canvas, 0, 0, sampleW, sampleH);
      const data = octx.getImageData(0, 0, sampleW, sampleH).data;
      const total = sampleW * sampleH;
      const stride = sampleW + 1;

      // Luminanza + immagine integrale per la luminosità media locale (ombra)
      const lum = new Float32Array(total);
      const integral = new Float64Array(stride * (sampleH + 1));
      for (let y = 0; y < sampleH; y++) {
        let rowSum = 0;
        for (let x = 0; x < sampleW; x++) {
          const i = (y * sampleW + x) * 4;
          const l = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
          lum[y * sampleW + x] = l;
          rowSum += l;
          integral[(y + 1) * stride + (x + 1)] = integral[y * stride + (x + 1)] + rowSum;
        }
      }

      const boxMean = (x0: number, y0: number, x1: number, y1: number): number => {
        const a = Math.max(0, x0);
        const b = Math.max(0, y0);
        const c = Math.min(sampleW, x1);
        const d = Math.min(sampleH, y1);
        if (c <= a || d <= b) return 0;
        const sum =
          integral[d * stride + c] -
          integral[b * stride + c] -
          integral[d * stride + a] +
          integral[b * stride + a];
        return sum / ((c - a) * (d - b));
      };

      const radius = Math.max(5, Math.round(Math.min(sampleW, sampleH) / 9));
      const mask = new Uint8Array(total);
      let paperPixels = 0;

      for (let y = 0; y < sampleH; y++) {
        for (let x = 0; x < sampleW; x++) {
          const idx = y * sampleW + x;
          const localBg = boxMean(x - radius, y - radius, x + radius + 1, y + radius + 1);
          // Soglia relativa al fondo locale: il foglio resta "carta" anche in ombra,
          // mentre un tavolo chiaro (vicino al bianco del foglio) non viene incluso.
          const isPaper = lum[idx] > 55 && lum[idx] >= Math.max(70, localBg * 0.82);
          if (isPaper) {
            mask[idx] = 1;
            paperPixels++;
          }
        }
      }

      if (paperPixels < total * 0.12) return frame;

      // Componente connessa più estesa della maschera (4-vicinato)
      const visited = new Uint8Array(total);
      const stack = new Int32Array(total);
      let bestSize = 0;
      let bestMinX = 0;
      let bestMaxX = 0;
      let bestMinY = 0;
      let bestMaxY = 0;

      for (let start = 0; start < total; start++) {
        if (!mask[start] || visited[start]) continue;
        let sp = 0;
        stack[sp++] = start;
        visited[start] = 1;
        let size = 0;
        let minX = sampleW;
        let maxX = -1;
        let minY = sampleH;
        let maxY = -1;

        while (sp > 0) {
          const idx = stack[--sp];
          const x = idx % sampleW;
          const y = (idx - x) / sampleW;
          size++;
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;

          if (x > 0 && mask[idx - 1] && !visited[idx - 1]) {
            visited[idx - 1] = 1;
            stack[sp++] = idx - 1;
          }
          if (x < sampleW - 1 && mask[idx + 1] && !visited[idx + 1]) {
            visited[idx + 1] = 1;
            stack[sp++] = idx + 1;
          }
          if (y > 0 && mask[idx - sampleW] && !visited[idx - sampleW]) {
            visited[idx - sampleW] = 1;
            stack[sp++] = idx - sampleW;
          }
          if (y < sampleH - 1 && mask[idx + sampleW] && !visited[idx + sampleW]) {
            visited[idx + sampleW] = 1;
            stack[sp++] = idx + sampleW;
          }
        }

        if (size > bestSize) {
          bestSize = size;
          bestMinX = minX;
          bestMaxX = maxX;
          bestMinY = minY;
          bestMaxY = maxY;
        }
      }

      if (bestSize < total * 0.12) return frame;

      // Margine verso l'esterno: non si perde il bordo del foglio
      const pad = 0.012;
      const clamp = (v: number) => Math.max(0, Math.min(1, Number(v.toFixed(4))));
      const x0 = clamp(bestMinX / sampleW - pad);
      const y0 = clamp(bestMinY / sampleH - pad);
      const x1 = clamp((bestMaxX + 1) / sampleW + pad);
      const y1 = clamp((bestMaxY + 1) / sampleH + pad);

      if (x1 - x0 < 0.25 || y1 - y0 < 0.25) return frame;
      if (x1 - x0 > 0.985 && y1 - y0 > 0.985) return frame;

      const quad: QuadCorners = {
        tl: { x: x0, y: y0 },
        tr: { x: x1, y: y0 },
        br: { x: x1, y: y1 },
        bl: { x: x0, y: y1 },
      };

      return this.sanitizeQuad(quad) ? quad : frame;
    } catch (e) {
      console.warn('Fallback detector error:', e);
      return frame;
    }
  }

  /**
   * Ordina 4 punti geometrici in [Top-Left, Top-Right, Bottom-Right, Bottom-Left]
   */
  public orderCorners(pts: Point[]): QuadCorners {
    if (pts.length !== 4) {
      return {
        tl: { x: 0, y: 0 },
        tr: { x: 1, y: 0 },
        br: { x: 1, y: 1 },
        bl: { x: 0, y: 1 },
      };
    }

    // TL ha somma minima (x + y), BR ha somma massima (x + y)
    let minSum = Infinity;
    let maxSum = -Infinity;
    let tl = pts[0];
    let br = pts[0];

    // TR ha differenza minima (y - x), BL ha differenza massima (y - x)
    let minDiff = Infinity;
    let maxDiff = -Infinity;
    let tr = pts[0];
    let bl = pts[0];

    pts.forEach((pt) => {
      const sum = pt.x + pt.y;
      const diff = pt.y - pt.x;

      if (sum < minSum) {
        minSum = sum;
        tl = pt;
      }
      if (sum > maxSum) {
        maxSum = sum;
        br = pt;
      }
      if (diff < minDiff) {
        minDiff = diff;
        tr = pt;
      }
      if (diff > maxDiff) {
        maxDiff = diff;
        bl = pt;
      }
    });

    const clamp = (v: number) => Math.max(0, Math.min(1, Number(v.toFixed(4))));

    return {
      tl: { x: clamp(tl.x), y: clamp(tl.y) },
      tr: { x: clamp(tr.x), y: clamp(tr.y) },
      br: { x: clamp(br.x), y: clamp(br.y) },
      bl: { x: clamp(bl.x), y: clamp(bl.y) },
    };
  }

  /**
   * Step 1: Rilevamento documento con OpenCV.js
   * - ridimensiona una copia (lato lungo ~800px)
   * - scala di grigi
   * - blur gaussiano (5, 5)
   * - Canny edge detection
   * - dilatazione
   * - findContours
   * - approxPolyDP per trovare contorno quadrilatero a 4 vertici
   * - Se area < 20% immagine, usa fallback intera immagine
   * - Libera la memoria cv.Mat (delete)
   */
  public async detectDocumentCorners(
    source: HTMLCanvasElement | HTMLImageElement
  ): Promise<QuadCorners> {
    const fullFallback: QuadCorners = this.fullFrameCorners();

    const srcW = 'naturalWidth' in source ? source.naturalWidth : source.width;
    const srcH = 'naturalHeight' in source ? source.naturalHeight : source.height;

    if (!srcW || !srcH) return fullFallback;

    // 1. Ridimensiona a lato lungo ~800px per elaborazione ultra-rapida e accurata
    const maxDim = 800;
    const scale = Math.min(1, maxDim / Math.max(srcW, srcH));
    const targetW = Math.round(srcW * scale);
    const targetH = Math.round(srcH * scale);

    const smallCanvas = document.createElement('canvas');
    smallCanvas.width = targetW;
    smallCanvas.height = targetH;
    const ctx = smallCanvas.getContext('2d');
    if (!ctx) return fullFallback;

    ctx.drawImage(source, 0, 0, targetW, targetH);

    // Il rilevamento con OpenCV (contorni reali) è molto più preciso del ripiego JS:
    // se il caricamento è in corso vale la pena attendere (il primo documento paga
    // l'attesa, i successivi sono immediati). Se OpenCV ha già fallito, si usa subito
    // il rilevatore di ripiego per non bloccare l'utente.
    if (!this.isReady()) {
      if (this.getStatus() === 'error') {
        return this.detectDocumentCornersFallback(smallCanvas, targetW, targetH);
      }
      try {
        await Promise.race([
          this.loadOpenCv(),
          new Promise((_, reject) => setTimeout(() => reject(new Error('CV wait timeout')), 6000)),
        ]);
      } catch {
        // OpenCV non disponibile in tempo: rilevamento di ripiego
        return this.detectDocumentCornersFallback(smallCanvas, targetW, targetH);
      }
    }

    const cv = window.cv;
    if (!cv || !cv.Mat) {
      return this.detectDocumentCornersFallback(smallCanvas, targetW, targetH);
    }

    // Variabili Mat da liberare in finally
    let src: any = null;
    let gray: any = null;
    let blurred: any = null;
    let edges: any = null;
    let kernel: any = null;
    let dilated: any = null;
    let contours: any = null;
    let hierarchy: any = null;

    try {
      src = cv.imread(smallCanvas);
      gray = new cv.Mat();
      cv.cvtColor(src, gray, cv.COLOR_RGBA2GRAY);

      // Blur gaussiano (5x5)
      blurred = new cv.Mat();
      const ksize = new cv.Size(5, 5);
      cv.GaussianBlur(gray, blurred, ksize, 0, 0, cv.BORDER_DEFAULT);

      // Canny edge detection
      edges = new cv.Mat();
      cv.Canny(blurred, edges, 60, 180);

      // Dilatazione per unire i bordi tratteggiati del foglio
      kernel = cv.Mat.ones(3, 3, cv.CV_8U);
      dilated = new cv.Mat();
      cv.dilate(edges, dilated, kernel);

      // Trova contorni
      contours = new cv.MatVector();
      hierarchy = new cv.Mat();
      cv.findContours(dilated, contours, hierarchy, cv.RETR_LIST, cv.CHAIN_APPROX_SIMPLE);

      const totalImageArea = targetW * targetH;
      const minAreaThreshold = totalImageArea * 0.20; // 20% dell'immagine minimo

      let maxArea = 0;
      let detectedPoints: Point[] | null = null;

      for (let i = 0; i < contours.size(); ++i) {
        const cnt = contours.get(i);
        const area = cv.contourArea(cnt);

        if (area > maxArea && area >= minAreaThreshold) {
          const peri = cv.arcLength(cnt, true);
          const approx = new cv.Mat();
          cv.approxPolyDP(cnt, approx, 0.02 * peri, true);

          if (approx.rows === 4) {
            maxArea = area;
            const pts: Point[] = [];
            for (let j = 0; j < 4; j++) {
              pts.push({
                x: approx.data32S[j * 2] / targetW,
                y: approx.data32S[j * 2 + 1] / targetH,
              });
            }
            detectedPoints = pts;
          }
          approx.delete();
        }
        cnt.delete();
      }

      if (detectedPoints && detectedPoints.length === 4) {
        const ordered = this.orderCorners(detectedPoints);

        // Nessun restringimento verso il centro: il vecchio inset dell'1.2%
        // tagliava i bordi del foglio (e quindi il testo sui margini).
        // Si restituisce il contorno rilevato, validato contro forme degeneri.
        const safe = this.sanitizeQuad(ordered);
        if (safe) return safe;
      }

      // Se non si trova un quadrilatero valido >= 20% area, usa l'intera immagine
      return fullFallback;
    } catch (err) {
      console.warn('Errore OpenCV durante detectDocumentCorners:', err);
      return fullFallback;
    } finally {
      // Libera rigorosamente tutta la memoria cv.Mat
      try {
        if (src) src.delete();
        if (gray) gray.delete();
        if (blurred) blurred.delete();
        if (edges) edges.delete();
        if (kernel) kernel.delete();
        if (dilated) dilated.delete();
        if (contours) contours.delete();
        if (hierarchy) hierarchy.delete();
      } catch (cleanErr) {
        console.warn('Errore pulizia Mat OpenCV:', cleanErr);
      }
    }
  }

  /**
   * Step 2: Ritaglio con correzione di prospettiva
   * getPerspectiveTransform + warpPerspective sull'immagine a piena risoluzione
   */
  public warpPerspective(
    srcCanvas: HTMLCanvasElement,
    corners: QuadCorners,
    desiredMaxWidth: number = 2400
  ): HTMLCanvasElement {
    const w = srcCanvas.width;
    const h = srcCanvas.height;

    // Coordinate sorgente in pixel
    const pTL = { x: corners.tl.x * w, y: corners.tl.y * h };
    const pTR = { x: corners.tr.x * w, y: corners.tr.y * h };
    const pBR = { x: corners.br.x * w, y: corners.br.y * h };
    const pBL = { x: corners.bl.x * w, y: corners.bl.y * h };

    const topW = Math.hypot(pTR.x - pTL.x, pTR.y - pTL.y);
    const botW = Math.hypot(pBR.x - pBL.x, pBR.y - pBL.y);
    const leftH = Math.hypot(pBL.x - pTL.x, pBL.y - pTL.y);
    const rightH = Math.hypot(pBR.x - pTR.x, pBR.y - pTR.y);

    let dstW = Math.round(Math.max(topW, botW));
    let dstH = Math.round(Math.max(leftH, rightH));

    // Quadrilatero degenere (lati quasi nulli): nessun ritaglio, copia l'immagine
    if (!Number.isFinite(dstW) || !Number.isFinite(dstH) || dstW < 40 || dstH < 40) {
      const untouched = document.createElement('canvas');
      untouched.width = w;
      untouched.height = h;
      untouched.getContext('2d')?.drawImage(srcCanvas, 0, 0);
      return untouched;
    }

    if (dstW > desiredMaxWidth || dstH > desiredMaxWidth) {
      if (dstW > dstH) {
        dstH = Math.round((dstH * desiredMaxWidth) / dstW);
        dstW = desiredMaxWidth;
      } else {
        dstW = Math.round((dstW * desiredMaxWidth) / dstH);
        dstH = desiredMaxWidth;
      }
    }

    dstW = Math.max(100, dstW);
    dstH = Math.max(100, dstH);

    const cv = window.cv;
    if (this.isReady() && cv && cv.Mat) {
      let srcMat: any = null;
      let srcTri: any = null;
      let dstTri: any = null;
      let M: any = null;
      let dstMat: any = null;

      try {
        srcMat = cv.imread(srcCanvas);
        srcTri = cv.matFromArray(4, 1, cv.CV_32FC2, [
          pTL.x, pTL.y,
          pTR.x, pTR.y,
          pBR.x, pBR.y,
          pBL.x, pBL.y,
        ]);
        dstTri = cv.matFromArray(4, 1, cv.CV_32FC2, [
          0, 0,
          dstW, 0,
          dstW, dstH,
          0, dstH,
        ]);

        M = cv.getPerspectiveTransform(srcTri, dstTri);
        dstMat = new cv.Mat();
        const dsize = new cv.Size(dstW, dstH);
        cv.warpPerspective(
          srcMat,
          dstMat,
          M,
          dsize,
          cv.INTER_LINEAR,
          cv.BORDER_CONSTANT,
          new cv.Scalar(255, 255, 255, 255)
        );

        const outCanvas = document.createElement('canvas');
        cv.imshow(outCanvas, dstMat);
        return outCanvas;
      } catch (err) {
        console.warn('Errore OpenCV warpPerspective, fallback a bilinear affine:', err);
      } finally {
        try {
          if (srcMat) srcMat.delete();
          if (srcTri) srcTri.delete();
          if (dstTri) dstTri.delete();
          if (M) M.delete();
          if (dstMat) dstMat.delete();
        } catch {}
      }
    }

    // Fallback con canvas 2D bilinear mesh
    return this.fallbackWarp(srcCanvas, corners, dstW, dstH);
  }

  /**
   * Fallback affine mesh warp se OpenCV non è ancora pronto
   */
  private fallbackWarp(
    srcCanvas: HTMLCanvasElement,
    corners: QuadCorners,
    dstW: number,
    dstH: number
  ): HTMLCanvasElement {
    const dstCanvas = document.createElement('canvas');
    dstCanvas.width = dstW;
    dstCanvas.height = dstH;
    const ctx = dstCanvas.getContext('2d');
    if (!ctx) return dstCanvas;

    const srcW = srcCanvas.width;
    const srcH = srcCanvas.height;

    const p0 = { x: corners.tl.x * srcW, y: corners.tl.y * srcH };
    const p1 = { x: corners.tr.x * srcW, y: corners.tr.y * srcH };
    const p2 = { x: corners.br.x * srcW, y: corners.br.y * srcH };
    const p3 = { x: corners.bl.x * srcW, y: corners.bl.y * srcH };

    const sample = (u: number, v: number) => ({
      x: (1 - u) * (1 - v) * p0.x + u * (1 - v) * p1.x + u * v * p2.x + (1 - u) * v * p3.x,
      y: (1 - u) * (1 - v) * p0.y + u * (1 - v) * p1.y + u * v * p2.y + (1 - u) * v * p3.y,
    });

    const gridN = 10;
    const stepU = 1 / gridN;
    const stepV = 1 / gridN;

    for (let i = 0; i < gridN; i++) {
      const u0 = i * stepU;
      const u1 = (i + 1) * stepU;
      const dx0 = u0 * dstW;
      const dx1 = u1 * dstW;

      for (let j = 0; j < gridN; j++) {
        const v0 = j * stepV;
        const v1 = (j + 1) * stepV;
        const dy0 = v0 * dstH;
        const dy1 = v1 * dstH;

        const s00 = sample(u0, v0);
        const s10 = sample(u1, v0);
        const s11 = sample(u1, v1);
        const s01 = sample(u0, v1);

        this.drawTriangle(ctx, srcCanvas, dx0, dy0, dx1, dy0, dx0, dy1, s00.x, s00.y, s10.x, s10.y, s01.x, s01.y);
        this.drawTriangle(ctx, srcCanvas, dx1, dy0, dx1, dy1, dx0, dy1, s10.x, s10.y, s11.x, s11.y, s01.x, s01.y);
      }
    }

    return dstCanvas;
  }

  private drawTriangle(
    ctx: CanvasRenderingContext2D,
    img: HTMLCanvasElement,
    x0: number, y0: number,
    x1: number, y1: number,
    x2: number, y2: number,
    u0: number, v0: number,
    u1: number, v1: number,
    u2: number, v2: number
  ) {
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.closePath();
    ctx.clip();

    const delta = u0 * (v1 - v2) + u1 * (v2 - v0) + u2 * (v0 - v1);
    if (Math.abs(delta) < 1e-6) {
      ctx.restore();
      return;
    }

    const a = (x0 * (v1 - v2) + x1 * (v2 - v0) + x2 * (v0 - v1)) / delta;
    const b = (y0 * (v1 - v2) + y1 * (v2 - v0) + y2 * (v0 - v1)) / delta;
    const c = (x0 * (u2 - u1) + x1 * (u0 - u2) + x2 * (u1 - u0)) / delta;
    const d = (y0 * (u2 - u1) + y1 * (u0 - u2) + y2 * (u1 - u0)) / delta;
    const e = (x0 * (u1 * v2 - u2 * v1) + x1 * (u2 * v0 - u0 * v2) + x2 * (u0 * v1 - u1 * v0)) / delta;
    const f = (y0 * (u1 * v2 - u2 * v1) + y1 * (u2 * v0 - u0 * v2) + y2 * (u0 * v1 - u1 * v0)) / delta;

    ctx.transform(a, b, c, d, e, f);
    ctx.drawImage(img, 0, 0);
    ctx.restore();
  }

  /**
   * Step 3: Pulizia stile CamScanner ("Magic Color" come default)
   * - Magic Color: rimozione ombre dividendo l'immagine per lo sfondo stimato (blur morfologico grande),
   *   aumento contrasto e luminosità, riduzione rumore.
   * - Scala di grigi: documento bianco con testo grigio scuro nitido.
   * - Bianco e nero: soglia adattiva per testo ultra-definito.
   * - Originale: fedele all'acquisizione con leggero tocco di contrasto.
   */
  public applyFilter(
    srcCanvas: HTMLCanvasElement,
    filter: CamScannerFilterType,
    brightness: number = 10,
    contrast: number = 20
  ): HTMLCanvasElement {
    if (filter === 'original') {
      const out = document.createElement('canvas');
      out.width = srcCanvas.width;
      out.height = srcCanvas.height;
      const ctx = out.getContext('2d');
      if (ctx) {
        ctx.drawImage(srcCanvas, 0, 0);
        if (brightness !== 0 || contrast !== 0) {
          const imgData = ctx.getImageData(0, 0, out.width, out.height);
          const d = imgData.data;
          const factor = (259 * (contrast + 255)) / (255 * (259 - contrast));
          for (let i = 0; i < d.length; i += 4) {
            d[i] = Math.max(0, Math.min(255, factor * (d[i] - 128) + 128 + brightness));
            d[i + 1] = Math.max(0, Math.min(255, factor * (d[i + 1] - 128) + 128 + brightness));
            d[i + 2] = Math.max(0, Math.min(255, factor * (d[i + 2] - 128) + 128 + brightness));
          }
          ctx.putImageData(imgData, 0, 0);
        }
      }
      return out;
    }

    const cv = window.cv;
    if (this.isReady() && cv && cv.Mat) {
      let src: any = null;
      let rgb: any = null;
      let gray: any = null;
      let morphKernel: any = null;
      let dilated: any = null;
      let bg: any = null;
      let divided: any = null;
      let enhanced: any = null;
      let finalMat: any = null;

      try {
        src = cv.imread(srcCanvas);

        if (filter === 'bw') {
          // B/N: Soglia adattiva leggera
          gray = new cv.Mat();
          cv.cvtColor(src, gray, cv.COLOR_RGBA2GRAY);
          finalMat = new cv.Mat();
          const blockSize = Math.max(15, Math.min(41, Math.round(Math.max(srcCanvas.width, srcCanvas.height) / 45) | 1));
          cv.adaptiveThreshold(
            gray,
            finalMat,
            255,
            cv.ADAPTIVE_THRESH_GAUSSIAN_C,
            cv.THRESH_BINARY,
            blockSize,
            9
          );
        } else if (filter === 'grayscale') {
          // Scala di grigi: divisione sfondo per carta bianca uniforme
          gray = new cv.Mat();
          cv.cvtColor(src, gray, cv.COLOR_RGBA2GRAY);

          const kSize = Math.max(21, Math.min(51, Math.round(Math.max(srcCanvas.width, srcCanvas.height) / 32) | 1));
          morphKernel = cv.getStructuringElement(cv.MORPH_RECT, new cv.Size(kSize, kSize));
          dilated = new cv.Mat();
          cv.morphologyEx(gray, dilated, cv.MORPH_DILATE, morphKernel);

          bg = new cv.Mat();
          cv.GaussianBlur(dilated, bg, new cv.Size(kSize, kSize), 0, 0, cv.BORDER_DEFAULT);

          divided = new cv.Mat();
          cv.divide(gray, bg, divided, 255.0);

          finalMat = new cv.Mat();
          divided.convertTo(finalMat, -1, 1.18, 8);
        } else {
          // MAGIC COLOR (Default CamScanner):
          // Rimozione ombre dividendo l'immagine RGB per lo sfondo stimato (blur morfologico grande)
          rgb = new cv.Mat();
          cv.cvtColor(src, rgb, cv.COLOR_RGBA2RGB);

          const kSize = Math.max(21, Math.min(55, Math.round(Math.max(srcCanvas.width, srcCanvas.height) / 30) | 1));
          morphKernel = cv.getStructuringElement(cv.MORPH_RECT, new cv.Size(kSize, kSize));
          dilated = new cv.Mat();
          cv.morphologyEx(rgb, dilated, cv.MORPH_DILATE, morphKernel);

          bg = new cv.Mat();
          cv.GaussianBlur(dilated, bg, new cv.Size(kSize, kSize), 0, 0, cv.BORDER_DEFAULT);

          divided = new cv.Mat();
          cv.divide(rgb, bg, divided, 255.0);

          enhanced = new cv.Mat();
          // Contrasto e luminosità ottimali
          divided.convertTo(enhanced, -1, 1.22, 12);

          // Riduzione rumore con Gaussian blur leggero o bilateral
          finalMat = new cv.Mat();
          cv.GaussianBlur(enhanced, finalMat, new cv.Size(3, 3), 0, 0, cv.BORDER_DEFAULT);
        }

        const outCanvas = document.createElement('canvas');
        cv.imshow(outCanvas, finalMat);
        return outCanvas;
      } catch (err) {
        console.warn('Errore OpenCV applyFilter, fallback a canvas:', err);
      } finally {
        try {
          if (src) src.delete();
          if (rgb) rgb.delete();
          if (gray) gray.delete();
          if (morphKernel) morphKernel.delete();
          if (dilated) dilated.delete();
          if (bg) bg.delete();
          if (divided) divided.delete();
          if (enhanced) enhanced.delete();
          if (finalMat) finalMat.delete();
        } catch {}
      }
    }

    // Fallback locale canvas se OpenCV non è attivo
    return this.fallbackFilter(srcCanvas, filter, brightness, contrast);
  }

  /**
   * Fallback veloce su ImageData se OpenCV è in fase di caricamento
   */
  private fallbackFilter(
    srcCanvas: HTMLCanvasElement,
    filter: CamScannerFilterType,
    bVal: number,
    cVal: number
  ): HTMLCanvasElement {
    const out = document.createElement('canvas');
    out.width = srcCanvas.width;
    out.height = srcCanvas.height;
    const ctx = out.getContext('2d', { willReadFrequently: true });
    if (!ctx) return out;

    ctx.drawImage(srcCanvas, 0, 0);
    const imgData = ctx.getImageData(0, 0, out.width, out.height);
    const data = imgData.data;
    const w = out.width;
    const h = out.height;

    const gridCols = 16;
    const gridRows = 16;
    const cellW = w / gridCols;
    const cellH = h / gridRows;
    const bgGrid: number[][] = Array.from({ length: gridRows }, () => new Array(gridCols).fill(160));

    for (let gy = 0; gy < gridRows; gy++) {
      const startY = Math.floor(gy * cellH);
      const endY = Math.floor((gy + 1) * cellH);
      for (let gx = 0; gx < gridCols; gx++) {
        const startX = Math.floor(gx * cellW);
        const endX = Math.floor((gx + 1) * cellW);
        let maxLum = 0;
        let lumSum = 0;
        let count = 0;
        for (let y = startY; y < endY; y += 4) {
          for (let x = startX; x < endX; x += 4) {
            const idx = (y * w + x) * 4;
            const lum = 0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2];
            lumSum += lum;
            if (lum > maxLum) maxLum = lum;
            count++;
          }
        }
        const meanLum = count > 0 ? lumSum / count : 128;
        bgGrid[gy][gx] = Math.max(90, Math.min(250, 0.75 * maxLum + 0.25 * meanLum));
      }
    }

    const contrastFactor = (259 * (cVal + 255)) / (255 * (259 - cVal));

    for (let y = 0; y < h; y++) {
      const gy = Math.min(gridRows - 1, Math.floor(y / cellH));
      const rowOffset = y * w;
      for (let x = 0; x < w; x++) {
        const gx = Math.min(gridCols - 1, Math.floor(x / cellW));
        const localBg = Math.max(70, bgGrid[gy][gx]);
        const idx = (rowOffset + x) * 4;

        let r = data[idx];
        let g = data[idx + 1];
        let b = data[idx + 2];
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        const ratio = lum / localBg;

        if (filter === 'magic_color') {
          if (ratio >= 0.88) {
            const whiten = Math.min(1, (ratio - 0.88) / 0.12);
            r = r + (255 - r) * whiten;
            g = g + (255 - g) * whiten;
            b = b + (255 - b) * whiten;
          } else {
            const ink = Math.pow(ratio / 0.88, 1.25);
            r = r * ink * 0.78;
            g = g * ink * 0.78;
            b = b * ink * 0.78;
          }
          r = contrastFactor * (r - 128) + 128 + bVal;
          g = contrastFactor * (g - 128) + 128 + bVal;
          b = contrastFactor * (b - 128) + 128 + bVal;
        } else if (filter === 'bw') {
          const val = ratio >= 0.8 ? 255 : 0;
          r = val;
          g = val;
          b = val;
        } else if (filter === 'grayscale') {
          let gVal = ratio >= 0.86 ? 255 : (lum / localBg) * 215;
          gVal = contrastFactor * (gVal - 128) + 128 + bVal;
          r = gVal;
          g = gVal;
          b = gVal;
        }

        data[idx] = Math.max(0, Math.min(255, r));
        data[idx + 1] = Math.max(0, Math.min(255, g));
        data[idx + 2] = Math.max(0, Math.min(255, b));
      }
    }

    ctx.putImageData(imgData, 0, 0);
    return out;
  }

  /**
   * Step 4: Raddrizzamento automatico dell'orientamento se rilevabile
   * Riconosce se un documento è orientato in orizzontale o verticale analizzando
   * il profilo di varianza orizzontale (le righe di testo creano picchi su righe orizzontali)
   */
  public async detectOrientation(source: HTMLCanvasElement | HTMLImageElement): Promise<number> {
    const w = 'naturalWidth' in source ? source.naturalWidth : source.width;
    const h = 'naturalHeight' in source ? source.naturalHeight : source.height;
    if (!w || !h) return 0;

    // Se le proporzioni sono fortemente verticali (h > w * 1.25), è già verticale
    if (h > w * 1.25) return 0;

    // Campiona una versione piccola
    const sampleW = 200;
    const sampleH = Math.round((h / w) * sampleW);
    const off = document.createElement('canvas');
    off.width = sampleW;
    off.height = sampleH;
    const ctx = off.getContext('2d');
    if (!ctx) return 0;

    ctx.drawImage(source, 0, 0, sampleW, sampleH);
    const data = ctx.getImageData(0, 0, sampleW, sampleH).data;

    // Calcolo varianza orizzontale vs verticale dei gradienti
    let rowVarianceSum = 0;
    let colVarianceSum = 0;

    const rowLums = new Float32Array(sampleH);
    const colLums = new Float32Array(sampleW);

    for (let y = 0; y < sampleH; y++) {
      let rSum = 0;
      for (let x = 0; x < sampleW; x++) {
        const i = (y * sampleW + x) * 4;
        const lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
        rSum += lum;
        colLums[x] += lum;
      }
      rowLums[y] = rSum / sampleW;
    }

    for (let x = 0; x < sampleW; x++) {
      colLums[x] = colLums[x] / sampleH;
    }

    // Varianza differenze adiacenti
    for (let y = 1; y < sampleH; y++) {
      const diff = rowLums[y] - rowLums[y - 1];
      rowVarianceSum += diff * diff;
    }
    for (let x = 1; x < sampleW; x++) {
      const diff = colLums[x] - colLums[x - 1];
      colVarianceSum += diff * diff;
    }

    // Se la larghezza è maggiore dell'altezza e la varianza verticale delle colonne è maggiore delle righe,
    // significa che le righe di testo corrono in verticale -> ruota di 90 gradi!
    if (w > h * 1.15 && colVarianceSum > rowVarianceSum * 1.3) {
      return 90;
    }

    return 0;
  }

  /**
   * Helper caricamento immagine asincrono con fallback robusto
   */
  public loadImage(file: File): Promise<HTMLImageElement> {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        URL.revokeObjectURL(url);
        resolve(img);
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        const reader = new FileReader();
        reader.onload = () => {
          const fallbackImg = new Image();
          fallbackImg.onload = () => resolve(fallbackImg);
          fallbackImg.onerror = () => reject(new Error('Impossibile caricare l\'immagine'));
          fallbackImg.src = reader.result as string;
        };
        reader.onerror = () => reject(new Error('Impossibile leggere il file immagine'));
        reader.readAsDataURL(file);
      };
      img.src = url;
    });
  }

  /**
   * Pipeline automatica completa CamScanner:
   * 1. Ridimensiona a maxLongSide (max 2000px) per restare veloce ed evitare crash RAM su mobile.
   * 2. Rilevamento orientamento e raddrizzamento.
   * 3. Rilevamento documento con OpenCV.js (Canny/contorni quadrilatero >=20% area con fallback su tutta l'immagine).
   * 4. Ritaglio prospettico (warpPerspective).
   * 5. Pulizia automatica CamScanner con filtro predefinito 'magic_color' (rimozione ombre, sfondo bianco, testo nitido).
   * 6. Generazione file pulito JPEG con metadati per eventuale ri-ritaglio.
   */
  public async processDocumentImage(
    file: File,
    options?: {
      maxLongSide?: number;
      filter?: CamScannerFilterType;
      rotationOverride?: number;
      cornersOverride?: QuadCorners;
      brightness?: number;
      contrast?: number;
    }
  ): Promise<ProcessedDocumentResult> {
    const maxLong = options?.maxLongSide || 2000;
    const filter = options?.filter || 'magic_color';
    const bVal = options?.brightness ?? 10;
    const cVal = options?.contrast ?? 25;

    const img = await this.loadImage(file);

    // Determina rotazione: se fornita usa quella, altrimenti rileva automaticamente
    let rot = options?.rotationOverride;
    if (typeof rot !== 'number') {
      try {
        rot = await this.detectOrientation(img);
      } catch {
        rot = 0;
      }
    }

    const isSideways = rot === 90 || rot === 270;
    const rawW = isSideways ? img.naturalHeight : img.naturalWidth;
    const rawH = isSideways ? img.naturalWidth : img.naturalHeight;

    // Ridimensiona se supera maxLongSide per rimanere veloce e fluido su mobile
    const scale = Math.min(1, maxLong / Math.max(rawW, rawH));
    const targetW = Math.max(100, Math.round(rawW * scale));
    const targetH = Math.max(100, Math.round(rawH * scale));

    const workingCanvas = document.createElement('canvas');
    workingCanvas.width = targetW;
    workingCanvas.height = targetH;
    const ctx = workingCanvas.getContext('2d');
    if (!ctx) {
      throw new Error('Impossibile creare canvas 2D');
    }

    ctx.save();
    ctx.translate(targetW / 2, targetH / 2);
    ctx.rotate((rot * Math.PI) / 180);
    const drawW = isSideways ? targetH : targetW;
    const drawH = isSideways ? targetW : targetH;
    ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);
    ctx.restore();

    // Rileva 4 angoli se non forniti manualmente
    let corners = options?.cornersOverride;
    if (!corners) {
      try {
        corners = await this.detectDocumentCorners(workingCanvas);
      } catch (e) {
        console.warn('Fallback contorni documento:', e);
        corners = this.fullFrameCorners();
      }
    }

    // Un quadrilatero inaffidabile (es. degenere) non deve mai produrre un
    // ritaglio che taglia il documento: in quel caso si mantiene tutta l'immagine.
    corners = this.sanitizeQuad(corners) || this.fullFrameCorners();

    // Step 2: Correzione di prospettiva
    const warped = this.warpPerspective(workingCanvas, corners, maxLong);

    // Step 3: Filtro pulizia CamScanner
    const cleaned = this.applyFilter(warped, filter, bVal, cVal);

    // Converti in Blob / File JPEG
    const processedBlob = await new Promise<Blob>((resolve) => {
      cleaned.toBlob(
        (blob) => {
          if (blob) {
            resolve(blob);
          } else {
            const dataUrl = cleaned.toDataURL('image/jpeg', 0.92);
            const byteString = atob(dataUrl.split(',')[1]);
            const ab = new ArrayBuffer(byteString.length);
            const ia = new Uint8Array(ab);
            for (let i = 0; i < byteString.length; i++) {
              ia[i] = byteString.charCodeAt(i);
            }
            resolve(new Blob([ab], { type: 'image/jpeg' }));
          }
        },
        'image/jpeg',
        0.92
      );
    });

    const processedFile = new File(
      [processedBlob],
      `camscanner-${Date.now()}-${file.name.replace(/\.[^/.]+$/, '')}.jpg`,
      { type: 'image/jpeg' }
    );
    const processedUrl = URL.createObjectURL(processedBlob);

    return {
      originalFile: file,
      processedFile,
      processedUrl,
      corners,
      rotation: rot,
      filter,
      width: cleaned.width,
      height: cleaned.height,
    };
  }

  /**
   * Elaborazione multipla automatica batch:
   * Processa sequenzialmente le immagini con resoconto di progresso,
   * cedendo il controllo all'event loop tra un'immagine e l'altra per non bloccare mai la UI.
   */
  public async processDocumentImagesBatch(
    files: File[],
    options?: {
      maxLongSide?: number;
      filter?: CamScannerFilterType;
      onProgress?: (current: number, total: number, message: string) => void;
    }
  ): Promise<ProcessedDocumentResult[]> {
    if (!files || files.length === 0) return [];

    // Pre-carica OpenCV.js in background se non ancora pronto
    this.loadOpenCv().catch(() => {});

    const total = files.length;
    const results: ProcessedDocumentResult[] = [];

    for (let i = 0; i < total; i++) {
      if (options?.onProgress) {
        options.onProgress(
          i + 1,
          total,
          `Elaborazione automatica CamScanner: pagina ${i + 1} di ${total}...`
        );
      }

      // Cede il controllo al thread UI del browser per mantenere l'interfaccia reattiva ed evitare blocchi
      await new Promise((resolve) => setTimeout(resolve, 25));

      try {
        const res = await this.processDocumentImage(files[i], {
          maxLongSide: options?.maxLongSide || 2000,
          filter: options?.filter || 'magic_color',
        });
        results.push(res);
      } catch (err) {
        console.warn(`Errore elaborazione automatica pagina ${i + 1}:`, err);
        // Fallback robusto mantenendo l'immagine originale
        const rawUrl = URL.createObjectURL(files[i]);
        results.push({
          originalFile: files[i],
          processedFile: files[i],
          processedUrl: rawUrl,
          corners: this.fullFrameCorners(),
          rotation: 0,
          filter: 'magic_color',
          width: 1200,
          height: 1600,
        });
      }
    }

    return results;
  }
}

export const opencvService = new OpenCvService();
