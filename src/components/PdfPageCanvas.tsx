import React, { useEffect, useRef, useState, useCallback } from 'react';
import { Moon, Sparkles, Image as ImageIcon } from 'lucide-react';

export type PdfFilterMode = 'smart-invert' | 'full-invert' | 'day';

interface PdfPageCanvasProps {
  pdfDocument: any;
  pageNumber: number; // 1-indexed
  zoomLevel: number;
  isNightMode: boolean;
  filterMode?: PdfFilterMode;
  onToggleFilterMode?: () => void;
  onPageRendered?: (pageNumber: number) => void;
  title?: string;
  totalPages?: number;
}

export const PdfPageCanvas: React.FC<PdfPageCanvasProps> = ({
  pdfDocument,
  pageNumber,
  zoomLevel,
  isNightMode,
  filterMode = 'smart-invert',
  onToggleFilterMode,
  onPageRendered,
  title,
  totalPages,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const pristineCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const snapshotsRef = useRef<{ x: number; y: number; data: ImageData }[]>([]);
  const [detectedImagesCount, setDetectedImagesCount] = useState<number>(0);
  const [loading, setLoading] = useState<boolean>(true);
  const [aspectRatio, setAspectRatio] = useState<number>(1.414);
  const [pageError, setPageError] = useState<string | null>(null);
  const renderTaskRef = useRef<any>(null);

  const activeMode: PdfFilterMode = !isNightMode ? 'day' : filterMode || 'smart-invert';

  /**
   * Applies the selected reading filter to the canvas:
   * - 'smart-invert': Inverts background and text, but restores original colors for all embedded photos
   * - 'full-invert': Universal Adobe-style inversion
   * - 'day': Pristine daytime original colors
   */
  const applyFilter = useCallback(
    (mode: PdfFilterMode) => {
      const canvas = canvasRef.current;
      const pristine = pristineCanvasRef.current;
      if (!canvas || !pristine) return;

      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);

      // 1. Draw pristine daytime original
      ctx.globalCompositeOperation = 'source-over';
      ctx.drawImage(pristine, 0, 0);

      if (mode === 'day') {
        ctx.restore();
        return;
      }

      if (mode === 'full-invert') {
        // Universal Adobe high-contrast inversion
        ctx.globalCompositeOperation = 'difference';
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.restore();
        return;
      }

      if (mode === 'smart-invert') {
        // Smart Invert: inverts text and white background, but keeps all embedded photos in full color
        ctx.globalCompositeOperation = 'difference';
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        // Re-paint pristine un-inverted photos and illustrations
        ctx.globalCompositeOperation = 'source-over';
        for (const snap of snapshotsRef.current) {
          ctx.putImageData(snap.data, snap.x, snap.y);
        }
        ctx.restore();
      }
    },
    []
  );

  // Instantaneous filter update without re-parsing PDF
  useEffect(() => {
    if (!loading && pristineCanvasRef.current) {
      applyFilter(activeMode);
    }
  }, [activeMode, loading, applyFilter]);

  useEffect(() => {
    let isCancelled = false;

    async function renderPage() {
      if (!pdfDocument || !canvasRef.current) return;

      try {
        setLoading(true);
        setPageError(null);

        // Cancel previous render task if active
        if (renderTaskRef.current) {
          try {
            renderTaskRef.current.cancel();
          } catch {}
          renderTaskRef.current = null;
        }

        const page = await pdfDocument.getPage(pageNumber);
        if (isCancelled || !canvasRef.current) return;

        const baseViewport = page.getViewport({ scale: 1.0 });
        const pageAspect = baseViewport.height / baseViewport.width;
        setAspectRatio(pageAspect);

        // Calculate responsive scale for the canvas
        const screenWidth = typeof window !== 'undefined' ? window.innerWidth : 800;
        const availableWidth = Math.min(Math.max(screenWidth - 36, 320), 840);
        const scaleFactor = (availableWidth / baseViewport.width) * (zoomLevel / 100);

        // Device pixel ratio for crisp rendering (capped at 2 for performance)
        const dpr = Math.min(typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1, 2);
        const viewport = page.getViewport({ scale: scaleFactor * dpr });

        const canvas = canvasRef.current;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) return;

        canvas.width = Math.floor(viewport.width);
        canvas.height = Math.floor(viewport.height);
        canvas.style.width = `${Math.floor(viewport.width / dpr)}px`;
        canvas.style.height = `${Math.floor(viewport.height / dpr)}px`;

        // Pre-fill solid white background for clean paper base
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        // Intercept drawImage calls during rendering to detect all embedded photos & figures
        const originalDrawImage = ctx.drawImage;
        const recordedBoxes: { x: number; y: number; w: number; h: number }[] = [];

        ctx.drawImage = function (...args: any[]) {
          try {
            const srcImg = args[0];
            let dx = 0,
              dy = 0,
              dw = 0,
              dh = 0;
            if (args.length === 3) {
              dx = args[1];
              dy = args[2];
              dw = srcImg?.width || 0;
              dh = srcImg?.height || 0;
            } else if (args.length === 5) {
              dx = args[1];
              dy = args[2];
              dw = args[3];
              dh = args[4];
            } else if (args.length >= 9) {
              dx = args[5];
              dy = args[6];
              dw = args[7];
              dh = args[8];
            }

            if (dw > 0 && dh > 0) {
              const m = ctx.getTransform();
              const p1 = [m.a * dx + m.c * dy + m.e, m.b * dx + m.d * dy + m.f];
              const p2 = [m.a * (dx + dw) + m.c * dy + m.e, m.b * (dx + dw) + m.d * dy + m.f];
              const p3 = [
                m.a * (dx + dw) + m.c * (dy + dh) + m.e,
                m.b * (dx + dw) + m.d * (dy + dh) + m.f,
              ];
              const p4 = [m.a * dx + m.c * (dy + dh) + m.e, m.b * dx + m.d * (dy + dh) + m.f];

              const minX = Math.max(0, Math.floor(Math.min(p1[0], p2[0], p3[0], p4[0])));
              const minY = Math.max(0, Math.floor(Math.min(p1[1], p2[1], p3[1], p4[1])));
              const maxX = Math.min(canvas.width, Math.ceil(Math.max(p1[0], p2[0], p3[0], p4[0])));
              const maxY = Math.min(canvas.height, Math.ceil(Math.max(p1[1], p2[1], p3[1], p4[1])));

              const boxW = maxX - minX;
              const boxH = maxY - minY;
              const totalArea = canvas.width * canvas.height;

              // Filter out tiny 1x1 pattern tiles and full-page scanned backgrounds (>92% area)
              if (boxW >= 8 && boxH >= 8 && boxW * boxH < totalArea * 0.92) {
                recordedBoxes.push({ x: minX, y: minY, w: boxW, h: boxH });
              }
            }
          } catch (e) {
            // Non-blocking
          }
          return originalDrawImage.apply(this, args as any);
        };

        const renderContext = {
          canvasContext: ctx,
          viewport: viewport,
        };

        const renderTask = page.render(renderContext);
        renderTaskRef.current = renderTask;

        await renderTask.promise;

        // Restore original drawImage method
        ctx.drawImage = originalDrawImage;

        if (isCancelled) return;

        // Extract pristine rendered snapshots of each embedded image
        const savedSnapshots: { x: number; y: number; data: ImageData }[] = [];
        for (const box of recordedBoxes) {
          try {
            const data = ctx.getImageData(box.x, box.y, box.w, box.h);
            savedSnapshots.push({ x: box.x, y: box.y, data });
          } catch {}
        }
        snapshotsRef.current = savedSnapshots;
        setDetectedImagesCount(savedSnapshots.length);

        // Cache the pristine daytime render on an offscreen canvas
        const pristineCanvas = document.createElement('canvas');
        pristineCanvas.width = canvas.width;
        pristineCanvas.height = canvas.height;
        const pCtx = pristineCanvas.getContext('2d');
        if (pCtx) {
          pCtx.drawImage(canvas, 0, 0);
          pristineCanvasRef.current = pristineCanvas;
        }

        // Apply active filter mode immediately
        applyFilter(activeMode);

        if (!isCancelled) {
          setLoading(false);
          renderTaskRef.current = null;
          onPageRendered?.(pageNumber);
        }
      } catch (err: any) {
        if (err?.name === 'RenderingCancelledException') {
          return;
        }
        console.warn(`Errore durante il rendering della pagina PDF ${pageNumber}:`, err);
        if (!isCancelled) {
          setLoading(false);
          setPageError(`Pagina ${pageNumber}`);
        }
      }
    }

    renderPage();

    return () => {
      isCancelled = true;
      if (renderTaskRef.current) {
        try {
          renderTaskRef.current.cancel();
        } catch {}
        renderTaskRef.current = null;
      }
    };
  }, [pdfDocument, pageNumber, zoomLevel, applyFilter]);

  const isDarkActive = isNightMode && activeMode !== 'day';

  return (
    <div
      id={`pdf-page-${pageNumber - 1}`}
      className={`w-full max-w-3xl flex flex-col items-center rounded-2xl shadow-xl transition-all duration-200 select-none overflow-hidden my-3 sm:my-4 ${
        isDarkActive
          ? 'bg-black text-white border border-zinc-800 shadow-black/80'
          : 'bg-white text-slate-800 border-2 border-zinc-200 shadow-card'
      }`}
    >
      {/* Intestazione pagina */}
      <div
        className={`w-full px-4 py-2 flex items-center justify-between text-[11px] font-bold border-b select-none ${
          isDarkActive
            ? 'bg-zinc-900 border-zinc-800 text-zinc-300'
            : 'bg-zinc-100 border-zinc-200 text-zinc-600'
        }`}
      >
        <span className="truncate max-w-[220px] sm:max-w-md">
          {title || 'Documento PDF'}
        </span>
        <span
          className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
            isDarkActive ? 'bg-zinc-800 text-white' : 'bg-white text-zinc-700 shadow-xs'
          }`}
        >
          Pagina {pageNumber} {totalPages ? `di ${totalPages}` : ''}
        </span>
      </div>

      {/* Controllo rapido Smart Invert per foto e testo */}
      {isNightMode && (
        <div className="w-full px-3 py-1.5 flex items-center justify-between text-[11px] select-none bg-black border-b border-zinc-850 text-zinc-300">
          <div className="flex items-center gap-1.5 font-bold">
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold transition-all ${
                activeMode === 'smart-invert'
                  ? 'bg-zinc-900 border border-[#FFD23F]/40 text-[#FFD23F]'
                  : 'bg-zinc-900 border border-zinc-700 text-zinc-200'
              }`}
            >
              {activeMode === 'smart-invert' ? (
                <Sparkles size={11} className="text-[#FFD23F]" />
              ) : (
                <Moon size={11} className="text-zinc-400 fill-current" />
              )}
              {activeMode === 'smart-invert'
                ? `Smart Invert (${detectedImagesCount > 0 ? `${detectedImagesCount} foto a colori` : 'Foto a colori originali'})`
                : 'Inversione Totale Adobe'}
            </span>
          </div>
          {onToggleFilterMode && (
            <button
              type="button"
              onClick={onToggleFilterMode}
              className="text-[11px] font-bold text-zinc-300 hover:text-white underline decoration-zinc-600 underline-offset-2 flex items-center gap-1 transition-colors active:scale-95 py-0.5 px-1 cursor-pointer"
              title={
                activeMode === 'smart-invert'
                  ? 'Smart Invert attivo: le foto mantengono i colori originali. Clicca per inversione totale.'
                  : 'Inversione totale attiva. Clicca per attivare Smart Invert (foto a colori naturali).'
              }
            >
              {activeMode === 'smart-invert' ? 'Inverti tutto' : 'Attiva Smart Invert'}
            </button>
          )}
        </div>
      )}

      {/* Area visualizzazione canvas pagina */}
      <div
        className="w-full flex items-center justify-center p-2 sm:p-4 relative transition-colors duration-300 overflow-x-auto"
        style={{
          minHeight: `${Math.round(380 * aspectRatio)}px`,
          backgroundColor: isDarkActive ? '#000000' : '#ffffff',
        }}
      >
        {loading && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/10 backdrop-blur-xs z-10">
            <div className="w-8 h-8 border-3 border-[#FFD23F] border-t-transparent rounded-full animate-spin mb-2" />
            <span className="text-xs font-bold text-zinc-400">
              Caricamento pagina {pageNumber}...
            </span>
          </div>
        )}

        {pageError ? (
          <div className="p-6 text-center text-red-400 text-xs font-bold">
            {pageError}
          </div>
        ) : (
          <canvas
            ref={canvasRef}
            className="rounded-lg shadow-md max-w-full transition-all duration-300"
          />
        )}
      </div>

      {/* Footer pagina */}
      <div
        className={`w-full px-4 py-1.5 flex items-center justify-between text-[10px] font-medium border-t select-none ${
          isDarkActive
            ? 'bg-zinc-900/60 border-zinc-800 text-zinc-500'
            : 'bg-zinc-50 border-zinc-200 text-zinc-400'
        }`}
      >
        <span>Vora PDF Originale</span>
        <span>
          — Pagina {pageNumber} di {totalPages || 1} —
        </span>
        <span className="flex items-center gap-1">
          {detectedImagesCount > 0 && isDarkActive && activeMode === 'smart-invert' && (
            <span className="text-[#FFD23F] font-bold text-[9px] bg-zinc-800 px-1.5 py-0.2 rounded-xs">
              Foto protette
            </span>
          )}
          <span>PDF</span>
        </span>
      </div>
    </div>
  );
};
