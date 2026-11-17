import React, { useState, useRef, useEffect, useMemo } from 'react';
import { Book, TtsSettings, Bookmark } from '../types';
import {
  ArrowLeft,
  FileText,
  BookOpen,
  Printer,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  Search,
  ChevronLeft,
  ChevronRight,
  Maximize2,
  Minimize2,
  Copy,
  Check,
  X,
  Volume2,
  Eye,
  Sliders,
  Bookmark as BookmarkIcon,
  BookmarkCheck,
  Moon,
  Sun,
  Layers,
  Sparkles,
} from 'lucide-react';
import { copyTextToClipboard } from '../utils/clipboard';
import { fileParser } from '../services/fileParser';
import { storageService } from '../services/storageService';
import { BookmarksModal } from './BookmarksModal';
import { VoraLogo } from './VoraLogo';
import { pdfStorage } from '../services/pdfStorage';
import { pdfjsLib } from '../services/pdfRenderer';
import { PdfPageCanvas, PdfFilterMode } from './PdfPageCanvas';

interface PdfDocumentViewProps {
  book: Book;
  settings?: TtsSettings;
  onBack: () => void;
  onSwitchToReader: (book: Book) => void;
  onPageChange?: (pageIndex: number) => void;
  initialNightMode?: boolean;
}

export const PdfDocumentView: React.FC<PdfDocumentViewProps> = ({
  book,
  settings,
  onBack,
  onSwitchToReader,
  onPageChange,
  initialNightMode,
}) => {
  const [currentPage, setCurrentPage] = useState<number>(book.currentPage || 0);
  const [zoomLevel, setZoomLevel] = useState<number>(100); // 75, 100, 125, 150
  const [viewMode, setViewMode] = useState<'continuous' | 'single'>('continuous');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [showSearch, setShowSearch] = useState<boolean>(false);
  const [isCopied, setIsCopied] = useState<boolean>(false);
  const [bookmarks, setBookmarks] = useState<Bookmark[]>(() =>
    storageService.getBookmarks(book.book_id)
  );
  const [showBookmarksModal, setShowBookmarksModal] = useState<boolean>(false);
  const [bookmarkNotice, setBookmarkNotice] = useState<string | null>(null);
  const [pdfBlobUrl, setPdfBlobUrl] = useState<string | null>(book.pdfUrl || null);
  const [pdfDocument, setPdfDocument] = useState<any>(null);
  const [pdfDocPagesCount, setPdfDocPagesCount] = useState<number>(0);
  const [pdfDocLoading, setPdfDocLoading] = useState<boolean>(book.file_type === 'pdf');

  useEffect(() => {
    let isMounted = true;
    if (book.file_type === 'pdf') {
      setPdfDocLoading(true);
      pdfStorage.getPdfBlob(book.book_id).then(async (blob) => {
        try {
          let arrayBuffer: ArrayBuffer | null = null;
          if (blob) {
            arrayBuffer = await blob.arrayBuffer();
          } else if (book.pdfUrl || pdfBlobUrl) {
            const res = await fetch(book.pdfUrl || pdfBlobUrl!);
            arrayBuffer = await res.arrayBuffer();
          }
          if (arrayBuffer && isMounted) {
            const loadingTask = pdfjsLib.getDocument({
              data: new Uint8Array(arrayBuffer),
              cMapPacked: true,
            });
            const doc = await loadingTask.promise;
            if (isMounted) {
              setPdfDocument(doc);
              setPdfDocPagesCount(doc.numPages);
              setPdfDocLoading(false);
            }
          } else if (isMounted) {
            setPdfDocLoading(false);
          }
        } catch (e) {
          console.warn('PDF.js render init error:', e);
          if (isMounted) setPdfDocLoading(false);
        }
      });

      pdfStorage.getPdfUrl(book.book_id, book.pdfUrl).then((url) => {
        if (isMounted && url) {
          setPdfBlobUrl(url);
        }
      });
    } else {
      setPdfDocLoading(false);
    }
    return () => {
      isMounted = false;
    };
  }, [book.book_id, book.pdfUrl, book.file_type]);

  // Active reading time tracking in PDF view
  useEffect(() => {
    const interval = setInterval(() => {
      storageService.recordBookReadingTime(book.book_id, 10, currentPage);
    }, 10000);

    return () => {
      clearInterval(interval);
      storageService.recordBookReadingTime(book.book_id, 5, currentPage);
    };
  }, [book.book_id, currentPage]);

  // Stato Pieno Schermo: attivo per default all'apertura del PDF come richiesto
  const [isFullscreen, setIsFullscreen] = useState<boolean>(true);
  const [isNativeFullscreen, setIsNativeFullscreen] = useState<boolean>(() =>
    typeof document !== 'undefined' ? Boolean(document.fullscreenElement) : false
  );

  // Apertura a pieno schermo automatica all'avvio del componente PDF
  useEffect(() => {
    const enterFullscreen = async () => {
      try {
        const elem = document.documentElement;
        if (!document.fullscreenElement) {
          if (elem.requestFullscreen) {
            await elem.requestFullscreen();
          } else if ((elem as any).webkitRequestFullscreen) {
            await (elem as any).webkitRequestFullscreen();
          } else if ((elem as any).msRequestFullscreen) {
            await (elem as any).msRequestFullscreen();
          }
        }
      } catch {
        // Nessun blocco se eseguito in un iframe senza permessi di fullscreen
      }
    };

    enterFullscreen();

    const handleFullscreenChange = () => {
      const isFull = Boolean(document.fullscreenElement);
      setIsNativeFullscreen(isFull);
    };

    document.addEventListener('fullscreenchange', handleFullscreenChange);
    document.addEventListener('webkitfullscreenchange', handleFullscreenChange);

    return () => {
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
      document.removeEventListener('webkitfullscreenchange', handleFullscreenChange);
    };
  }, []);

  const handleToggleFullscreen = async () => {
    const nextState = !isFullscreen;
    setIsFullscreen(nextState);
    setBookmarkNotice(
      nextState
        ? '⛶ Pieno schermo attivo (controlli in basso nascosti)'
        : 'Visualizzazione standard (controlli visibili)'
    );
    setTimeout(() => setBookmarkNotice(null), 2500);

    try {
      if (nextState) {
        const elem = document.documentElement;
        if (!document.fullscreenElement) {
          if (elem.requestFullscreen) {
            await elem.requestFullscreen();
          } else if ((elem as any).webkitRequestFullscreen) {
            await (elem as any).webkitRequestFullscreen();
          } else if ((elem as any).msRequestFullscreen) {
            await (elem as any).msRequestFullscreen();
          }
        }
      } else {
        if (document.fullscreenElement) {
          if (document.exitFullscreen) {
            await document.exitFullscreen();
          } else if ((document as any).webkitExitFullscreen) {
            await (document as any).webkitExitFullscreen();
          } else if ((document as any).msExitFullscreen) {
            await (document as any).msExitFullscreen();
          }
        }
      }
    } catch {
      // Fallback per iframe / browser con restrizioni di permessi
    }
  };

  const handleBack = () => {
    try {
      if (document.fullscreenElement) {
        if (document.exitFullscreen) {
          document.exitFullscreen().catch(() => {});
        } else if ((document as any).webkitExitFullscreen) {
          (document as any).webkitExitFullscreen();
        }
      }
    } catch {}
    onBack();
  };

  // Night Mode state for the whole PDF book (with persistence)
  const [isNightMode, setIsNightMode] = useState<boolean>(() => {
    if (typeof initialNightMode === 'boolean') {
      try {
        localStorage.setItem('vora_pdf_night_mode', initialNightMode ? 'true' : 'false');
      } catch {}
      return initialNightMode;
    }
    try {
      const stored = localStorage.getItem('vora_pdf_night_mode');
      if (stored !== null) return stored === 'true';
      return settings?.highContrastMode === 'dark' || settings?.highContrastMode === 'black-white';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    if (typeof initialNightMode === 'boolean') {
      setIsNightMode(initialNightMode);
    }
  }, [initialNightMode]);

  // Smart Invert Filter mode for PDF:
  // 'smart-invert': Inverts document background/text while keeping embedded photos in 100% natural colors
  // 'full-invert': Universal Adobe-style inversion across everything
  const [pdfFilterMode, setPdfFilterMode] = useState<PdfFilterMode>(() => {
    try {
      const stored = localStorage.getItem('vora_pdf_filter_mode');
      if (stored === 'full-invert' || stored === 'smart-invert') return stored;
      return 'smart-invert';
    } catch {
      return 'smart-invert';
    }
  });

  const handleToggleFilterMode = () => {
    setPdfFilterMode((prev) => {
      const next: PdfFilterMode = prev === 'smart-invert' ? 'full-invert' : 'smart-invert';
      try {
        localStorage.setItem('vora_pdf_filter_mode', next);
      } catch {}
      setBookmarkNotice(
        next === 'smart-invert'
          ? '✨ Smart Invert attivo: sfondo scuro e testo chiaro, foto a colori naturali!'
          : '🌙 Inversione totale attiva: alto contrasto Adobe universale.'
      );
      setTimeout(() => setBookmarkNotice(null), 3000);
      return next;
    });
  };

  const handleToggleNightMode = () => {
    setIsNightMode((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('vora_pdf_night_mode', next ? 'true' : 'false');
      } catch {}
      setBookmarkNotice(
        next
          ? '🌙 Modalità notte attiva (Smart Invert: foto a colori originali)'
          : '☀️ Modalità giorno ripristinata'
      );
      setTimeout(() => setBookmarkNotice(null), 3000);
      return next;
    });
  };

  useEffect(() => {
    setBookmarks(storageService.getBookmarks(book.book_id));
  }, [book.book_id]);

  const isCurrentPageBookmarked = bookmarks.some((b) => b.pageIndex === currentPage);

  const handleToggleBookmark = (pageIdx: number = currentPage, note?: string) => {
    const text = sanitizedPages[pageIdx] || `Pagina ${pageIdx + 1}`;
    const res = storageService.toggleBookmark(book.book_id, pageIdx, text, note);
    setBookmarks(res.bookmarks);
    if (res.isBookmarked) {
      setBookmarkNotice(`Segnalibro salvato per Pagina ${pageIdx + 1}`);
    } else {
      setBookmarkNotice(`Segnalibro rimosso da Pagina ${pageIdx + 1}`);
    }
    setTimeout(() => setBookmarkNotice(null), 3000);
  };

  const handleAddBookmark = (pageIdx: number, note?: string) => {
    const text = sanitizedPages[pageIdx] || `Pagina ${pageIdx + 1}`;
    const updated = storageService.addBookmark(book.book_id, pageIdx, text, note);
    setBookmarks(updated);
    setBookmarkNotice(`Segnalibro salvato per Pagina ${pageIdx + 1}`);
    setTimeout(() => setBookmarkNotice(null), 3000);
  };

  const handleRemoveBookmark = (bmId: string) => {
    const updated = storageService.removeBookmark(book.book_id, bmId);
    setBookmarks(updated);
    setBookmarkNotice('Segnalibro eliminato.');
    setTimeout(() => setBookmarkNotice(null), 3000);
  };

  const handleUpdateBookmarkNote = (bmId: string, note: string) => {
    const current = storageService.getBookmarks(book.book_id);
    const updated = current.map((b) => (b.id === bmId ? { ...b, note: note || undefined } : b));
    storageService.saveBookmarks(book.book_id, updated);
    setBookmarks(updated);
    setBookmarkNotice('Nota del segnalibro aggiornata.');
    setTimeout(() => setBookmarkNotice(null), 3000);
  };

  const containerRef = useRef<HTMLDivElement>(null);
  const pageRefs = useRef<(HTMLDivElement | null)[]>([]);

  // Sanitize pages to remove any corrupted bytes
  const sanitizedPages = useMemo(() => {
    return (book.pages || []).map((p) => fileParser.cleanCorruptedText(p));
  }, [book.pages]);

  const totalPages = pdfDocPagesCount || sanitizedPages.length || 1;

  // Sync current page with parent callback
  useEffect(() => {
    if (onPageChange) {
      onPageChange(currentPage);
    }
  }, [currentPage, onPageChange]);

  const handleZoom = (delta: number) => {
    setZoomLevel((prev) => {
      const next = prev + delta;
      if (next < 60) return 60;
      if (next > 180) return 180;
      return next;
    });
  };

  const handleResetZoom = () => {
    setZoomLevel(100);
  };

  const scrollToPage = (pageIndex: number) => {
    const clamped = Math.max(0, Math.min(pageIndex, totalPages - 1));
    setCurrentPage(clamped);

    if (viewMode === 'continuous') {
      const el = document.getElementById(`pdf-page-${clamped}`) || pageRefs.current[clamped];
      if (el) {
        el.scrollIntoView({
          behavior: 'smooth',
          block: 'start',
        });
      }
    }
  };

  // Track active page on scroll in continuous mode
  const handleScroll = () => {
    if (viewMode !== 'continuous' || !containerRef.current) return;
    const containerTop = containerRef.current.scrollTop + 100;

    let closestIndex = 0;
    let minDistance = Infinity;

    for (let index = 0; index < totalPages; index++) {
      const el = document.getElementById(`pdf-page-${index}`) || pageRefs.current[index];
      if (!el) continue;
      const offsetTop = el.offsetTop;
      const distance = Math.abs(offsetTop - containerTop);
      if (distance < minDistance) {
        minDistance = distance;
        closestIndex = index;
      }
    }

    if (closestIndex !== currentPage) {
      setCurrentPage(closestIndex);
    }
  };

  const handlePrintPdf = () => {
    window.print();
  };

  const handleCopyCurrentPage = () => {
    const text = sanitizedPages[currentPage] || '';
    if (text) {
      copyTextToClipboard(text).then(() => {
        setIsCopied(true);
        setTimeout(() => setIsCopied(false), 2000);
      });
    }
  };

  // Search matches count across document
  const searchMatchesCount = useMemo(() => {
    if (!searchQuery.trim()) return 0;
    try {
      const escaped = searchQuery.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const reg = new RegExp(escaped, 'g');
      return sanitizedPages.reduce((acc, p) => {
        const matches = (p.toLowerCase().match(reg) || []).length;
        return acc + matches;
      }, 0);
    } catch {
      return 0;
    }
  }, [searchQuery, sanitizedPages]);

  // Highlight search text helper
  const renderHighlightedContent = (text: string) => {
    if (!searchQuery.trim()) {
      return text;
    }

    const regex = new RegExp(`(${searchQuery.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'gi');
    const parts = text.split(regex);

    return parts.map((part, i) =>
      part.toLowerCase() === searchQuery.toLowerCase() ? (
        <mark
          key={i}
          className={`font-bold rounded-xs px-0.5 ${
            isNightMode ? 'bg-yellow-400 text-black' : 'bg-black text-white'
          }`}
        >
          {part}
        </mark>
      ) : (
        part
      )
    );
  };

  return (
    <div
      role="region"
      aria-label={`Visualizzatore PDF del libro ${book.title}`}
      className={`fixed inset-0 h-[100dvh] z-50 flex flex-col justify-between overflow-hidden select-text font-sans ${
        isNightMode ? 'bg-[#121214] text-zinc-100' : 'bg-[#EFF8F7] text-slate-800'
      }`}
    >
      {/* ===================== PDF VIEWER HEADER ===================== */}
      <header className={`px-4 sm:px-6 py-3 sm:py-3.5 flex items-center justify-between gap-4 shrink-0 z-20 shadow-md ${
        isNightMode ? 'bg-black border-b border-zinc-800 text-white' : 'bg-[#1E8C86] text-white border-b border-[#1E8C86]/50'
      }`}>
        {/* Left: Back button */}
        <button
          type="button"
          onClick={handleBack}
          aria-label="Torna indietro ed esci da pieno schermo"
          className={`min-h-[44px] px-3.5 sm:px-4 py-2 rounded-xl flex items-center gap-2.5 transition-all shrink-0 active:scale-95 focus-visible:outline-none focus-visible:ring-2 ${
            isNightMode
              ? 'border border-zinc-800 hover:border-zinc-700 bg-zinc-900 hover:bg-zinc-800 text-white focus-visible:ring-[#2BA8A2]'
              : 'bg-[#2BA8A2] hover:bg-[#3CC4BD] text-white border-none shadow-xs focus-visible:ring-[#FFD23F]'
          }`}
          title="Torna indietro ed esci da pieno schermo"
        >
          <ArrowLeft size={20} className="shrink-0 text-white m-0.5" />
          <span className="hidden sm:inline font-bold text-xs ml-0.5">Indietro</span>
        </button>

        {/* Center: Titolo completo del documento PDF e dettagli */}
        <div className="flex-1 min-w-0 text-left sm:text-center px-2">
          <h2 className="text-sm sm:text-base font-bold text-white truncate flex items-center gap-2 sm:justify-center">
            <FileText size={17} className="text-white shrink-0 m-0.5" aria-hidden="true" />
            <span className="truncate">{book.title}</span>
          </h2>
          <p className="text-xs font-semibold text-white/80 truncate flex items-center sm:justify-center gap-2 mt-0.5">
            {book.author ? `${book.author} · ` : ''}
            <span>
              Documento PDF · Pagina {currentPage + 1} di {totalPages}
            </span>
            {isFullscreen && (
              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-[#FFD23F] text-slate-950 text-[10px] font-black shrink-0 shadow-xs">
                <Maximize2 size={11} className="text-slate-950 m-0.5" />
                Pieno Schermo
              </span>
            )}
            {isNightMode && (
              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-zinc-900 text-zinc-200 border border-zinc-700 text-[10px] font-bold shrink-0">
                <Moon size={11} className="fill-white text-white m-0.5" />
                Notte attiva
              </span>
            )}
          </p>
        </div>

        {/* Header Right Actions: Fullscreen Toggle + Bookmark */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <button
            type="button"
            onClick={handleToggleFullscreen}
            className={`min-h-[44px] px-3 sm:px-3.5 py-2 rounded-xl border flex items-center gap-1.5 transition-all focus-visible:outline-none focus-visible:ring-2 shrink-0 active:scale-95 cursor-pointer ${
              isFullscreen
                ? 'bg-[#FFD23F] text-slate-950 border-[#E6B800] font-black shadow-accent-glow focus-visible:ring-[#FFD23F]'
                : isNightMode
                  ? 'bg-zinc-900 text-white border-zinc-800 hover:border-zinc-700 hover:bg-zinc-800 focus-visible:ring-[#2BA8A2]'
                  : 'bg-[#2BA8A2] text-white border-none hover:bg-[#3CC4BD] shadow-xs focus-visible:ring-[#FFD23F]'
            }`}
            title={
              isFullscreen
                ? 'Pieno schermo attivo: tocca per mostrare i controlli in basso'
                : 'Attiva pieno schermo (nascondi controlli in basso)'
            }
            aria-label={isFullscreen ? 'Mostra controlli in basso' : 'Attiva pieno schermo'}
          >
            {isFullscreen ? (
              <Minimize2 size={18} className="shrink-0 text-slate-950 m-0.5" />
            ) : (
              <Maximize2 size={18} className="shrink-0 text-white m-0.5" />
            )}
            <span className="hidden md:inline text-xs font-bold ml-0.5">
              {isFullscreen ? 'Riduci' : 'Pieno Schermo'}
            </span>
          </button>

          {/* Quick Bookmark Toggle Button */}
          <button
            type="button"
            onClick={() => handleToggleBookmark(currentPage)}
            className={`min-h-[44px] px-3 sm:px-4 py-2 rounded-xl border flex items-center gap-2 transition-all focus-visible:outline-none focus-visible:ring-2 shrink-0 active:scale-95 cursor-pointer ${
              isCurrentPageBookmarked
                ? 'bg-[#FFD23F] text-slate-950 border-[#E6B800] font-black shadow-accent-glow focus-visible:ring-[#FFD23F]'
                : isNightMode
                  ? 'bg-zinc-900 text-white border-zinc-800 hover:border-zinc-700 hover:bg-zinc-800 focus-visible:ring-[#2BA8A2]'
                  : 'bg-[#2BA8A2] text-white border-none hover:bg-[#3CC4BD] shadow-xs focus-visible:ring-[#FFD23F]'
            }`}
            aria-label={
              isCurrentPageBookmarked
                ? `Pagina ${currentPage + 1} salvata nei segnalibri. Tocca per rimuovere.`
                : `Salva Pagina ${currentPage + 1} nei segnalibri.`
            }
            title={
              isCurrentPageBookmarked
                ? 'Rimuovi segnalibro da questa pagina'
                : 'Aggiungi segnalibro a questa pagina'
            }
          >
            <BookmarkIcon
              size={19}
              className={`shrink-0 m-0.5 ${isCurrentPageBookmarked ? 'fill-slate-950 text-slate-950' : 'text-white'}`}
            />
            <span className="hidden sm:inline text-xs font-bold ml-0.5">
              {isCurrentPageBookmarked ? 'Salvata' : 'Segnalibro'}
            </span>
          </button>
        </div>
      </header>

      {/* Notifica rapida azione segnalibro */}
      {bookmarkNotice && (
        <div
          role="status"
          aria-live="polite"
          className={`text-xs font-bold py-2 px-4 text-center shrink-0 animate-in fade-in border-b ${
            isNightMode
              ? 'bg-black border-zinc-800 text-white'
              : 'bg-[#FFF8E7] border-[#2BA8A2]/30 text-[#1E8C86]'
          }`}
        >
          {bookmarkNotice}
        </div>
      )}

      {/* ===================== MAIN PDF CANVAS VIEWPORT ===================== */}
      <main
        ref={containerRef}
        onScroll={handleScroll}
        className={`flex-1 overflow-y-auto overflow-x-auto flex flex-col items-center print:bg-white print:p-0 transition-all ${
          isNightMode ? 'bg-[#121214]' : 'bg-[#E8F6F5]'
        } ${
          isFullscreen ? 'p-2 sm:p-4 md:p-6' : 'p-4 sm:p-8'
        }`}
      >
        {pdfDocLoading ? (
          <div className="flex flex-col items-center justify-center p-12 text-center text-white my-auto">
            <div className="w-10 h-10 border-3 border-[#FFD23F] border-t-transparent rounded-full animate-spin mb-3" />
            <p className="text-sm font-bold">Caricamento pagine del PDF originale...</p>
          </div>
        ) : pdfDocument ? (
          <div className="w-full flex-1 flex flex-col items-center justify-start max-w-4xl">
            {/* Barra informativa file PDF originale */}
            <div className="w-full flex items-center justify-between px-3 sm:px-4 py-2.5 bg-zinc-900 border border-zinc-800 rounded-2xl mb-2 text-xs text-zinc-300 shadow-md">
              <div className="flex items-center gap-2 min-w-0">
                <span className="w-2.5 h-2.5 rounded-full bg-[#FFD23F] animate-pulse shrink-0" />
                <span className="font-bold text-white truncate">PDF: {book.title}</span>
                <span className="hidden sm:inline text-zinc-400">· {totalPages} {totalPages === 1 ? 'pagina' : 'pagine'}</span>
              </div>
              {pdfBlobUrl && (
                <div className="flex items-center gap-2 shrink-0">
                  <a
                    href={pdfBlobUrl}
                    download={`${book.title}.pdf`}
                    className="px-3 py-1 rounded-lg bg-[#FFD23F] text-slate-950 hover:bg-[#ffe066] font-bold flex items-center gap-1.5 transition-all text-xs"
                    title="Scarica il file PDF originale sul tuo dispositivo"
                  >
                    Scarica PDF
                  </a>
                </div>
              )}
            </div>

            {/* Visualizzazione effettiva del contenuto delle pagine del PDF su Canvas */}
            {viewMode === 'continuous' ? (
              <div className="w-full flex flex-col items-center">
                {Array.from({ length: totalPages }, (_, i) => i + 1).map((pageNum) => (
                  <PdfPageCanvas
                    key={pageNum}
                    pdfDocument={pdfDocument}
                    pageNumber={pageNum}
                    zoomLevel={zoomLevel}
                    isNightMode={isNightMode}
                    filterMode={pdfFilterMode}
                    onToggleFilterMode={handleToggleFilterMode}
                    title={book.title}
                    totalPages={totalPages}
                  />
                ))}
              </div>
            ) : (
              <div className="w-full flex flex-col items-center">
                <PdfPageCanvas
                  key={currentPage + 1}
                  pdfDocument={pdfDocument}
                  pageNumber={currentPage + 1}
                  zoomLevel={zoomLevel}
                  isNightMode={isNightMode}
                  filterMode={pdfFilterMode}
                  onToggleFilterMode={handleToggleFilterMode}
                  title={book.title}
                  totalPages={totalPages}
                />
              </div>
            )}
          </div>
        ) : (
          <div
            style={{ transform: `scale(${zoomLevel / 100})`, transformOrigin: 'top center' }}
            className={`transition-all duration-150 flex flex-col items-center gap-6 sm:gap-8 w-full print:transform-none print:max-w-none print:w-full ${
              isFullscreen ? 'max-w-4xl lg:max-w-5xl xl:max-w-6xl' : 'max-w-3xl'
            }`}
          >
            {viewMode === 'continuous' ? (
            /* Continuous View: All Pages Stacked */
            sanitizedPages.map((pageText, index) => (
              <div
                key={index}
                ref={(el) => {
                  pageRefs.current[index] = el;
                }}
                id={`pdf-page-${index}`}
                className={`w-full rounded-2xl shadow-card flex flex-col justify-between relative transition-all duration-200 print:shadow-none print:border-none print:p-8 print:m-0 print:break-after-page ${
                  isFullscreen
                    ? 'p-6 sm:p-10 md:p-14 min-h-[850px] sm:min-h-[1050px]'
                    : 'p-8 sm:p-14 min-h-[780px] sm:min-h-[960px]'
                } ${
                  isNightMode
                    ? 'bg-[#121214] text-zinc-100 border border-zinc-800 shadow-black/80 ring-1 ring-white/5'
                    : 'bg-white text-slate-800 border-2 border-[#2BA8A2]/20 hover:border-[#2BA8A2]/40 shadow-card'
                }`}
                style={{ aspectRatio: '1 / 1.414' }}
              >
                {/* PDF Header Watermark */}
                <div
                  className={`pb-3 flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider select-none gap-2 border-b ${
                    isNightMode ? 'border-zinc-800 text-zinc-400' : 'border-[#2BA8A2]/15 text-[#1E8C86]'
                  }`}
                >
                  <span className="truncate max-w-[280px]">
                    {book.title} {book.author ? `— ${book.author}` : ''}
                  </span>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleToggleBookmark(index)}
                      className={`px-3 py-1 rounded-lg text-xs font-bold flex items-center gap-1.5 border transition-all active:scale-95 ${
                        bookmarks.some((b) => b.pageIndex === index)
                          ? isNightMode
                            ? 'bg-[#FFD23F] text-slate-950 border-[#FFD23F] shadow-xs'
                            : 'bg-[#FFD23F] text-slate-950 border-[#E6B800] shadow-accent-glow font-black'
                          : isNightMode
                            ? 'bg-zinc-900 text-zinc-300 border-zinc-750 hover:border-zinc-600 hover:text-white'
                            : 'bg-[#EFF8F7] text-[#1E8C86] border-[#2BA8A2]/20 hover:bg-[#E8F6F5]'
                      }`}
                      title={
                        bookmarks.some((b) => b.pageIndex === index)
                          ? 'Rimuovi segnalibro'
                          : 'Salva segnalibro per questa pagina'
                      }
                      aria-label={
                        bookmarks.some((b) => b.pageIndex === index)
                          ? `Rimuovi segnalibro da Pagina ${index + 1}`
                          : `Salva Pagina ${index + 1} nei segnalibri`
                      }
                    >
                      <BookmarkIcon
                        size={13}
                        className={`m-0.5 ${bookmarks.some((b) => b.pageIndex === index) ? 'fill-current' : ''}`}
                      />
                      <span>{bookmarks.some((b) => b.pageIndex === index) ? 'Segnalibro' : '+ Segnalibro'}</span>
                    </button>
                    <span
                      className={`shrink-0 font-bold flex items-center gap-1.5 px-1 ${
                        isNightMode ? 'text-zinc-300' : 'text-black'
                      }`}
                    >
                      <FileText size={14} className="m-0.5" />
                      PDF
                    </span>
                  </div>
                </div>

                {/* PDF Page Body Content */}
                <div
                  className={`flex-1 py-4 sm:py-6 flex flex-col justify-center items-center font-serif leading-relaxed text-sm sm:text-base select-text ${
                    isNightMode ? 'text-zinc-100' : 'text-zinc-900'
                  }`}
                >
                  {book.imageUrls && book.imageUrls[index] ? (
                    <div className="w-full flex flex-col items-center gap-3">
                      {/* Badge e controllo rapido Modalità Notte Adobe su foto/scansioni */}
                      <div className="w-full flex items-center justify-between px-1 text-[11px] select-none">
                        <div className="flex items-center gap-1.5 font-bold">
                          <span
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-[10px] font-bold transition-all ${
                              isNightMode && pdfFilterMode === 'smart-invert'
                                ? 'bg-zinc-900 border-[#FFD23F]/40 text-[#FFD23F]'
                                : isNightMode
                                  ? 'bg-zinc-900 border-zinc-700 text-zinc-200'
                                  : 'bg-zinc-100 border-zinc-200 text-zinc-600'
                            }`}
                          >
                            {isNightMode && pdfFilterMode === 'smart-invert' ? (
                              <Sparkles size={11} className="text-[#FFD23F]" />
                            ) : (
                              <Moon
                                size={11}
                                className={isNightMode ? 'fill-current text-white' : 'text-zinc-400'}
                              />
                            )}
                            {isNightMode
                              ? pdfFilterMode === 'smart-invert'
                                ? 'Smart Invert (Colori foto naturali)'
                                : 'Inversione Totale Adobe'
                              : 'Scansione originale'}
                          </span>
                        </div>
                        {isNightMode && (
                          <button
                            type="button"
                            onClick={handleToggleFilterMode}
                            className="text-[11px] font-bold text-zinc-300 hover:text-white underline decoration-zinc-600 underline-offset-2 flex items-center gap-1 transition-colors active:scale-95 py-0.5 px-1 cursor-pointer"
                            title={
                              pdfFilterMode === 'smart-invert'
                                ? 'Smart Invert attivo: tocca per inversione totale ad alto contrasto'
                                : 'Inversione totale attiva: tocca per ripristinare i colori naturali delle foto'
                            }
                          >
                            {pdfFilterMode === 'smart-invert' ? 'Inverti tutto' : 'Attiva Smart Invert'}
                          </button>
                        )}
                      </div>

                      {/* Immagine con filtro notturno Smart Invert / Adobe */}
                      <div
                        className={`w-full flex justify-center p-2 rounded-xl transition-all duration-300 ${
                          isNightMode ? 'bg-black/95' : 'bg-transparent'
                        }`}
                      >
                        <img
                          src={book.imageUrls[index]}
                          alt={`Scansione pagina ${index + 1}`}
                          style={{
                            filter:
                              isNightMode && pdfFilterMode === 'full-invert'
                                ? 'invert(1) hue-rotate(180deg) contrast(1.18) brightness(0.92)'
                                : 'none',
                          }}
                          className={`w-auto max-w-full object-contain rounded-lg shadow-sm border select-none pointer-events-none transition-all duration-300 ${
                            isFullscreen ? 'max-h-[75vh] sm:max-h-[85vh]' : 'max-h-[640px] sm:max-h-[760px]'
                          } ${
                            isNightMode
                              ? 'border-zinc-800'
                              : 'border-zinc-200'
                          }`}
                        />
                      </div>
                      {pageText && pageText.trim() && !pageText.startsWith('[Pagina') && (
                        <div
                          className={`w-full mt-3 p-3 rounded-lg border text-xs whitespace-pre-wrap select-text ${
                            isNightMode
                              ? 'bg-zinc-900/90 border-zinc-800 text-zinc-300'
                              : 'bg-zinc-50 border-zinc-200 text-zinc-700'
                          }`}
                        >
                          {renderHighlightedContent(pageText)}
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="w-full whitespace-pre-wrap">
                      {renderHighlightedContent(pageText)}
                    </div>
                  )}
                </div>

                {/* PDF Footer with Page Number */}
                <div
                  className={`pt-3 flex items-center justify-between text-[11px] font-medium select-none border-t ${
                    isNightMode ? 'border-zinc-800 text-zinc-500' : 'border-zinc-200 text-zinc-400'
                  }`}
                >
                  <span>Lettore Documenti Vora</span>
                  <span className={`font-bold ${isNightMode ? 'text-zinc-300' : 'text-zinc-600'}`}>
                    — Pagina {index + 1} di {totalPages} —
                  </span>
                  <span>{book.file_type.toUpperCase()}</span>
                </div>
              </div>
            ))
          ) : (
            /* Single Page View */
            <div
              className={`w-full rounded-2xl shadow-card flex flex-col justify-between relative select-text transition-all duration-200 ${
                isFullscreen
                  ? 'p-6 sm:p-10 md:p-14 min-h-[850px] sm:min-h-[1050px]'
                  : 'p-8 sm:p-14 min-h-[780px] sm:min-h-[960px]'
              } ${
                isNightMode
                  ? 'bg-[#121214] text-zinc-100 border border-zinc-800 shadow-black/80 ring-1 ring-white/5'
                  : 'bg-white text-slate-800 border-2 border-[#2BA8A2]/20 hover:border-[#2BA8A2]/40 shadow-card'
              }`}
              style={{ aspectRatio: '1 / 1.414' }}
            >
              {/* PDF Header Watermark */}
              <div
                className={`pb-3 flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider select-none gap-2 border-b ${
                  isNightMode ? 'border-zinc-800 text-zinc-400' : 'border-[#2BA8A2]/15 text-[#1E8C86]'
                }`}
              >
                <span className="truncate max-w-[280px]">
                  {book.title} {book.author ? `— ${book.author}` : ''}
                </span>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleToggleBookmark(currentPage)}
                    className={`px-3 py-1 rounded-lg text-xs font-bold flex items-center gap-1.5 border transition-all active:scale-95 ${
                      isCurrentPageBookmarked
                        ? isNightMode
                          ? 'bg-[#FFD23F] text-slate-950 border-[#FFD23F] shadow-xs'
                          : 'bg-[#FFD23F] text-slate-950 border-[#E6B800] shadow-accent-glow font-black'
                        : isNightMode
                          ? 'bg-zinc-900 text-zinc-300 border-zinc-750 hover:border-zinc-600 hover:text-white'
                          : 'bg-[#EFF8F7] text-[#1E8C86] border-[#2BA8A2]/20 hover:bg-[#E8F6F5]'
                    }`}
                    title={
                      isCurrentPageBookmarked
                        ? 'Rimuovi segnalibro'
                        : 'Salva segnalibro per questa pagina'
                    }
                    aria-label={
                      isCurrentPageBookmarked
                        ? `Rimuovi segnalibro da Pagina ${currentPage + 1}`
                        : `Salva Pagina ${currentPage + 1} nei segnalibri`
                    }
                  >
                    <BookmarkIcon
                      size={13}
                      className={`m-0.5 ${isCurrentPageBookmarked ? 'fill-current' : ''}`}
                    />
                    <span>{isCurrentPageBookmarked ? 'Segnalibro' : '+ Segnalibro'}</span>
                  </button>
                  <span
                    className={`shrink-0 font-bold flex items-center gap-1.5 px-1 ${
                      isNightMode ? 'text-zinc-300' : 'text-zinc-600'
                    }`}
                  >
                    <FileText size={14} className="m-0.5" />
                    PDF
                  </span>
                </div>
              </div>

              {/* PDF Page Body Content */}
              <div
                className={`flex-1 py-4 sm:py-6 flex flex-col justify-center items-center font-serif leading-relaxed text-sm sm:text-base select-text ${
                  isNightMode ? 'text-zinc-100' : 'text-zinc-900'
                }`}
              >
                {book.imageUrls && book.imageUrls[currentPage] ? (
                  <div className="w-full flex flex-col items-center gap-3">
                    {/* Badge e controllo rapido Modalità Notte Smart Invert su foto/scansioni */}
                    <div className="w-full flex items-center justify-between px-1 text-[11px] select-none">
                      <div className="flex items-center gap-1.5 font-bold">
                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-[10px] font-bold transition-all ${
                            isNightMode && pdfFilterMode === 'smart-invert'
                              ? 'bg-zinc-900 border-[#FFD23F]/40 text-[#FFD23F]'
                              : isNightMode
                                ? 'bg-zinc-900 border-zinc-700 text-zinc-200'
                                : 'bg-zinc-100 border-zinc-200 text-zinc-600'
                          }`}
                        >
                          {isNightMode && pdfFilterMode === 'smart-invert' ? (
                            <Sparkles size={11} className="text-[#FFD23F]" />
                          ) : (
                            <Moon
                              size={11}
                              className={isNightMode ? 'fill-current text-white' : 'text-zinc-400'}
                            />
                          )}
                          {isNightMode
                            ? pdfFilterMode === 'smart-invert'
                              ? 'Smart Invert (Colori foto naturali)'
                              : 'Inversione Totale Adobe'
                            : 'Scansione originale'}
                        </span>
                      </div>
                      {isNightMode && (
                        <button
                          type="button"
                          onClick={handleToggleFilterMode}
                          className="text-[11px] font-bold text-zinc-300 hover:text-white underline decoration-zinc-600 underline-offset-2 flex items-center gap-1 transition-colors active:scale-95 py-0.5 px-1 cursor-pointer"
                          title={
                            pdfFilterMode === 'smart-invert'
                              ? 'Smart Invert attivo: tocca per inversione totale ad alto contrasto'
                              : 'Inversione totale attiva: tocca per ripristinare i colori naturali delle foto'
                          }
                        >
                          {pdfFilterMode === 'smart-invert' ? 'Inverti tutto' : 'Attiva Smart Invert'}
                        </button>
                      )}
                    </div>

                    {/* Immagine con filtro notturno Smart Invert / Adobe */}
                    <div
                      className={`w-full flex justify-center p-2 rounded-xl transition-all duration-300 ${
                        isNightMode ? 'bg-black/95' : 'bg-transparent'
                      }`}
                    >
                      <img
                        src={book.imageUrls[currentPage]}
                        alt={`Scansione pagina ${currentPage + 1}`}
                        style={{
                          filter:
                            isNightMode && pdfFilterMode === 'full-invert'
                              ? 'invert(1) hue-rotate(180deg) contrast(1.18) brightness(0.92)'
                              : 'none',
                        }}
                        className={`w-auto max-w-full object-contain rounded-lg shadow-sm border select-none pointer-events-none transition-all duration-300 ${
                          isFullscreen ? 'max-h-[75vh] sm:max-h-[85vh]' : 'max-h-[640px] sm:max-h-[760px]'
                        } ${
                          isNightMode
                            ? 'border-zinc-800'
                            : 'border-zinc-200'
                        }`}
                      />
                    </div>
                    {sanitizedPages[currentPage] && sanitizedPages[currentPage].trim() && !sanitizedPages[currentPage].startsWith('[Pagina') && (
                      <div
                        className={`w-full mt-3 p-3 rounded-lg border text-xs whitespace-pre-wrap select-text ${
                          isNightMode
                            ? 'bg-zinc-900/90 border-zinc-800 text-zinc-300'
                            : 'bg-zinc-50 border-zinc-200 text-zinc-700'
                        }`}
                      >
                        {renderHighlightedContent(sanitizedPages[currentPage])}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="w-full whitespace-pre-wrap">
                    {renderHighlightedContent(sanitizedPages[currentPage] || '')}
                  </div>
                )}
              </div>

              {/* PDF Footer with Page Number */}
              <div
                className={`pt-3 flex items-center justify-between text-[11px] font-medium select-none border-t ${
                  isNightMode ? 'border-zinc-800 text-zinc-500' : 'border-zinc-200 text-zinc-400'
                }`}
              >
                <span>Lettore Documenti Vora</span>
                <span className={`font-bold ${isNightMode ? 'text-zinc-300' : 'text-zinc-600'}`}>
                  — Pagina {currentPage + 1} di {totalPages} —
                </span>
                <span>{book.file_type.toUpperCase()}</span>
              </div>
            </div>
          )}
        </div>
      )}
    </main>

      {/* ===================== FLOATING BOTTOM NAVIGATION & TOOLBAR (NASCATO IN PIENO SCHERMO) ===================== */}
      {!isFullscreen && (
        <footer className={`shrink-0 z-20 print:hidden flex flex-col shadow-2xl border-t ${
          isNightMode ? 'bg-black/95 backdrop-blur-md border-zinc-800 text-white' : 'bg-[#1E8C86] text-white border-[#1E8C86]/50'
        }`}>
        {/* Barra di Ricerca quando attiva (posizionata subito sopra la barra icone) */}
        {showSearch && (
          <div className={`px-4 sm:px-6 py-3 flex items-center gap-3 z-10 animate-fade-in border-b ${
            isNightMode ? 'bg-zinc-950 border-zinc-800' : 'bg-[#EFF8F7] border-[#2BA8A2]/30'
          }`}>
            <Search size={18} className={isNightMode ? 'text-white shrink-0 mx-1' : 'text-[#1E8C86] shrink-0 mx-1'} />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cerca nel documento PDF..."
              className={`text-sm rounded-xl px-3 py-2 border focus:outline-none flex-1 ${
                isNightMode
                  ? 'bg-transparent text-white placeholder-zinc-500 border-zinc-700'
                  : 'bg-[#FFF8E7] text-slate-800 placeholder-slate-400 border-[#2BA8A2]/30 focus:border-[#2BA8A2]'
              }`}
              autoFocus
            />
            {searchQuery && (
              <span className={`text-xs font-bold shrink-0 px-2.5 py-1 rounded-full ${
                isNightMode ? 'bg-zinc-800 text-white' : 'bg-[#FFD23F] text-slate-950 font-black'
              }`}>
                {searchMatchesCount} trovati
              </span>
            )}
            <button
              onClick={() => {
                setShowSearch(false);
                setSearchQuery('');
              }}
              className={`p-2 rounded-xl transition-colors mx-1 ${
                isNightMode ? 'text-white hover:text-zinc-200 hover:bg-zinc-800' : 'text-white hover:bg-white/20'
              }`}
              title="Chiudi ricerca"
              aria-label="Chiudi ricerca"
            >
              <X size={18} className="text-white" />
            </button>
          </div>
        )}

        {/* ===================== RIGA DELLE ICONE AZIONE (SPOSTATE SOTTO) ===================== */}
        <div className={`px-3 sm:px-6 py-2.5 sm:py-3.5 overflow-x-auto no-scrollbar select-none border-b ${
          isNightMode ? 'bg-black border-zinc-800' : 'bg-[#1E8C86] border-teal-700/40'
        }`}>
          <div className="max-w-4xl mx-auto flex items-center justify-between gap-2 sm:gap-3.5 md:gap-4">
            {/* 1. Passa a Leggi libro (Audio Voce AI) */}
            <button
              type="button"
              onClick={() => onSwitchToReader(book)}
              className={`flex-1 min-w-[66px] sm:min-w-0 sm:flex-none min-h-[50px] flex flex-col sm:flex-row items-center justify-center gap-1.5 sm:gap-2 py-2 sm:py-2.5 px-2.5 sm:px-3.5 rounded-xl border transition-all active:scale-95 group focus-visible:outline-none focus-visible:ring-2 ${
                isNightMode
                  ? 'border-zinc-800 hover:border-zinc-700 bg-zinc-900 hover:bg-zinc-800 text-white focus-visible:ring-[#2BA8A2]'
                  : 'border-none bg-[#2BA8A2] hover:bg-[#3CC4BD] text-white shadow-xs focus-visible:ring-[#FFD23F]'
              }`}
              title="Passa al lettore eBook con riconoscimento testo e voce AI"
              aria-label="Leggi libro con riconoscimento testo e voce AI"
            >
              <BookOpen size={18} className="text-white shrink-0 m-0.5 group-hover:scale-105 transition-transform" />
              <span className="text-[11px] sm:text-xs font-bold text-white tracking-tight whitespace-nowrap">
                Leggi libro
              </span>
            </button>

            {/* 2. Pulsante Pieno Schermo */}
            <button
              type="button"
              onClick={handleToggleFullscreen}
              className={`flex-1 min-w-[66px] sm:min-w-0 sm:flex-none min-h-[50px] flex flex-col sm:flex-row items-center justify-center gap-1.5 sm:gap-2 py-2 sm:py-2.5 px-2.5 sm:px-3.5 rounded-xl border transition-all active:scale-95 group focus-visible:outline-none focus-visible:ring-2 ${
                isFullscreen
                  ? 'bg-[#FFD23F] text-slate-950 border-[#E6B800] font-black shadow-accent-glow focus-visible:ring-[#FFD23F]'
                  : isNightMode
                    ? 'bg-zinc-900 hover:bg-zinc-800 border-zinc-800 hover:border-zinc-700 text-white focus-visible:ring-[#2BA8A2]'
                    : 'bg-[#2BA8A2] hover:bg-[#3CC4BD] border-none text-white shadow-xs focus-visible:ring-[#FFD23F]'
              }`}
              title={
                isFullscreen
                  ? 'Pieno schermo attivo: tocca per ridurre la visualizzazione'
                  : 'Attiva visualizzazione a pieno schermo'
              }
              aria-label={isFullscreen ? 'Riduci da pieno schermo' : 'Attiva pieno schermo'}
              aria-pressed={isFullscreen}
            >
              {isFullscreen ? (
                <Minimize2 size={18} className="text-slate-950 shrink-0 m-0.5 group-hover:scale-105 transition-transform" />
              ) : (
                <Maximize2 size={18} className="text-white shrink-0 m-0.5 group-hover:scale-105 transition-transform" />
              )}
              <span className="text-[11px] sm:text-xs font-bold tracking-tight whitespace-nowrap">
                {isFullscreen ? 'A Pieno Schermo' : 'Pieno Schermo'}
              </span>
            </button>

            {/* 3. Modalità visualizzazione: Continuo vs Singola */}
            <button
              type="button"
              onClick={() => setViewMode((prev) => (prev === 'continuous' ? 'single' : 'continuous'))}
              className={`flex-1 min-w-[66px] sm:min-w-0 sm:flex-none min-h-[50px] flex flex-col sm:flex-row items-center justify-center gap-1.5 sm:gap-2 py-2 sm:py-2.5 px-2.5 sm:px-3.5 rounded-xl border transition-all active:scale-95 group focus-visible:outline-none focus-visible:ring-2 ${
                isNightMode
                  ? 'border-zinc-800 hover:border-zinc-700 bg-zinc-900 hover:bg-zinc-800 text-white focus-visible:ring-[#2BA8A2]'
                  : 'border-none bg-[#2BA8A2] hover:bg-[#3CC4BD] text-white shadow-xs focus-visible:ring-[#FFD23F]'
              }`}
              title={viewMode === 'continuous' ? 'Modalità: Scorrimento continuo (tocca per pagina singola)' : 'Modalità: Pagina singola (tocca per continuo)'}
              aria-label="Cambia visualizzazione pagine"
            >
              <Layers size={18} className="text-white shrink-0 m-0.5 group-hover:scale-105 transition-transform" />
              <span className="text-[11px] sm:text-xs font-bold text-white tracking-tight whitespace-nowrap">
                {viewMode === 'continuous' ? 'Continuo' : 'Pag. singola'}
              </span>
            </button>

            {/* 4. Modalità Notte Toggle per tutto il libro (Stile Adobe) */}
            <button
              type="button"
              onClick={handleToggleNightMode}
              className={`flex-1 min-w-[66px] sm:min-w-0 sm:flex-none min-h-[50px] flex flex-col sm:flex-row items-center justify-center gap-1.5 sm:gap-2 py-2 sm:py-2.5 px-2.5 sm:px-3.5 rounded-xl border transition-all active:scale-95 group focus-visible:outline-none focus-visible:ring-2 ${
                isNightMode
                  ? 'bg-[#FFD23F] text-slate-950 border-[#E6B800] font-black shadow-accent-glow focus-visible:ring-[#FFD23F]'
                  : 'bg-[#2BA8A2] hover:bg-[#3CC4BD] border-none text-white shadow-xs focus-visible:ring-[#FFD23F]'
              }`}
              title={
                isNightMode
                  ? 'Modalità notte Adobe attiva in tutto il libro (incluse scansioni e foto)'
                  : 'Attiva modalità notte Adobe in tutto il libro (anche per foto e scansioni)'
              }
              aria-label={isNightMode ? 'Disattiva modalità notte' : 'Attiva modalità notte in tutto il libro'}
              aria-pressed={isNightMode}
            >
              {isNightMode ? (
                <Moon size={18} className="fill-slate-950 text-slate-950 shrink-0 m-0.5 group-hover:scale-105 transition-transform" />
              ) : (
                <Moon size={18} className="text-white shrink-0 m-0.5 group-hover:scale-105 transition-transform" />
              )}
              <span className="text-[11px] sm:text-xs font-bold tracking-tight whitespace-nowrap">
                {isNightMode ? 'Notte (Adobe)' : 'Mod. Notte'}
              </span>
            </button>

            {/* 4b. Controllo rapido Smart Invert / Inversione Totale (visibile in modalità notte attiva) */}
            {isNightMode && (
              <button
                type="button"
                onClick={handleToggleFilterMode}
                className={`min-w-[70px] sm:min-w-0 sm:flex-none min-h-[50px] flex flex-col sm:flex-row items-center justify-center gap-1.5 sm:gap-2 py-2 sm:py-2.5 px-2.5 sm:px-3.5 rounded-xl border transition-all active:scale-95 group focus-visible:outline-none focus-visible:ring-2 cursor-pointer ${
                  pdfFilterMode === 'smart-invert'
                    ? 'border-[#FFD23F]/60 bg-zinc-900 text-[#FFD23F] hover:bg-zinc-800 shadow-xs'
                    : 'border-zinc-700 bg-zinc-800 text-zinc-300 hover:text-white hover:bg-zinc-700'
                }`}
                title={
                  pdfFilterMode === 'smart-invert'
                    ? 'Smart Invert attivo: le foto e immagini mantengono i loro colori naturali. Tocca per inversione totale.'
                    : 'Inversione totale attiva: tocca per attivare Smart Invert con foto a colori naturali.'
                }
                aria-label="Filtro Smart Invert PDF"
              >
                {pdfFilterMode === 'smart-invert' ? (
                  <Sparkles size={18} className="text-[#FFD23F] shrink-0 m-0.5 group-hover:scale-110 transition-transform" />
                ) : (
                  <Sliders size={18} className="text-white shrink-0 m-0.5 group-hover:scale-105 transition-transform" />
                )}
                <span className="text-[11px] sm:text-xs font-bold tracking-tight whitespace-nowrap">
                  {pdfFilterMode === 'smart-invert' ? 'Smart Invert' : 'Inverti Tutto'}
                </span>
              </button>
            )}

            {/* 5. Cerca nel PDF */}
            <button
              type="button"
              onClick={() => setShowSearch((prev) => !prev)}
              aria-label="Cerca testo nel PDF"
              className={`flex-1 min-w-[66px] sm:min-w-0 sm:flex-none min-h-[50px] flex flex-col sm:flex-row items-center justify-center gap-1.5 sm:gap-2 py-2 sm:py-2.5 px-2.5 sm:px-3.5 rounded-xl border transition-all active:scale-95 group focus-visible:outline-none focus-visible:ring-2 ${
                showSearch
                  ? 'bg-[#FFD23F] text-slate-950 border-[#E6B800] font-black shadow-accent-glow focus-visible:ring-[#FFD23F]'
                  : isNightMode
                    ? 'bg-zinc-900 hover:bg-zinc-800 border-zinc-800 hover:border-zinc-700 text-white focus-visible:ring-[#2BA8A2]'
                    : 'bg-[#2BA8A2] hover:bg-[#3CC4BD] border-none text-white shadow-xs focus-visible:ring-[#FFD23F]'
              }`}
              title="Cerca nel testo"
            >
              <Search size={18} className={`shrink-0 m-0.5 group-hover:scale-105 transition-transform ${showSearch ? 'text-slate-950' : 'text-white'}`} />
              <span className="text-[11px] sm:text-xs font-bold tracking-tight whitespace-nowrap">
                Cerca
              </span>
            </button>

            {/* 6. Segnalibri con contatore badge */}
            <button
              type="button"
              onClick={() => setShowBookmarksModal(true)}
              className={`flex-1 min-w-[66px] sm:min-w-0 sm:flex-none min-h-[50px] flex flex-col sm:flex-row items-center justify-center gap-1.5 sm:gap-2 py-2 sm:py-2.5 px-2.5 sm:px-3.5 rounded-xl border transition-all active:scale-95 group focus-visible:outline-none focus-visible:ring-2 ${
                bookmarks.length > 0
                  ? isNightMode
                    ? 'border-zinc-700 bg-zinc-800 hover:bg-zinc-750 text-white focus-visible:ring-[#2BA8A2]'
                    : 'border-none bg-[#3CC4BD] hover:bg-[#2BA8A2] text-white shadow-xs focus-visible:ring-[#FFD23F]'
                  : isNightMode
                    ? 'border-zinc-800 hover:border-zinc-700 bg-zinc-900 hover:bg-zinc-800 text-white focus-visible:ring-[#2BA8A2]'
                    : 'border-none bg-[#2BA8A2] hover:bg-[#3CC4BD] text-white shadow-xs focus-visible:ring-[#FFD23F]'
              }`}
              aria-label={`Lista rapida segnalibri. ${bookmarks.length} salvati.`}
              title="Lista Segnalibri"
            >
              <div className="relative inline-flex items-center justify-center m-0.5">
                <BookmarkCheck
                  size={18}
                  className={`text-white shrink-0 group-hover:scale-105 transition-transform ${
                    isCurrentPageBookmarked ? 'fill-[#FFD23F] text-[#FFD23F]' : ''
                  }`}
                />
                {bookmarks.length > 0 && (
                  <span className="absolute -top-1.5 -right-2 bg-[#FFD23F] text-slate-950 font-black text-[9px] min-w-[15px] h-3.5 px-0.5 rounded-full flex items-center justify-center border-none shadow-xs">
                    {bookmarks.length}
                  </span>
                )}
              </div>
              <span className="text-[11px] sm:text-xs font-bold text-white tracking-tight whitespace-nowrap">
                Segnalibri
              </span>
            </button>

            {/* 7. Zoom Controls (Riduci / Ingrandisci / Percentuale) */}
            <div className={`flex-1 min-w-[80px] sm:min-w-0 sm:flex-none min-h-[50px] flex items-center justify-center gap-1 sm:gap-2 py-1.5 px-2.5 sm:px-3 rounded-xl border text-white ${
              isNightMode ? 'border-zinc-800 bg-zinc-900' : 'border-none bg-[#2BA8A2] shadow-xs'
            }`}>
              <button
                type="button"
                onClick={() => handleZoom(-15)}
                className="w-8 h-8 flex items-center justify-center text-white hover:bg-white/20 rounded-lg transition-colors active:scale-90 m-0.5"
                title="Riduci zoom"
                aria-label="Riduci zoom"
              >
                <ZoomOut size={16} className="text-white" />
              </button>
              <button
                type="button"
                onClick={handleResetZoom}
                className="px-1.5 text-[11px] sm:text-xs font-bold text-white hover:underline whitespace-nowrap"
                title="Reimposta zoom 100%"
              >
                {zoomLevel}%
              </button>
              <button
                type="button"
                onClick={() => handleZoom(15)}
                className="w-8 h-8 flex items-center justify-center text-white hover:bg-white/20 rounded-lg transition-colors active:scale-90 m-0.5"
                title="Aumenta zoom"
                aria-label="Aumenta zoom"
              >
                <ZoomIn size={16} className="text-white" />
              </button>
            </div>

            {/* 8. Stampa o Salva PDF */}
            <button
              type="button"
              onClick={handlePrintPdf}
              className={`flex-1 min-w-[66px] sm:min-w-0 sm:flex-none min-h-[50px] flex flex-col sm:flex-row items-center justify-center gap-1.5 sm:gap-2 py-2 sm:py-2.5 px-2.5 sm:px-3.5 rounded-xl border transition-all active:scale-95 group focus-visible:outline-none focus-visible:ring-2 ${
                isNightMode
                  ? 'border-zinc-800 hover:border-zinc-700 bg-zinc-900 hover:bg-zinc-800 text-white focus-visible:ring-[#2BA8A2]'
                  : 'border-none bg-[#2BA8A2] hover:bg-[#3CC4BD] text-white shadow-xs focus-visible:ring-[#FFD23F]'
              }`}
              title="Stampa o Salva documento in PDF"
              aria-label="Stampa o Salva PDF"
            >
              <Printer size={18} className="text-white shrink-0 m-0.5 group-hover:scale-105 transition-transform" />
              <span className="text-[11px] sm:text-xs font-bold text-white tracking-tight whitespace-nowrap">
                Stampa
              </span>
            </button>
          </div>
        </div>

        {/* ===================== RIGA NAVIGAZIONE PAGINE ===================== */}
        <div className="px-4 sm:px-6 py-2.5 sm:py-3.5 flex items-center justify-between gap-3 sm:gap-4">
          {/* Previous page button */}
          <button
            type="button"
            disabled={currentPage <= 0}
            onClick={() => scrollToPage(currentPage - 1)}
            className={`min-h-[44px] px-3.5 sm:px-4.5 rounded-xl disabled:opacity-40 disabled:pointer-events-none font-bold text-xs flex items-center gap-2 transition-all active:scale-95 ${
              isNightMode
                ? 'bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-white'
                : 'bg-[#2BA8A2] hover:bg-[#3CC4BD] text-white border-none shadow-xs'
            }`}
            aria-label="Pagina precedente"
          >
            <ChevronLeft size={19} className="text-white shrink-0 m-0.5" />
            <span className="hidden sm:inline">Precedente</span>
          </button>

          {/* Page selector and quick jump */}
          <div className="flex items-center gap-2.5 text-xs font-bold text-white">
            <span>Pagina</span>
            <select
              value={currentPage}
              onChange={(e) => scrollToPage(Number(e.target.value))}
              className={`rounded-lg px-3 py-1.5 text-xs font-bold focus:outline-none cursor-pointer ${
                isNightMode
                  ? 'bg-zinc-900 border border-zinc-700 text-white focus:border-[#2BA8A2]'
                  : 'bg-[#FFF8E7] border border-[#2BA8A2]/30 text-slate-900 shadow-xs focus:ring-2 focus:ring-[#FFD23F]'
              }`}
              aria-label="Seleziona pagina del PDF"
            >
              {Array.from({ length: totalPages }).map((_, idx) => (
                <option key={idx} value={idx}>
                  {idx + 1}
                </option>
              ))}
            </select>
            <span className="text-white/80">di {totalPages}</span>
          </div>

          {/* Copy current page text & Next button */}
          <div className="flex items-center gap-2 sm:gap-3">
            <button
              type="button"
              onClick={handleCopyCurrentPage}
              className={`hidden sm:flex min-h-[44px] px-3.5 rounded-xl font-bold text-xs items-center gap-2 transition-all ${
                isNightMode
                  ? 'bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-zinc-300 hover:text-white'
                  : 'bg-[#2BA8A2] hover:bg-[#3CC4BD] text-white border-none shadow-xs'
              }`}
              title="Copia testo della pagina"
            >
              {isCopied ? <Check size={17} className="text-[#FFD23F] shrink-0 m-0.5" /> : <Copy size={17} className="text-white shrink-0 m-0.5" />}
              <span>{isCopied ? 'Copiato!' : 'Copia'}</span>
            </button>

            <button
              type="button"
              disabled={currentPage >= totalPages - 1}
              onClick={() => scrollToPage(currentPage + 1)}
              className={`min-h-[44px] px-3.5 sm:px-4.5 rounded-xl disabled:opacity-40 disabled:pointer-events-none font-bold text-xs flex items-center gap-2 transition-all active:scale-95 ${
                isNightMode
                  ? 'bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-white'
                  : 'bg-[#2BA8A2] hover:bg-[#3CC4BD] text-white border-none shadow-xs'
              }`}
              aria-label="Pagina successiva"
            >
              <span className="hidden sm:inline">Successiva</span>
              <ChevronRight size={19} className="text-white shrink-0 m-0.5" />
            </button>
          </div>
        </div>
      </footer>
      )}

      {/* ===================== FLOATING BAR IN PIENO SCHERMO (MINIMALE E NON INVASIVA) ===================== */}
      {isFullscreen && (
        <aside
          role="toolbar"
          aria-label="Controlli rapidi a pieno schermo"
          className="fixed bottom-4 left-1/2 -translate-x-1/2 z-30 flex items-center gap-2 animate-fade-in print:hidden max-w-[92vw]"
        >
          <div className="bg-black/85 backdrop-blur-md text-white border border-zinc-700/80 rounded-full px-3 py-1.5 shadow-2xl flex items-center gap-2 sm:gap-3 text-xs select-none">
            {viewMode === 'single' && (
              <button
                type="button"
                disabled={currentPage <= 0}
                onClick={() => scrollToPage(currentPage - 1)}
                className="w-7 h-7 rounded-full bg-zinc-800 hover:bg-zinc-700 disabled:opacity-30 disabled:pointer-events-none flex items-center justify-center text-white transition-all active:scale-90 cursor-pointer"
                aria-label="Pagina precedente"
                title="Pagina precedente"
              >
                <ChevronLeft size={16} />
              </button>
            )}

            <span className="font-bold text-white/90 text-xs px-1 whitespace-nowrap">
              Pagina {currentPage + 1} di {totalPages}
            </span>

            {viewMode === 'single' && (
              <button
                type="button"
                disabled={currentPage >= totalPages - 1}
                onClick={() => scrollToPage(currentPage + 1)}
                className="w-7 h-7 rounded-full bg-zinc-800 hover:bg-zinc-700 disabled:opacity-30 disabled:pointer-events-none flex items-center justify-center text-white transition-all active:scale-90 cursor-pointer"
                aria-label="Pagina successiva"
                title="Pagina successiva"
              >
                <ChevronRight size={16} />
              </button>
            )}

            <div className="w-px h-4 bg-zinc-700" />

            {/* Pulsante per mostrare i controlli in basso */}
            <button
              type="button"
              onClick={() => handleToggleFullscreen()}
              className="bg-[#FFD23F] hover:bg-[#FFE47A] active:scale-95 text-slate-950 font-black text-[11px] px-2.5 py-1 rounded-full flex items-center gap-1.5 transition-all shadow-accent-glow cursor-pointer whitespace-nowrap"
              title="Mostra controlli e strumenti in basso"
              aria-label="Mostra controlli in basso"
            >
              <Sliders size={13} className="text-slate-950 stroke-[2.5]" />
              <span>Mostra controlli</span>
            </button>
          </div>
        </aside>
      )}

      {/* ===================== MODAL: SEGNALIBRI ===================== */}
      <BookmarksModal
        isOpen={showBookmarksModal}
        onClose={() => setShowBookmarksModal(false)}
        book={book}
        currentPage={currentPage}
        bookmarks={bookmarks}
        onSelectPage={(pageIdx) => scrollToPage(pageIdx)}
        onAddBookmark={(pageIdx, note) => handleAddBookmark(pageIdx, note)}
        onRemoveBookmark={(bmId) => handleRemoveBookmark(bmId)}
        onUpdateBookmarkNote={(bmId, note) => handleUpdateBookmarkNote(bmId, note)}
      />
    </div>
  );
};
