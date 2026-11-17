import React, { useState, useEffect, useRef } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Play,
  Pause,
  SkipBack,
  SkipForward,
  RotateCcw,
  RotateCw,
  Sparkles,
  Volume2,
  Type,
  List,
  Moon,
  Gauge,
  X,
  Check,
  Clock,
  BookOpen,
  FileText,
  Camera,
  Loader2,
  ClipboardPaste,
  Bookmark as BookmarkIcon,
  BookmarkCheck,
  Headphones,
  ScanText,
  Download,
  ChevronRight,
} from 'lucide-react';
import { Book, TtsSettings, Bookmark } from '../types';
import { ttsService } from '../services/ttsService';
import { fileParser } from '../services/fileParser';
import { storageService } from '../services/storageService';
import { BookmarksModal } from './BookmarksModal';
import { AudioExportModal } from './AudioExportModal';

interface ReaderViewProps {
  book: Book;
  settings: TtsSettings;
  onBack: () => void;
  onPageChange: (pageIndex: number) => void;
  onUpdateContent: (pages: string[]) => void;
  onUpdateSettings?: (settings: TtsSettings) => void;
  onSwitchToPdf?: (book: Book) => void;
  onTriggerOcr?: (book: Book) => void;
}

type KindleTheme = 'black-white' | 'dark' | 'white' | 'cream-black' | 'black-yellow' | 'sepia' | 'paperwhite';
type SleepTimerOption = 'off' | '15' | '30' | '45' | 'end-of-page';

export const ReaderView: React.FC<ReaderViewProps> = ({
  book,
  settings,
  onBack,
  onPageChange,
  onUpdateContent,
  onUpdateSettings,
  onSwitchToPdf,
  onTriggerOcr,
}) => {
  const [currentPage, setCurrentPage] = useState(book.currentPage || 0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isEnhancing, setIsEnhancing] = useState(false);
  const [enhanceNotice, setEnhanceNotice] = useState<string | null>(null);

  // Kindle Display Settings (synced with settings.highContrastMode)
  const getInitialTheme = (): KindleTheme => {
    if (settings?.highContrastMode) {
      if (settings.highContrastMode === 'dark' || settings.highContrastMode === 'black-white') return 'dark';
      if (settings.highContrastMode === 'cream-black') return 'cream-black';
      if (settings.highContrastMode === 'sepia') return 'sepia';
      if (settings.highContrastMode === 'paperwhite') return 'paperwhite';
      if (settings.highContrastMode === 'white') return 'white';
    }
    return 'white';
  };

  const [kindleTheme, setKindleTheme] = useState<KindleTheme>(getInitialTheme);

  useEffect(() => {
    if (settings?.highContrastMode) {
      if (settings.highContrastMode === 'dark' || settings.highContrastMode === 'black-white') setKindleTheme('dark');
      else if (settings.highContrastMode === 'cream-black') setKindleTheme('cream-black');
      else if (settings.highContrastMode === 'sepia') setKindleTheme('sepia');
      else if (settings.highContrastMode === 'paperwhite') setKindleTheme('paperwhite');
      else if (settings.highContrastMode === 'white') setKindleTheme('white');
    }
  }, [settings?.highContrastMode]);
  const [fontSize, setFontSize] = useState<'normal' | 'large' | 'huge'>(settings.fontSize || 'normal');
  const [lineHeight, setLineHeight] = useState<'normal' | 'relaxed' | 'loose'>('relaxed');

  // Kindle Audio Menus
  const [showTocModal, setShowTocModal] = useState(false);
  const [showDisplayModal, setShowDisplayModal] = useState(false);
  const [showSpeedModal, setShowSpeedModal] = useState(false);
  const [showSleepModal, setShowSleepModal] = useState(false);
  const [showVoiceModal, setShowVoiceModal] = useState(false);
  const [showPasteModal, setShowPasteModal] = useState(false);
  const [showBookmarksModal, setShowBookmarksModal] = useState(false);
  const [showAudioExportModal, setShowAudioExportModal] = useState(false);
  const [pasteInputText, setPasteInputText] = useState('');
  const [pasteModalNotice, setPasteModalNotice] = useState<string | null>(null);
  const [previewVoiceUri, setPreviewVoiceUri] = useState<string | null>(null);
  const [isLoadingAudio, setIsLoadingAudio] = useState(false);

  // Real-time word-by-word reading progress & highlighting
  const [readingWordIndex, setReadingWordIndex] = useState<number>(-1);
  const [readingProgressRatio, setReadingProgressRatio] = useState<number>(0);
  const activeWordSpanRef = useRef<HTMLSpanElement | null>(null);

  // Auto-scroll to keep active reading word in viewport
  useEffect(() => {
    if (isPlaying && activeWordSpanRef.current) {
      activeWordSpanRef.current.scrollIntoView({
        behavior: 'smooth',
        block: 'nearest',
        inline: 'nearest',
      });
    }
  }, [readingWordIndex, isPlaying]);

  // Active reading time tracking per book
  useEffect(() => {
    const interval = setInterval(() => {
      storageService.recordBookReadingTime(book.book_id, 10, currentPage);
    }, 10000);

    return () => {
      clearInterval(interval);
      storageService.recordBookReadingTime(book.book_id, 5, currentPage);
    };
  }, [book.book_id, currentPage]);

  // Bookmarks
  const [bookmarks, setBookmarks] = useState<Bookmark[]>(() =>
    storageService.getBookmarks(book.book_id)
  );

  useEffect(() => {
    setBookmarks(storageService.getBookmarks(book.book_id));
  }, [book.book_id]);

  const isCurrentPageBookmarked = bookmarks.some((b) => b.pageIndex === currentPage);

  const handleToggleBookmark = (pageIdx: number = currentPage, note?: string) => {
    const text = sanitizedPages[pageIdx] || `Pagina ${pageIdx + 1}`;
    const res = storageService.toggleBookmark(book.book_id, pageIdx, text, note);
    setBookmarks(res.bookmarks);
    if (res.isBookmarked) {
      setEnhanceNotice(`Segnalibro salvato per Pagina ${pageIdx + 1}`);
    } else {
      setEnhanceNotice(`Segnalibro rimosso da Pagina ${pageIdx + 1}`);
    }
    setTimeout(() => setEnhanceNotice(null), 3000);
  };

  const handleAddBookmark = (pageIdx: number, note?: string) => {
    const text = sanitizedPages[pageIdx] || `Pagina ${pageIdx + 1}`;
    const updated = storageService.addBookmark(book.book_id, pageIdx, text, note);
    setBookmarks(updated);
    setEnhanceNotice(`Segnalibro salvato per Pagina ${pageIdx + 1}`);
    setTimeout(() => setEnhanceNotice(null), 3000);
  };

  const handleRemoveBookmark = (bmId: string) => {
    const updated = storageService.removeBookmark(book.book_id, bmId);
    setBookmarks(updated);
    setEnhanceNotice('Segnalibro eliminato.');
    setTimeout(() => setEnhanceNotice(null), 3000);
  };

  const handleUpdateBookmarkNote = (bmId: string, note: string) => {
    const current = storageService.getBookmarks(book.book_id);
    const updated = current.map((b) => (b.id === bmId ? { ...b, note: note || undefined } : b));
    storageService.saveBookmarks(book.book_id, updated);
    setBookmarks(updated);
    setEnhanceNotice('Nota del segnalibro aggiornata.');
    setTimeout(() => setEnhanceNotice(null), 3000);
  };

  // Sleep Timer
  const [sleepTimerOption, setSleepTimerOption] = useState<SleepTimerOption>('off');
  const [sleepSecondsLeft, setSleepSecondsLeft] = useState<number | null>(null);

  // View mode: 'full' (all book content continuously) or 'page' (single page)
  const [viewMode, setViewMode] = useState<'full' | 'page'>('full');
  const pageRefs = useRef<(HTMLElement | null)[]>([]);
  const isProgrammaticScroll = useRef(false);

  const scrollRef = useRef<HTMLDivElement>(null);
  const sanitizedPages = React.useMemo(() => {
    return (book.pages || []).map((p) => fileParser.cleanCorruptedText(p));
  }, [book.pages]);
  const totalPages = sanitizedPages.length || 1;
  const currentText = sanitizedPages[currentPage] || '(Nessun testo presente in questa pagina.)';

  const onPageChangeRef = useRef(onPageChange);
  useEffect(() => {
    onPageChangeRef.current = onPageChange;
  }, [onPageChange]);

  // Scroll visibility sync on mount
  useEffect(() => {
    const timer = setTimeout(() => {
      if (currentPage > 0) {
        isProgrammaticScroll.current = true;
        if (viewMode === 'full') {
          pageRefs.current[currentPage]?.scrollIntoView({ block: 'start', behavior: 'smooth' });
        } else {
          scrollRef.current?.scrollTo({ top: 0, behavior: 'auto' });
        }
        setTimeout(() => {
          isProgrammaticScroll.current = false;
        }, 600);
      } else {
        scrollRef.current?.scrollTo({ top: 0, behavior: 'auto' });
      }
    }, 250);
    return () => clearTimeout(timer);
  }, [book.book_id]);

  const changePage = (newIdx: number, autoPlay: boolean = false) => {
    const validIdx = Math.max(0, Math.min(totalPages - 1, newIdx));
    setCurrentPage(validIdx);
    onPageChangeRef.current(validIdx);
    setReadingWordIndex(-1);
    setReadingProgressRatio(0);

    isProgrammaticScroll.current = true;
    if (viewMode === 'page') {
      scrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
    } else {
      pageRefs.current[validIdx]?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }

    setTimeout(() => {
      isProgrammaticScroll.current = false;
    }, 800);

    if (autoPlay) {
      setTimeout(() => {
        const textToRead = sanitizedPages[validIdx] || '';
        if (textToRead.trim()) {
          setIsPlaying(true);
          setReadingWordIndex(0);
          setReadingProgressRatio(0);
          ttsService
            .speak(textToRead, settings, (e, payload) => {
              if (e === 'progress' && payload) {
                setReadingWordIndex(payload.wordIndex);
                setReadingProgressRatio(payload.progressRatio);
              } else if (e === 'end') {
                handleSpeechEnd();
              } else if (e === 'error') {
                setIsPlaying(false);
                setReadingWordIndex(-1);
                setReadingProgressRatio(0);
              }
            })
            .catch(() => {
              setIsPlaying(false);
              setReadingWordIndex(-1);
              setReadingProgressRatio(0);
            });
        }
      }, 200);
    }
  };

  const handleScroll = (e: React.UIEvent<HTMLDivElement>) => {
    if (viewMode !== 'full' || isProgrammaticScroll.current || pageRefs.current.length === 0) return;

    const container = e.currentTarget;
    const containerTop = container.getBoundingClientRect().top;

    let closestIndex = currentPage;
    let minDistance = Infinity;

    pageRefs.current.forEach((el, index) => {
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const distance = Math.abs(rect.top - containerTop);
      if (distance < minDistance) {
        minDistance = distance;
        closestIndex = index;
      }
    });

    if (closestIndex !== currentPage) {
      setCurrentPage(closestIndex);
      onPageChangeRef.current(closestIndex);
    }
  };

  // Sleep timer countdown ticker
  useEffect(() => {
    if (sleepTimerOption === 'off' || sleepTimerOption === 'end-of-page') {
      setSleepSecondsLeft(null);
      return;
    }

    const interval = setInterval(() => {
      setSleepSecondsLeft((prev) => {
        if (prev === null || prev <= 1) {
          // Timer expired!
          ttsService.stop();
          setIsPlaying(false);
          setSleepTimerOption('off');
          setEnhanceNotice('Timer di spegnimento terminato: lettura messa in pausa.');
          setTimeout(() => setEnhanceNotice(null), 4000);
          return null;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(interval);
  }, [sleepTimerOption]);

  const setSleepTimer = (option: SleepTimerOption) => {
    setSleepTimerOption(option);
    setShowSleepModal(false);

    if (option === 'off') {
      setSleepSecondsLeft(null);
    } else if (option === 'end-of-page') {
      setSleepSecondsLeft(null);
      setEnhanceNotice('La lettura si fermerà al termine di questa pagina.');
      setTimeout(() => setEnhanceNotice(null), 3000);
    } else {
      const minutes = parseInt(option, 10);
      setSleepSecondsLeft(minutes * 60);
      setEnhanceNotice(`Timer di spegnimento impostato a ${minutes} minuti.`);
      setTimeout(() => setEnhanceNotice(null), 3000);
    }
  };

  // Clean up speech when component unmounts
  useEffect(() => {
    return () => {
      ttsService.stop();
    };
  }, []);

  const handleSpeechEnd = () => {
    setIsPlaying(false);
    setIsLoadingAudio(false);
    setReadingWordIndex(-1);
    setReadingProgressRatio(0);

    // If sleep timer is set to end of page, stop here!
    if (sleepTimerOption === 'end-of-page') {
      setSleepTimerOption('off');
      setEnhanceNotice('Pagina completata: timer di spegnimento attivato.');
      setTimeout(() => setEnhanceNotice(null), 3000);
      return;
    }

    // Auto-advance to next page if enabled
    if (settings.autoAdvance && currentPage < totalPages - 1) {
      changePage(currentPage + 1, true);
    }
  };

  const handleTogglePlay = () => {
    if (isPlaying || isLoadingAudio) {
      ttsService.stop();
      setIsPlaying(false);
      setIsLoadingAudio(false);
      setReadingWordIndex(-1);
      setReadingProgressRatio(0);
      return;
    }

    setIsLoadingAudio(true);
    setReadingWordIndex(0);
    setReadingProgressRatio(0);
    ttsService
      .speak(currentText, settings, (event, payload) => {
        if (event === 'start') {
          setIsLoadingAudio(false);
          setIsPlaying(true);
          setReadingWordIndex(0);
          setReadingProgressRatio(0);
        } else if (event === 'progress' && payload) {
          setReadingWordIndex(payload.wordIndex);
          setReadingProgressRatio(payload.progressRatio);
        } else if (event === 'end') {
          setIsLoadingAudio(false);
          setIsPlaying(false);
          setReadingWordIndex(-1);
          setReadingProgressRatio(0);
          handleSpeechEnd();
        } else if (event === 'error') {
          setIsLoadingAudio(false);
          setIsPlaying(false);
          setReadingWordIndex(-1);
          setReadingProgressRatio(0);
          console.warn('TTS error', payload);
        }
      })
      .catch((err) => {
        setIsLoadingAudio(false);
        setIsPlaying(false);
        setReadingWordIndex(-1);
        setReadingProgressRatio(0);
        if (err?.name !== 'AbortError') {
          console.warn('Errore esecuzione speak:', err);
        }
      });
  };

  // Play from a specific word tapped directly on the page
  const handlePlayFromWord = (targetWordIndex: number, pageIndex: number = currentPage) => {
    if (pageIndex !== currentPage) {
      changePage(pageIndex);
    }
    const text = sanitizedPages[pageIndex] || '';
    if (!text.trim()) return;

    let charOffset = 0;
    let wordCount = 0;
    const parts = text.split(/(\s+)/);
    for (const part of parts) {
      const isWord = !/^\s+$/.test(part) && part.length > 0;
      if (isWord) {
        if (wordCount === targetWordIndex) break;
        wordCount++;
      }
      charOffset += part.length;
    }

    const slicedText = text.slice(charOffset);
    ttsService.stop();
    setIsLoadingAudio(true);
    setReadingWordIndex(targetWordIndex);
    const words = text.split(/\s+/).filter(Boolean);
    const totalWords = words.length;

    ttsService
      .speak(slicedText, settings, (event, payload) => {
        if (event === 'start') {
          setIsLoadingAudio(false);
          setIsPlaying(true);
          setReadingWordIndex(targetWordIndex);
        } else if (event === 'progress' && payload) {
          const currentGlobalWord = targetWordIndex + payload.wordIndex;
          setReadingWordIndex(currentGlobalWord);
          setReadingProgressRatio(totalWords > 0 ? Math.min(1, currentGlobalWord / totalWords) : 0);
        } else if (event === 'end') {
          setIsLoadingAudio(false);
          setIsPlaying(false);
          setReadingWordIndex(-1);
          setReadingProgressRatio(0);
          handleSpeechEnd();
        } else if (event === 'error') {
          setIsLoadingAudio(false);
          setIsPlaying(false);
          setReadingWordIndex(-1);
          setReadingProgressRatio(0);
        }
      })
      .catch(() => {
        setIsLoadingAudio(false);
        setIsPlaying(false);
        setReadingWordIndex(-1);
        setReadingProgressRatio(0);
      });
  };

  // Kindle 30s Rewind: restarts current page or goes back to prev page
  const handleRewind30 = () => {
    ttsService.stop();
    setReadingWordIndex(-1);
    setReadingProgressRatio(0);
    if (currentPage > 0) {
      changePage(currentPage - 1, isPlaying);
    } else {
      changePage(0, isPlaying);
    }
  };

  // Kindle 30s Fast Forward: skips to next page
  const handleForward30 = () => {
    ttsService.stop();
    setReadingWordIndex(-1);
    setReadingProgressRatio(0);
    if (currentPage < totalPages - 1) {
      changePage(currentPage + 1, isPlaying);
    }
  };

  const handlePrevPage = () => {
    ttsService.stop();
    setIsPlaying(false);
    setReadingWordIndex(-1);
    setReadingProgressRatio(0);
    if (currentPage > 0) {
      changePage(currentPage - 1);
    }
  };

  const handleNextPage = () => {
    ttsService.stop();
    setIsPlaying(false);
    setReadingWordIndex(-1);
    setReadingProgressRatio(0);
    if (currentPage < totalPages - 1) {
      changePage(currentPage + 1);
    }
  };

  const handleSpeedChange = (newRate: number) => {
    const updated = { ...settings, rate: newRate };
    onUpdateSettings?.(updated);
    setShowSpeedModal(false);

    // If currently speaking, restart smoothly with new rate
    if (isPlaying) {
      ttsService.stop();
      setTimeout(() => {
        setIsPlaying(true);
        setReadingWordIndex(0);
        ttsService.speak(currentText, updated, (e, payload) => {
          if (e === 'progress' && payload) {
            setReadingWordIndex(payload.wordIndex);
            setReadingProgressRatio(payload.progressRatio);
          } else if (e === 'end') {
            handleSpeechEnd();
          } else if (e === 'error') {
            setIsPlaying(false);
            setReadingWordIndex(-1);
            setReadingProgressRatio(0);
          }
        });
      }, 150);
    }
  };

  const handleVoiceSelect = (voiceUri: string, voiceName: string) => {
    const updated = { ...settings, voiceUri, voiceName };
    onUpdateSettings?.(updated);
    setShowVoiceModal(false);

    if (isPlaying) {
      ttsService.stop();
      setTimeout(() => {
        setIsPlaying(true);
        setReadingWordIndex(0);
        ttsService.speak(currentText, updated, (e, payload) => {
          if (e === 'progress' && payload) {
            setReadingWordIndex(payload.wordIndex);
            setReadingProgressRatio(payload.progressRatio);
          } else if (e === 'end') {
            handleSpeechEnd();
          } else if (e === 'error') {
            setIsPlaying(false);
            setReadingWordIndex(-1);
            setReadingProgressRatio(0);
          }
        });
      }, 150);
    }
  };

  const handleEnhance = async () => {
    ttsService.stop();
    setIsPlaying(false);
    setIsEnhancing(true);
    setEnhanceNotice('Miglioramento del testo con Gemini AI in corso...');

    try {
      const pageToEnhance = sanitizedPages[currentPage];
      const res = await fetch('/api/ai/enhance', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: pageToEnhance }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data.text) {
          const newPages = [...book.pages];
          newPages[currentPage] = data.text;
          onUpdateContent(newPages);
          setIsEnhancing(false);
          setEnhanceNotice('Pagina migliorata e pulita con AI!');
          setTimeout(() => setEnhanceNotice(null), 3500);
          return;
        }
      }
    } catch (e) {
      console.warn('AI enhance fallback to local:', e);
    }

    const enhancedPages = book.pages.map((p) => fileParser.enhanceText(p));
    onUpdateContent(enhancedPages);
    setIsEnhancing(false);
    setEnhanceNotice('Testo migliorato e normalizzato!');
    setTimeout(() => setEnhanceNotice(null), 3000);
  };

  // Calculate estimated remaining reading time (words / 140wpm * rate)
  const wordsRemaining = sanitizedPages
    .slice(currentPage)
    .reduce((acc, p) => acc + p.split(/\s+/).length, 0);
  const remainingMinutes = Math.max(1, Math.round(wordsRemaining / (140 * settings.rate)));
  const progressPercent = Math.round(((currentPage + 1) / totalPages) * 100);

  // Theme styles (including Flip7 white default, cream, sepia, paperwhite, and dark modes)
  const themeClasses = {
    white: {
      bg: 'bg-[#EFF8F7] text-slate-800',
      card: 'bg-white border-[#2BA8A2]/25 text-slate-800 shadow-card',
      pageItemActive: 'border-[#2BA8A2] bg-[#E8F6F5] shadow-md ring-2 ring-[#2BA8A2]/30 text-slate-900',
      pageItemInactive: 'border-[#2BA8A2]/15 bg-white hover:border-[#2BA8A2]/40 shadow-xs text-slate-700',
      header: 'bg-[#1E8C86] border-[#1E8C86] text-white shadow-md backdrop-blur-md',
      player: 'bg-white border-t border-[#2BA8A2]/20 text-slate-800 shadow-card',
      sliderTrack: 'bg-[#E8F6F5]',
      accentText: 'text-[#1E8C86]',
      titleText: 'text-slate-900',
      metaText: 'text-slate-500',
      playBtn: 'bg-[#FFD23F] text-slate-950 border-2 border-[#E6B800] hover:bg-[#FFE47A] shadow-accent-glow',
      btnSecondary: 'bg-[#FFF8E7] border border-[#2BA8A2]/20 hover:border-[#2BA8A2] text-slate-800 shadow-xs',
      highlight: 'bg-[#FFD23F]/35 border-l-4 border-[#FFD23F] pl-3 py-1 my-2 rounded-r text-slate-900 font-medium',
    },
    'cream-black': {
      bg: 'bg-[#FFF8E7] text-amber-950',
      card: 'bg-white border-[#FFD23F]/40 text-amber-950 shadow-card',
      pageItemActive: 'border-[#FFD23F] bg-[#FFF8E7] shadow-md ring-2 ring-[#FFD23F]/30 text-amber-950',
      pageItemInactive: 'border-[#FFD23F]/20 bg-white hover:border-[#FFD23F]/50 shadow-xs text-amber-900',
      header: 'bg-[#1E8C86] border-[#1E8C86] text-white shadow-md backdrop-blur-md',
      player: 'bg-[#FFF8E7] border-t border-[#FFD23F]/30 text-amber-950 shadow-card',
      sliderTrack: 'bg-[#FFE47A]/30',
      accentText: 'text-[#1E8C86]',
      titleText: 'text-amber-950',
      metaText: 'text-amber-800',
      playBtn: 'bg-[#FFD23F] text-slate-950 border-2 border-[#E6B800] hover:bg-[#FFE47A] shadow-accent-glow',
      btnSecondary: 'bg-white border border-[#FFD23F]/40 hover:border-[#FFD23F] text-amber-950 shadow-xs',
      highlight: 'bg-[#FFD23F]/40 border-l-4 border-[#FFD23F] pl-3 py-1 my-2 rounded-r text-amber-950 font-medium',
    },
    paperwhite: {
      bg: 'bg-[#F9FBFA] text-slate-800',
      card: 'bg-white border-slate-200 text-slate-800 shadow-card',
      pageItemActive: 'border-[#2BA8A2] bg-[#E8F6F5] shadow-md ring-2 ring-[#2BA8A2]/30 text-slate-900',
      pageItemInactive: 'border-slate-200 bg-white hover:border-slate-300 shadow-xs text-slate-700',
      header: 'bg-[#1E8C86] border-[#1E8C86] text-white shadow-md backdrop-blur-md',
      player: 'bg-white border-t border-slate-200 text-slate-800 shadow-card',
      sliderTrack: 'bg-slate-100',
      accentText: 'text-[#1E8C86]',
      titleText: 'text-slate-900',
      metaText: 'text-slate-500',
      playBtn: 'bg-[#FFD23F] text-slate-950 border-2 border-[#E6B800] hover:bg-[#FFE47A] shadow-accent-glow',
      btnSecondary: 'bg-slate-50 border border-slate-200 hover:border-slate-400 text-slate-800 shadow-xs',
      highlight: 'bg-[#FFD23F]/30 border-l-4 border-[#FFD23F] pl-3 py-1 my-2 rounded-r text-slate-900 font-medium',
    },
    sepia: {
      bg: 'bg-[#FBF0D9] text-[#5F4B32]',
      card: 'bg-[#F4ECD8] border-[#E3D7BF] text-[#5F4B32] shadow-card',
      pageItemActive: 'border-[#B8860B] bg-[#EDE0C8] shadow-md ring-2 ring-[#B8860B]/30 text-[#433422]',
      pageItemInactive: 'border-[#E3D7BF] bg-[#F4ECD8] hover:border-[#B8860B]/40 shadow-xs text-[#5F4B32]',
      header: 'bg-[#1E8C86] border-[#1E8C86] text-white shadow-md backdrop-blur-md',
      player: 'bg-[#F4ECD8] border-t border-[#E3D7BF] text-[#5F4B32] shadow-card',
      sliderTrack: 'bg-[#E3D7BF]',
      accentText: 'text-[#1E8C86]',
      titleText: 'text-[#433422]',
      metaText: 'text-[#7D684F]',
      playBtn: 'bg-[#FFD23F] text-slate-950 border-2 border-[#E6B800] hover:bg-[#FFE47A] shadow-accent-glow',
      btnSecondary: 'bg-[#FBF0D9] border border-[#E3D7BF] hover:border-[#B8860B] text-[#5F4B32] shadow-xs',
      highlight: 'bg-[#FFD23F]/40 border-l-4 border-[#FFD23F] pl-3 py-1 my-2 rounded-r text-[#433422] font-medium',
    },
    'black-white': {
      bg: 'bg-black text-white',
      card: 'bg-black border-zinc-800 text-white shadow-md',
      pageItemActive: 'bg-zinc-900 shadow-xl text-white border-zinc-700',
      pageItemInactive: 'border-zinc-850 bg-black hover:border-zinc-700 text-zinc-300',
      header: 'bg-black/95 border-zinc-850 text-white shadow-md backdrop-blur-md',
      player: 'bg-black border-zinc-850 text-white shadow-xl',
      sliderTrack: 'bg-zinc-800',
      accentText: 'text-white',
      titleText: 'text-white',
      metaText: 'text-zinc-400',
      playBtn: 'bg-[#FFD23F] text-slate-900 hover:bg-[#FFE47A] shadow-accent-glow',
      btnSecondary: 'bg-zinc-950 border-zinc-800 hover:border-zinc-700 text-white shadow-xs',
      highlight: 'bg-white/20 border-l-4 border-[#FFD23F] pl-3 py-1 my-2 rounded-r text-white',
    },
    dark: {
      bg: 'bg-[#121212] text-white',
      card: 'bg-[#1A1A1A] border-zinc-800 text-white',
      pageItemActive: 'border-[#2BA8A2] bg-[#222222] shadow-lg ring-2 ring-[#2BA8A2]/30 text-white',
      pageItemInactive: 'border-zinc-850 bg-[#101010] hover:border-zinc-700 text-zinc-300',
      header: 'bg-[#121212] border-zinc-800 text-white',
      player: 'bg-[#1A1A1A] border-zinc-800 text-white',
      sliderTrack: 'bg-zinc-800',
      accentText: 'text-[#3CC4BD]',
      titleText: 'text-white',
      metaText: 'text-zinc-400',
      playBtn: 'bg-[#FFD23F] text-slate-950 border-2 border-[#E6B800] hover:bg-[#FFE47A] shadow-accent-glow',
      btnSecondary: 'bg-zinc-900 border-zinc-700 hover:border-zinc-600 text-white',
      highlight: 'bg-white/20 border-l-4 border-[#3CC4BD] pl-3 py-1 my-2 rounded-r text-white',
    },
    'black-yellow': {
      bg: 'bg-black text-white',
      card: 'bg-black border-zinc-800 text-white shadow-md',
      pageItemActive: 'border-yellow-400 bg-zinc-900 shadow-xl ring-2 ring-yellow-400 text-white',
      pageItemInactive: 'border-zinc-850 bg-black hover:border-zinc-700 text-zinc-300',
      header: 'bg-black/95 border-zinc-850 text-white shadow-md backdrop-blur-md',
      player: 'bg-black border-zinc-850 text-white shadow-xl',
      sliderTrack: 'bg-zinc-800',
      accentText: 'text-yellow-400',
      titleText: 'text-white',
      metaText: 'text-zinc-400',
      playBtn: 'bg-yellow-400 text-black border-4 border-yellow-400 hover:bg-yellow-300',
      btnSecondary: 'bg-zinc-950 border-zinc-800 hover:border-yellow-400 text-white shadow-xs',
      highlight: 'bg-yellow-400/20 border-l-4 border-yellow-400 pl-3 py-1 my-2 rounded-r text-white',
    },
  }[kindleTheme] || {
    bg: 'bg-[#EFF8F7] text-slate-800',
    card: 'bg-white border-[#2BA8A2]/25 text-slate-800 shadow-card',
    pageItemActive: 'border-[#2BA8A2] bg-[#E8F6F5] shadow-md ring-2 ring-[#2BA8A2]/30 text-slate-900',
    pageItemInactive: 'border-[#2BA8A2]/15 bg-white hover:border-[#2BA8A2]/40 shadow-xs text-slate-700',
    header: 'bg-[#1E8C86] border-[#1E8C86] text-white shadow-md backdrop-blur-md',
    player: 'bg-white border-t border-[#2BA8A2]/20 text-slate-800 shadow-card',
    sliderTrack: 'bg-[#E8F6F5]',
    accentText: 'text-[#1E8C86]',
    titleText: 'text-slate-900',
    metaText: 'text-slate-500',
    playBtn: 'bg-[#FFD23F] text-slate-950 border-2 border-[#E6B800] hover:bg-[#FFE47A] shadow-accent-glow',
    btnSecondary: 'bg-[#FFF8E7] border border-[#2BA8A2]/20 hover:border-[#2BA8A2] text-slate-800 shadow-xs',
    highlight: 'bg-[#FFD23F]/35 border-l-4 border-[#FFD23F] pl-3 py-1 my-2 rounded-r text-slate-900 font-medium',
  };

  const fontSizeClass = {
    normal: 'text-base sm:text-lg',
    large: 'text-xl sm:text-2xl',
    huge: 'text-2xl sm:text-3xl',
  }[fontSize];

  const lineHeightClass = {
    normal: 'leading-normal',
    relaxed: 'leading-relaxed',
    loose: 'leading-loose',
  }[lineHeight];

  // Helper to render page words with real-time reading progress highlighting
  const renderHighlightedPageContent = (pageContent: string, pIdx: number) => {
    const isThisPageActive = pIdx === currentPage;
    const isThisPageSpeaking = isPlaying && isThisPageActive;
    const parts = pageContent.split(/(\s+)/);
    let wordCounter = 0;
    const totalWordsOnPage = pageContent.split(/\s+/).filter(Boolean).length;

    return (
      <div className="flex flex-col gap-2">
        {/* Banner avanzamento lettura della pagina in ascolto */}
        {isThisPageSpeaking && readingWordIndex >= 0 && (
          <div className="bg-zinc-950 border border-zinc-700/80 rounded-xl px-3 sm:px-4 py-2.5 text-xs flex flex-col gap-1.5 mb-2 select-none shadow-md animate-in fade-in">
            <div className="flex items-center justify-between font-bold">
              <span className="flex items-center gap-2 text-white">
                <span className="w-2 h-2 rounded-full bg-white animate-ping" />
                <span>Lettura in corso:</span>
                <strong className="text-white underline decoration-white/40">
                  parola {Math.min(totalWordsOnPage, readingWordIndex + 1)} di {totalWordsOnPage}
                </strong>
              </span>
              <span className="text-zinc-200 font-mono">
                {Math.round(readingProgressRatio * 100)}% letto
              </span>
            </div>
            {/* Visual reading advancement progress bar */}
            <div className="w-full bg-zinc-800 h-1.5 rounded-full overflow-hidden">
              <div
                className="bg-white h-full transition-all duration-150 ease-out"
                style={{ width: `${Math.round(readingProgressRatio * 100)}%` }}
              />
            </div>
          </div>
        )}

        <div className="leading-relaxed whitespace-pre-wrap select-text">
          {parts.map((part, partIdx) => {
            const isWord = !/^\s+$/.test(part) && part.length > 0;
            if (!isWord) {
              return <React.Fragment key={partIdx}>{part}</React.Fragment>;
            }

            const currentWordNum = wordCounter;
            wordCounter++;

            if (!isThisPageSpeaking || readingWordIndex < 0) {
              // Standard reading state: clickable word to start reading from that exact point
              return (
                <span
                  key={partIdx}
                  onClick={(e) => {
                    e.stopPropagation();
                    handlePlayFromWord(currentWordNum, pIdx);
                  }}
                  className="hover:underline cursor-pointer rounded-xs transition-colors"
                  title="Tocca per avviare l'ascolto da questa parola"
                >
                  {part}
                </span>
              );
            }

            const isCurrent = currentWordNum === readingWordIndex;
            const isRead = currentWordNum < readingWordIndex;

            if (isCurrent) {
              return (
                <span
                  key={partIdx}
                  ref={activeWordSpanRef}
                  onClick={(e) => {
                    e.stopPropagation();
                    handlePlayFromWord(currentWordNum, pIdx);
                  }}
                  className="bg-white text-black font-black px-1.5 py-0.5 rounded-sm shadow-md ring-2 ring-white scale-105 inline-block mx-0.5 transition-all duration-100 z-10 cursor-pointer"
                  title="Parola attualmente in lettura (tocca per ripetere)"
                >
                  {part}
                </span>
              );
            }

            if (isRead) {
              // Word already read: highlighted based on reading advancement
              return (
                <span
                  key={partIdx}
                  onClick={(e) => {
                    e.stopPropagation();
                    handlePlayFromWord(currentWordNum, pIdx);
                  }}
                  className="bg-white/20 text-white font-semibold px-0.5 py-0.5 rounded-xs transition-colors duration-150 inline-block cursor-pointer hover:bg-white/30"
                  title="Parola già letta (tocca per riascoltare da qui)"
                >
                  {part}
                </span>
              );
            }

            // Unread / upcoming word
            return (
              <span
                key={partIdx}
                onClick={(e) => {
                  e.stopPropagation();
                  handlePlayFromWord(currentWordNum, pIdx);
                }}
                className="text-zinc-400 opacity-80 hover:opacity-100 hover:text-white cursor-pointer transition-opacity"
                title="Tocca per saltare a questa parola"
              >
                {part}
              </span>
            );
          })}
        </div>
      </div>
    );
  };

  return (
    <div
      className={`fixed inset-0 h-[100dvh] z-50 flex flex-col justify-between overflow-hidden select-text transition-colors duration-200 ${themeClasses.bg}`}
      role="region"
      aria-label="Lettore Stile Kindle"
    >
      {/* ===================== KINDLE TOP BAR ===================== */}
      <header
        className="border-b border-zinc-800 px-3 sm:px-4 py-2.5 flex items-center justify-between gap-3 shrink-0 z-20 bg-black text-white shadow-xs"
      >
        <button
          onClick={() => {
            ttsService.stop();
            onBack();
          }}
          className="min-h-[44px] px-3 rounded-xl border border-zinc-800 hover:border-zinc-700 bg-zinc-900 hover:bg-zinc-800 text-white flex items-center gap-2 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2BA8A2] shrink-0 active:scale-95"
          aria-label="Torna alla libreria"
          title="Torna alla libreria"
        >
          <ArrowLeft size={20} className="shrink-0 text-white" />
          <span className="hidden sm:inline font-bold text-xs">Indietro</span>
        </button>

        {/* Titolo e Dettagli del Libro nel Header pulito e leggibile */}
        <div className="flex-1 min-w-0 text-left sm:text-center px-1">
          <h2 className="text-sm sm:text-base font-bold text-white truncate flex items-center gap-1.5 sm:justify-center">
            <span
              className="text-white shrink-0 inline-flex items-center"
              title={`Tipo file: ${book.file_type.toUpperCase()}`}
            >
              {book.file_type === 'pdf' ? (
                <FileText size={16} className="text-white" aria-hidden="true" />
              ) : book.file_type === 'scan' ? (
                <Camera size={16} className="text-white" aria-hidden="true" />
              ) : book.file_type === 'audio' ? (
                <Headphones size={16} className="text-white" aria-hidden="true" />
              ) : (
                <BookOpen size={16} className="text-white" aria-hidden="true" />
              )}
            </span>
            <span className="truncate">{book.title}</span>
          </h2>
          <p className="text-xs font-semibold text-zinc-400 truncate">
            {book.author ? `${book.author} · ` : ''}
            <span>
              Pagina {currentPage + 1} di {totalPages}
            </span>
            {book.ocr_engine ? ` · ${book.ocr_engine}` : ''}
          </p>
        </div>

        {/* Pulsante rapido Segnalibro pagina corrente */}
        <button
          type="button"
          onClick={() => handleToggleBookmark(currentPage)}
          className={`min-h-[44px] px-2.5 sm:px-3 rounded-xl border flex items-center gap-1.5 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2BA8A2] shrink-0 active:scale-95 ${
            isCurrentPageBookmarked
              ? 'bg-[#FFD23F] text-slate-900 border-[#FFD23F] font-bold shadow-xs'
              : 'bg-zinc-900 text-white border-zinc-800 hover:border-zinc-700 hover:bg-zinc-800'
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
            size={18}
            className={`shrink-0 ${isCurrentPageBookmarked ? 'fill-slate-900 text-slate-900' : 'text-white'}`}
          />
          <span className="hidden sm:inline text-xs font-bold">
            {isCurrentPageBookmarked ? 'Salvata' : 'Segnalibro'}
          </span>
        </button>
      </header>

      {/* ===================== PULSANTI SOTTO LA HEADER CON TESTO BIANCO ===================== */}
      <div className="bg-black border-b border-zinc-800 px-2 sm:px-4 py-2 shrink-0 z-10 select-none">
        <div className="max-w-2xl mx-auto flex items-center justify-between gap-1.5 sm:gap-2.5 overflow-x-auto no-scrollbar">
          {onSwitchToPdf && (
            <button
              type="button"
              onClick={() => {
                ttsService.stop();
                onSwitchToPdf(book);
              }}
              className="flex-1 min-w-[62px] sm:min-w-0 sm:flex-none flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-1.5 py-2 px-2 sm:px-3 rounded-xl border border-zinc-800 hover:border-zinc-700 bg-zinc-900 hover:bg-zinc-800 text-white transition-all active:scale-95 group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2BA8A2]"
              aria-label="Passa alla visualizzazione PDF"
              title="Apri in PDF"
            >
              <FileText size={17} className="text-white shrink-0 group-hover:scale-105 transition-transform" />
              <span className="text-[11px] sm:text-xs font-bold text-white tracking-tight whitespace-nowrap">
                Apri in PDF
              </span>
            </button>
          )}

          {onTriggerOcr && (
            <button
              type="button"
              onClick={() => {
                ttsService.stop();
                onTriggerOcr(book);
              }}
              className="flex-1 min-w-[62px] sm:min-w-0 sm:flex-none flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-1.5 py-2 px-2 sm:px-3 rounded-xl border border-zinc-800 hover:border-[#FFD23F]/50 bg-zinc-900 hover:bg-zinc-800 text-white transition-all active:scale-95 group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFD23F] cursor-pointer"
              aria-label="Riconosci testo con OCR"
              title="Attiva o riavvia riconoscimento testo OCR"
            >
              <ScanText size={17} className="text-[#FFD23F] shrink-0 group-hover:scale-110 transition-transform" />
              <span className="text-[11px] sm:text-xs font-bold text-white tracking-tight whitespace-nowrap">
                OCR Testo
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setViewMode((prev) => (prev === 'full' ? 'page' : 'full'))}
            className="flex-1 min-w-[62px] sm:min-w-0 sm:flex-none flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-1.5 py-2 px-2 sm:px-3 rounded-xl border border-zinc-800 hover:border-zinc-700 bg-zinc-900 hover:bg-zinc-800 text-white transition-all active:scale-95 group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2BA8A2]"
            aria-label={viewMode === 'full' ? 'Passa alla visualizzazione per pagina singola' : 'Mostra tutto il contenuto continuo del libro'}
            title={viewMode === 'full' ? 'Visualizzazione: Tutto il contenuto (tocca per pagina singola)' : 'Visualizzazione: Pagina singola (tocca per tutto il testo)'}
          >
            <BookOpen size={17} className="text-white shrink-0 group-hover:scale-105 transition-transform" />
            <span className="text-[11px] sm:text-xs font-bold text-white tracking-tight whitespace-nowrap">
              {viewMode === 'full' ? 'Tutto il testo' : 'Pag. singola'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setShowTocModal(true)}
            className="flex-1 min-w-[62px] sm:min-w-0 sm:flex-none flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-1.5 py-2 px-2 sm:px-3 rounded-xl border border-zinc-800 hover:border-zinc-700 bg-zinc-900 hover:bg-zinc-800 text-white transition-all active:scale-95 group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2BA8A2]"
            aria-label="Indice e navigazione pagine del libro"
            title="Indice Pagine"
          >
            <List size={17} className="text-white shrink-0 group-hover:scale-105 transition-transform" />
            <span className="text-[11px] sm:text-xs font-bold text-white tracking-tight whitespace-nowrap">
              Indice
            </span>
          </button>

          {/* Pulsante Segnalibri con badge conteggio */}
          <button
            type="button"
            onClick={() => setShowBookmarksModal(true)}
            className={`flex-1 min-w-[62px] sm:min-w-0 sm:flex-none flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-1.5 py-2 px-2 sm:px-3 rounded-xl border transition-all active:scale-95 group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2BA8A2] ${
              bookmarks.length > 0
                ? 'border-zinc-700 bg-zinc-800 hover:bg-zinc-700 text-white'
                : 'border-zinc-800 hover:border-zinc-700 bg-zinc-900 hover:bg-zinc-800 text-white'
            }`}
            aria-label={`Lista rapida segnalibri. ${bookmarks.length} salvati.`}
            title="Lista Segnalibri"
          >
            <div className="relative inline-flex items-center justify-center">
              <BookmarkCheck
                size={17}
                className={`text-white shrink-0 group-hover:scale-105 transition-transform ${
                  isCurrentPageBookmarked ? 'fill-[#FFD23F] text-[#FFD23F]' : ''
                }`}
              />
              {bookmarks.length > 0 && (
                <span className="absolute -top-1.5 -right-2 bg-[#FFD23F] text-slate-900 font-black text-[9px] min-w-[15px] h-3.5 px-0.5 rounded-full flex items-center justify-center border-none shadow-xs">
                  {bookmarks.length}
                </span>
              )}
            </div>
            <span className="text-[11px] sm:text-xs font-bold text-white tracking-tight whitespace-nowrap">
              Segnalibri
            </span>
          </button>

          <button
            type="button"
            onClick={() => setShowVoiceModal(true)}
            className="flex-1 min-w-[62px] sm:min-w-0 sm:flex-none flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-1.5 py-2 px-2 sm:px-3 rounded-xl border border-zinc-800 hover:border-zinc-700 bg-zinc-900 hover:bg-zinc-800 text-white transition-all active:scale-95 group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2BA8A2]"
            aria-label={`Voce AI attiva: ${settings.voiceName || 'Kore AI'}. Tocca per impostazioni voce e velocità.`}
            title="Voce e Velocità Audio"
          >
            <Volume2 size={17} className="text-white shrink-0 group-hover:scale-105 transition-transform" />
            <span className="text-[11px] sm:text-xs font-bold text-white tracking-tight whitespace-nowrap">
              Voce
            </span>
          </button>

          <button
            type="button"
            onClick={() => setShowDisplayModal(true)}
            className="flex-1 min-w-[62px] sm:min-w-0 sm:flex-none flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-1.5 py-2 px-2 sm:px-3 rounded-xl border border-zinc-800 hover:border-zinc-700 bg-zinc-900 hover:bg-zinc-800 text-white transition-all active:scale-95 group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2BA8A2]"
            aria-label="Impostazioni di visualizzazione testo e caratteri stile Kindle (Aa)"
            title="Caratteri e Tema (Aa)"
          >
            <Type size={17} className="text-white shrink-0 group-hover:scale-105 transition-transform" />
            <span className="text-[11px] sm:text-xs font-bold text-white tracking-tight whitespace-nowrap">
              Caratteri
            </span>
          </button>

          <button
            type="button"
            onClick={() => setShowAudioExportModal(true)}
            className="flex-1 min-w-[62px] sm:min-w-0 sm:flex-none flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-1.5 py-2 px-2 sm:px-3 rounded-xl border border-zinc-800 hover:border-[#FFD23F]/60 bg-zinc-900 hover:bg-zinc-800 text-white transition-all active:scale-95 group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFD23F] cursor-pointer"
            aria-label="Esporta il contenuto del libro in un file audio da salvare nel dispositivo"
            title="Esporta File Audio (.wav)"
          >
            <Download size={17} className="text-[#FFD23F] shrink-0 group-hover:scale-110 transition-transform" />
            <span className="text-[11px] sm:text-xs font-bold text-white tracking-tight whitespace-nowrap">
              Esporta Audio
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              setPasteInputText('');
              setPasteModalNotice(null);
              setShowPasteModal(true);
            }}
            className="flex-1 min-w-[62px] sm:min-w-0 sm:flex-none flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-1.5 py-2 px-2 sm:px-3 rounded-xl border border-zinc-800 hover:border-zinc-700 bg-zinc-900 hover:bg-zinc-800 text-white transition-all active:scale-95 group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2BA8A2]"
            aria-label="Incolla un testo copiato nel lettore"
            title="Incolla Testo Copiato"
          >
            <ClipboardPaste size={17} className="text-white shrink-0 group-hover:scale-105 transition-transform" />
            <span className="text-[11px] sm:text-xs font-bold text-white tracking-tight whitespace-nowrap">
              Incolla
            </span>
          </button>
        </div>
      </div>

      {/* Notice / Status bar */}
      {enhanceNotice && (
        <div
          role="status"
          aria-live="polite"
          className="bg-black border-b border-zinc-800 text-white text-xs font-bold py-1.5 px-4 text-center shrink-0"
        >
          {enhanceNotice}
        </div>
      )}

      {/* ===================== KINDLE READING CANVAS ===================== */}
      <main
        ref={scrollRef}
        onScroll={handleScroll}
        tabIndex={0}
        aria-label={viewMode === 'full' ? 'Tutto il contenuto del libro' : `Contenuto di pagina ${currentPage + 1}`}
        className="flex-1 min-h-0 overflow-y-auto w-full focus:outline-none focus-visible:ring-2 focus-visible:ring-white [-webkit-overflow-scrolling:touch]"
      >
        <div className="max-w-3xl w-full mx-auto px-4 sm:px-8 py-6 pb-36">
          {viewMode === 'full' ? (
            /* ALL CONTENT VIEW (Tutto il contenuto continuo) */
            <div className="flex flex-col gap-5">
              <div className={`flex items-center justify-between px-1 text-xs font-bold border-b pb-2 border-current/15 ${themeClasses.metaText}`}>
                <span className="uppercase tracking-wider">
                  {book.title} · Tutto il contenuto ({totalPages} {totalPages === 1 ? 'pagina' : 'pagine'})
                </span>
                <span>
                  {progressPercent}% completato
                </span>
              </div>

              {sanitizedPages.map((pageText, pIdx) => {
                const isThisPage = pIdx === currentPage;
                return (
                  <article
                    key={pIdx}
                    ref={(el) => {
                      pageRefs.current[pIdx] = el;
                    }}
                    onClick={() => {
                      if (pIdx !== currentPage) {
                        changePage(pIdx, isPlaying);
                      }
                    }}
                    className={`rounded-2xl border p-5 sm:p-7 transition-all cursor-pointer ${
                      isThisPage ? themeClasses.pageItemActive : themeClasses.pageItemInactive
                    }`}
                    aria-label={`Pagina ${pIdx + 1} di ${totalPages}`}
                  >
                    {/* Page Divider / Header */}
                    <div className="border-b pb-2 mb-4 flex justify-between items-center text-xs font-bold border-current/15 gap-2">
                      <span className="uppercase tracking-wider flex items-center gap-2 min-w-0 truncate">
                        <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${isThisPage ? 'bg-white' : 'bg-zinc-600'}`} />
                        <span className="truncate">Pagina {pIdx + 1} di {totalPages}</span>
                      </span>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {isThisPage && isPlaying ? (
                          <span className="bg-white text-black text-[11px] font-black px-2.5 py-0.5 rounded-full flex items-center gap-1.5">
                            <span className="w-2 h-2 rounded-full bg-black animate-ping" />
                            In ascolto
                          </span>
                        ) : isThisPage ? (
                          <span className="bg-zinc-900 border border-zinc-750 text-white text-[11px] font-bold px-2 py-0.5 rounded-full">
                            Pagina attiva
                          </span>
                        ) : (
                          <span className="opacity-60 text-[11px] font-medium hover:opacity-100 hidden sm:inline">
                            Tocca per leggere
                          </span>
                        )}

                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleToggleBookmark(pIdx);
                          }}
                          className={`min-h-[28px] px-2.5 py-0.5 rounded-full border text-[11px] font-bold flex items-center gap-1 transition-all active:scale-95 ${
                            bookmarks.some((b) => b.pageIndex === pIdx)
                              ? 'bg-[#FFD23F] text-slate-900 border-[#FFD23F] shadow-xs'
                              : 'border-zinc-800 hover:border-zinc-700 text-zinc-300 hover:text-white bg-zinc-900'
                          }`}
                          aria-label={
                            bookmarks.some((b) => b.pageIndex === pIdx)
                              ? `Rimuovi segnalibro da Pagina ${pIdx + 1}`
                              : `Aggiungi segnalibro a Pagina ${pIdx + 1}`
                          }
                          title={
                            bookmarks.some((b) => b.pageIndex === pIdx)
                              ? 'Rimuovi segnalibro'
                              : 'Aggiungi segnalibro'
                          }
                        >
                          <BookmarkIcon
                            size={12}
                            className={bookmarks.some((b) => b.pageIndex === pIdx) ? 'fill-current' : ''}
                          />
                          <span>{bookmarks.some((b) => b.pageIndex === pIdx) ? 'Segnalibro' : '+ Segnalibro'}</span>
                        </button>
                      </div>
                    </div>

                    {/* Text block */}
                    <div
                      className={`font-serif tracking-normal whitespace-pre-line ${themeClasses.titleText} ${fontSizeClass} ${lineHeightClass}`}
                      style={{ wordBreak: 'break-word' }}
                    >
                      {renderHighlightedPageContent(pageText, pIdx)}
                    </div>
                  </article>
                );
              })}
            </div>
          ) : (
            /* SINGLE PAGE VIEW (Pagina per pagina) */
            <div className={`relative rounded-2xl border p-6 sm:p-10 min-h-full transition-colors shadow-sm ${themeClasses.card} group/pagecard`}>
              {/* Left and Right navigation hover buttons on the card for quick page turning */}
              <button
                onClick={handlePrevPage}
                disabled={currentPage === 0}
                className={`absolute left-0 top-0 bottom-0 w-12 sm:w-16 flex items-center justify-start pl-2 sm:pl-3 opacity-0 group-hover/pagecard:opacity-100 disabled:opacity-0 transition-opacity focus-visible:opacity-100 focus-visible:outline-none rounded-l-2xl text-gray-800 hover:bg-black/5 cursor-pointer`}
                aria-label="Pagina precedente"
              >
                <div className="w-8 h-8 rounded-full bg-black/80 border border-zinc-700 shadow-md flex items-center justify-center text-white hover:scale-105 active:scale-95 transition-transform backdrop-blur-sm">
                  <ArrowLeft size={16} className="text-white" />
                </div>
              </button>

              <button
                onClick={handleNextPage}
                disabled={currentPage >= totalPages - 1}
                className={`absolute right-0 top-0 bottom-0 w-12 sm:w-16 flex items-center justify-end pr-2 sm:pr-3 opacity-0 group-hover/pagecard:opacity-100 disabled:opacity-0 transition-opacity focus-visible:opacity-100 focus-visible:outline-none rounded-r-2xl text-white hover:bg-black/5 cursor-pointer`}
                aria-label="Pagina successiva"
              >
                <div className="w-8 h-8 rounded-full bg-black/80 border border-zinc-700 shadow-md flex items-center justify-center text-white hover:scale-105 active:scale-95 transition-transform backdrop-blur-sm">
                  <ArrowRight size={16} className="text-white" />
                </div>
              </button>

              {/* Kindle Chapter / Page Header */}
              <div className="border-b pb-3 mb-6 flex justify-between items-center text-xs font-bold opacity-85 border-current/15 gap-2">
                <span className="uppercase tracking-wider truncate">
                  {book.file_type.toUpperCase()} · PAGINA {currentPage + 1} DI {totalPages}
                </span>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="hidden sm:inline opacity-80">{progressPercent}% completato</span>
                  <button
                    type="button"
                    onClick={() => handleToggleBookmark(currentPage)}
                    className={`min-h-[28px] px-2.5 py-0.5 rounded-full border text-[11px] font-bold flex items-center gap-1 transition-all active:scale-95 ${
                      isCurrentPageBookmarked
                        ? 'bg-[#FFD23F] text-slate-900 border-[#FFD23F] shadow-xs'
                        : 'border-zinc-800 hover:border-zinc-700 text-zinc-300 hover:text-white bg-zinc-900'
                    }`}
                    title={
                      isCurrentPageBookmarked
                        ? 'Rimuovi segnalibro da questa pagina'
                        : 'Salva questa pagina nei segnalibri'
                    }
                    aria-label={
                      isCurrentPageBookmarked
                        ? 'Rimuovi segnalibro da questa pagina'
                        : 'Salva questa pagina nei segnalibri'
                    }
                  >
                    <BookmarkIcon
                      size={12}
                      className={isCurrentPageBookmarked ? 'fill-current' : ''}
                    />
                    <span>{isCurrentPageBookmarked ? 'Salvata' : '+ Segnalibro'}</span>
                  </button>
                </div>
              </div>

              {/* PDF Original Notice Banner */}
              {book.file_type === 'pdf' && onSwitchToPdf && (
                <div className="mb-6 p-4 rounded-2xl bg-zinc-900 border border-zinc-800 text-zinc-100 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-md not-prose font-sans">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-[#FFD23F]/10 border border-[#FFD23F]/30 flex items-center justify-center text-[#FFD23F] shrink-0">
                      <FileText size={20} />
                    </div>
                    <div>
                      <p className="text-xs sm:text-sm font-bold text-white">File PDF Originale Conservato</p>
                      <p className="text-[11px] text-zinc-400">Visualizza con impaginazione, font e grafica originali del PDF</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      ttsService.stop();
                      onSwitchToPdf(book);
                    }}
                    className="w-full sm:w-auto px-4 py-2 rounded-xl bg-[#FFD23F] hover:bg-[#ffe066] text-slate-950 font-bold text-xs flex items-center justify-center gap-2 transition-all active:scale-95 shrink-0"
                  >
                    <span>Visualizza PDF originale</span>
                    <ArrowRight size={14} />
                  </button>
                </div>
              )}

              {/* Banner Riconoscimento Testo OCR quando la pagina non ha ancora testo estratto */}
              {onTriggerOcr && (/^Pagina \d+ del documento/i.test(currentText.trim()) || currentText.includes('Documento PDF scansionato') || currentText.includes('(Nessun testo presente') || currentText.trim().length < 35) && (
                <div className="mb-6 p-4 rounded-2xl bg-zinc-900 border-2 border-[#FFD23F]/40 text-zinc-100 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-lg not-prose font-sans">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-[#FFD23F]/15 border border-[#FFD23F]/40 flex items-center justify-center text-[#FFD23F] shrink-0 shadow-accent-glow">
                      <ScanText size={20} />
                    </div>
                    <div>
                      <p className="text-xs sm:text-sm font-bold text-white">Questa pagina non ha ancora testo riconosciuto</p>
                      <p className="text-[11px] text-zinc-400">Attiva il riconoscimento OCR per estrarre il testo e ascoltarlo con la voce AI.</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      ttsService.stop();
                      onTriggerOcr(book);
                    }}
                    className="w-full sm:w-auto px-4 py-2 rounded-xl bg-[#FFD23F] hover:bg-[#ffe066] text-slate-950 font-black text-xs flex items-center justify-center gap-2 transition-all active:scale-95 shrink-0 cursor-pointer shadow-xs"
                  >
                    <ScanText size={15} />
                    <span>Riconosci Testo (OCR)</span>
                  </button>
                </div>
              )}

              {/* Text block with Kindle Immersion Reading indicator */}
              <div
                className={`font-serif tracking-normal whitespace-pre-line ${themeClasses.titleText} ${fontSizeClass} ${lineHeightClass}`}
                style={{ wordBreak: 'break-word' }}
              >
                {renderHighlightedPageContent(currentText, currentPage)}
              </div>
            </div>
          )}
        </div>
      </main>

      {/* ===================== KINDLE AUDIO CONTROLS BAR ===================== */}
      <footer
        className={`border-t pt-3 pb-safe px-4 shrink-0 transition-colors shadow-lg z-20 ${themeClasses.player}`}
        role="region"
        aria-label="Controlli audio stile Kindle"
      >
        <div className="max-w-2xl mx-auto flex flex-col gap-3">
          {/* --- 1. KINDLE PROGRESS SCRUBBER BAR --- */}
          <div className="flex flex-col gap-1.5 px-1">
            <div className={`flex items-center justify-between text-xs font-semibold ${themeClasses.metaText}`}>
              <span>
                Pagina <strong className={`font-bold ${themeClasses.titleText}`}>{currentPage + 1}</strong> di {totalPages}
              </span>
              <span className="tabular-nums">
                ~ {remainingMinutes} min rimanenti ({progressPercent}%)
              </span>
            </div>

            <div className="relative flex items-center">
              <input
                type="range"
                min="0"
                max={totalPages - 1}
                value={currentPage}
                onChange={(e) => changePage(parseInt(e.target.value, 10), isPlaying)}
                className="w-full h-2 rounded-lg appearance-none cursor-pointer accent-white bg-zinc-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                aria-label="Barra di avanzamento pagine Kindle"
                aria-valuemin={1}
                aria-valuemax={totalPages}
                aria-valuenow={currentPage + 1}
                aria-valuetext={`Pagina ${currentPage + 1} di ${totalPages}`}
              />
            </div>

            {/* Live page reading progress in scrubber */}
            {isPlaying && readingWordIndex >= 0 && (
              <div className="flex items-center justify-between text-[11px] font-bold text-zinc-300 pt-0.5 animate-in fade-in">
                <span className="flex items-center gap-1.5 text-white">
                  <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
                  <span>Avanzamento pagina in lettura:</span>
                  <span className="underline decoration-white/40">
                    parola {readingWordIndex + 1}
                  </span>
                </span>
                <span className="font-mono text-white">
                  {Math.round(readingProgressRatio * 100)}%
                </span>
              </div>
            )}
          </div>

          {/* --- MAIN KINDLE PLAYBACK CONTROLS CLUSTER --- */}
          <div className="flex items-center justify-between gap-1 sm:gap-3 py-1">
            {/* Prev Page Button */}
            <button
              onClick={handlePrevPage}
              disabled={currentPage === 0}
              className={`w-13 h-13 sm:w-15 sm:h-15 rounded-2xl border flex flex-col items-center justify-center transition-all active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-black ${
                currentPage === 0 ? 'opacity-25 cursor-not-allowed' : themeClasses.btnSecondary
              }`}
              aria-label="Pagina precedente"
              title="Pagina Precedente"
            >
              <SkipBack size={24} className="text-white" />
            </button>

            {/* Kindle Rewind 30s Button */}
            <button
              onClick={handleRewind30}
              className={`w-14 h-14 sm:w-16 sm:h-16 rounded-full border flex flex-col items-center justify-center transition-all active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-black ${themeClasses.btnSecondary}`}
              aria-label="Riavvolgi di 30 secondi stile Kindle"
              title="Riavvolgi 30 secondi"
            >
              <RotateCcw size={22} className="text-white" />
              <span className="text-[10px] font-bold -mt-0.5 tracking-tighter">30s</span>
            </button>

            {/* Huge Center Kindle Play / Pause Button - Enlaraged for maximum accessibility & ergonomics */}
            <button
              onClick={handleTogglePlay}
              className={`w-[84px] h-[84px] sm:w-[96px] sm:h-[96px] md:w-[104px] md:h-[104px] rounded-full border-4 flex items-center justify-center shadow-xl hover:shadow-2xl hover:scale-105 transition-all duration-200 active:scale-95 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-black shrink-0 ${themeClasses.playBtn}`}
              aria-label={isLoadingAudio ? 'Caricamento voce AI...' : isPlaying ? 'Pausa lettura' : 'Avvia ascolto audiolibro'}
              title={isLoadingAudio ? 'Caricamento voce...' : isPlaying ? 'Pausa' : 'Riproduci'}
            >
              {isLoadingAudio ? (
                <Loader2 size={44} className="animate-spin text-white sm:w-12 sm:h-12" />
              ) : isPlaying ? (
                <Pause size={44} className="fill-current sm:w-12 sm:h-12" />
              ) : (
                <Play size={44} className="fill-current translate-x-1 sm:w-12 sm:h-12" />
              )}
            </button>

            {/* Kindle Forward 30s Button */}
            <button
              onClick={handleForward30}
              disabled={currentPage >= totalPages - 1}
              className={`w-14 h-14 sm:w-16 sm:h-16 rounded-full border flex flex-col items-center justify-center transition-all active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-black ${
                currentPage >= totalPages - 1 ? 'opacity-25 cursor-not-allowed' : themeClasses.btnSecondary
              }`}
              aria-label="Avanza di 30 secondi stile Kindle"
              title="Avanza 30 secondi"
            >
              <RotateCw size={22} className="text-white" />
              <span className="text-[10px] font-bold -mt-0.5 tracking-tighter">30s</span>
            </button>

            {/* Next Page Button */}
            <button
              onClick={handleNextPage}
              disabled={currentPage >= totalPages - 1}
              className={`w-13 h-13 sm:w-15 sm:h-15 rounded-2xl border flex flex-col items-center justify-center transition-all active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-black ${
                currentPage >= totalPages - 1 ? 'opacity-25 cursor-not-allowed' : themeClasses.btnSecondary
              }`}
              aria-label="Pagina successiva"
              title="Pagina Successiva"
            >
              <SkipForward size={24} className="text-white" />
            </button>
          </div>
        </div>
      </footer>

      {/* ===================== MODAL: INDICE DEI CAPITOLI / PAGINE ===================== */}
      {showTocModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="toc-modal-title"
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-4"
        >
          <div className="bg-black border border-zinc-800 rounded-3xl max-w-lg w-full max-h-[85vh] flex flex-col shadow-2xl text-white">
            <div className="p-5 border-b border-zinc-800 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2">
                <BookOpen size={22} className="text-white" />
                <h3 id="toc-modal-title" className="text-lg font-bold text-white">
                  Indice Pagine ({totalPages})
                </h3>
              </div>
              <button
                onClick={() => setShowTocModal(false)}
                className="w-10 h-10 rounded-xl bg-zinc-900 border border-zinc-700 text-white flex items-center justify-center hover:bg-zinc-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white transition-colors"
                aria-label="Chiudi indice"
              >
                <X size={20} />
              </button>
            </div>

            <div className="p-4 overflow-y-auto flex-1 flex flex-col gap-2">
              {sanitizedPages.map((p, idx) => {
                const isCurrent = idx === currentPage;
                const snippet = p.replace(/\s+/g, ' ').slice(0, 90);
                return (
                  <button
                    key={idx}
                    onClick={() => {
                      changePage(idx, isPlaying);
                      setShowTocModal(false);
                    }}
                    className={`p-3.5 rounded-2xl border text-left transition-all flex items-start justify-between gap-3 min-h-[64px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2BA8A2] ${
                      isCurrent
                        ? 'border-[#2BA8A2] bg-zinc-900 shadow-xs'
                        : 'border-zinc-850 bg-black hover:border-zinc-600 hover:bg-zinc-950'
                    }`}
                  >
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-bold text-white">
                          Pagina {idx + 1}
                        </span>
                        {isCurrent && (
                          <span className="text-[10px] font-black uppercase bg-white text-black px-2 py-0.5 rounded-full">
                            In lettura
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-zinc-400 font-medium line-clamp-2 mt-1">
                        {snippet}...
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* ===================== MODAL: DISPLAY & CARATTERI KINDLE (Aa) ===================== */}
      {showDisplayModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="display-modal-title"
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-4"
        >
          <div className="bg-black border border-zinc-800 rounded-3xl max-w-md w-full p-6 shadow-2xl flex flex-col gap-5 text-white">
            <div className="flex items-center justify-between border-b border-zinc-800 pb-4">
              <div className="flex items-center gap-2">
                <Type size={22} className="text-white" />
                <h3 id="display-modal-title" className="text-lg font-bold text-white">
                  Impostazioni di Lettura (Aa)
                </h3>
              </div>
              <button
                onClick={() => setShowDisplayModal(false)}
                className="w-10 h-10 rounded-xl bg-zinc-900 border border-zinc-700 text-white flex items-center justify-center hover:bg-zinc-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white transition-colors"
                aria-label="Chiudi impostazioni schermo"
              >
                <X size={20} />
              </button>
            </div>

            {/* Tema di contrasto e sfondo */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <label className="text-xs font-bold uppercase text-zinc-400 block">
                  Tema di Lettura & Contrasto
                </label>
                <span className="text-[11px] font-bold text-white">
                  {kindleTheme === 'black-white' || kindleTheme === 'black-yellow'
                    ? 'Bianco su Nero'
                    : kindleTheme === 'white'
                    ? 'Inverso'
                    : 'Notte Soft'}
                </span>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {[
                  {
                    id: 'black-white' as KindleTheme,
                    label: 'Bianco/Nero',
                    bg: 'bg-black text-white border-zinc-700',
                    checkColor: 'text-white',
                  },
                  {
                    id: 'dark' as KindleTheme,
                    label: 'Notte Soft',
                    bg: 'bg-[#18181B] text-white border-zinc-700',
                    checkColor: 'text-white',
                  },
                  {
                    id: 'white' as KindleTheme,
                    label: 'Inverso',
                    bg: 'bg-white text-black border-zinc-300',
                    checkColor: 'text-black',
                  },
                ].map((th) => {
                  const isSelected = kindleTheme === th.id || (th.id === 'black-white' && kindleTheme === 'black-yellow');
                  return (
                    <button
                      key={th.id}
                      onClick={() => {
                        setKindleTheme(th.id);
                        if (onUpdateSettings) {
                          onUpdateSettings({ ...settings, highContrastMode: th.id });
                        }
                      }}
                      className={`min-h-[52px] p-1.5 rounded-xl border font-bold text-[11px] flex flex-col items-center justify-center gap-1 transition-transform active:scale-95 ${th.bg} ${
                        isSelected ? 'ring-2 ring-white shadow-md font-extrabold' : 'opacity-80 hover:opacity-100'
                      }`}
                      title={th.label}
                    >
                      <span className="truncate w-full text-center">{th.label}</span>
                      {isSelected && <Check size={12} className={th.checkColor} />}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Dimensione Carattere */}
            <div>
              <label className="text-xs font-bold uppercase text-zinc-400 block mb-2">
                Dimensione Carattere
              </label>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { id: 'normal' as const, label: 'Normale (A)' },
                  { id: 'large' as const, label: 'Grande (A+)' },
                  { id: 'huge' as const, label: 'Max (A++)' },
                ].map((fs) => (
                  <button
                    key={fs.id}
                    onClick={() => {
                      setFontSize(fs.id);
                      if (onUpdateSettings) onUpdateSettings({ ...settings, fontSize: fs.id });
                    }}
                    className={`min-h-[44px] rounded-xl border font-bold text-xs transition-colors ${
                      fontSize === fs.id
                        ? 'bg-[#FFD23F] text-slate-900 border-[#FFD23F] shadow-xs'
                        : 'bg-zinc-950 text-white border-zinc-800 hover:border-zinc-600 hover:bg-zinc-900'
                    }`}
                  >
                    <span>{fs.label}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Interlinea */}
            <div>
              <label className="text-xs font-bold uppercase text-zinc-400 block mb-2">
                Interlinea Paragrafi
              </label>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { id: 'normal' as const, label: 'Compatta' },
                  { id: 'relaxed' as const, label: 'Standard' },
                  { id: 'loose' as const, label: 'Ampia' },
                ].map((lh) => (
                  <button
                    key={lh.id}
                    onClick={() => setLineHeight(lh.id)}
                    className={`min-h-[44px] rounded-xl border font-bold text-xs transition-colors ${
                      lineHeight === lh.id
                        ? 'bg-[#FFD23F] text-slate-900 border-[#FFD23F] shadow-xs'
                        : 'bg-zinc-950 text-white border-zinc-800 hover:border-zinc-600 hover:bg-zinc-900'
                    }`}
                  >
                    <span>{lh.label}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Opzione: Esportazione in File Audio nel Dispositivo */}
            <div className="pt-3 border-t border-zinc-800">
              <div className="flex items-center justify-between mb-2">
                <label className="text-xs font-bold uppercase text-zinc-400 block">
                  Esporta in File Audio
                </label>
                <span className="text-[10px] font-bold text-[#FFD23F] uppercase tracking-wider">
                  WAV / Audiolibro
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowDisplayModal(false);
                  setShowAudioExportModal(true);
                }}
                className="w-full p-3.5 rounded-2xl bg-zinc-950 hover:bg-zinc-900 border border-zinc-800 hover:border-[#FFD23F]/60 text-white flex items-center justify-between gap-3 transition-all active:scale-95 group shadow-md cursor-pointer"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-[#FFD23F] text-slate-950 flex items-center justify-center shrink-0 shadow-accent-glow">
                    <Download size={20} className="stroke-[2.5]" />
                  </div>
                  <div className="text-left min-w-0">
                    <p className="text-xs sm:text-sm font-bold text-white group-hover:text-[#FFD23F] transition-colors truncate">
                      Salva libro come file audio
                    </p>
                    <p className="text-[11px] text-zinc-400 truncate">
                      Scarica pagina o audiolibro completo (.wav)
                    </p>
                  </div>
                </div>
                <ChevronRight size={18} className="text-zinc-500 group-hover:text-white transition-colors shrink-0" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ===================== MODAL: VELOCITÀ AUDIO KINDLE ===================== */}
      {showSpeedModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="speed-modal-title"
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-4"
        >
          <div className="bg-black border border-zinc-800 rounded-3xl max-w-sm w-full p-6 shadow-2xl flex flex-col gap-4 text-white">
            <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
              <div className="flex items-center gap-2">
                <Gauge size={22} className="text-white" />
                <h3 id="speed-modal-title" className="text-lg font-bold text-white">
                  Velocità di Narrazione
                </h3>
              </div>
              <button
                onClick={() => setShowSpeedModal(false)}
                className="w-10 h-10 rounded-xl bg-zinc-900 border border-zinc-700 text-white flex items-center justify-center hover:bg-zinc-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white transition-colors"
                aria-label="Chiudi velocità"
              >
                <X size={20} />
              </button>
            </div>

            <p className="text-xs text-zinc-400 font-medium">
              Seleziona la velocità di riproduzione vocale:
            </p>

            <div className="grid grid-cols-2 gap-2.5">
              {[0.75, 1.0, 1.25, 1.5, 1.75, 2.0].map((rate) => {
                const isSelected = Math.abs(settings.rate - rate) < 0.05;
                return (
                  <button
                    key={rate}
                    onClick={() => handleSpeedChange(rate)}
                    className={`min-h-[50px] rounded-xl border font-bold text-sm flex items-center justify-center gap-2 transition-all active:scale-95 ${
                      isSelected
                        ? 'bg-[#FFD23F] text-slate-900 border-[#FFD23F] shadow-xs'
                        : 'bg-zinc-950 text-white border-zinc-800 hover:border-zinc-600 hover:bg-zinc-900'
                    }`}
                  >
                    <span>{rate}x</span>
                    {isSelected && <Check size={16} className="text-black" />}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* ===================== MODAL: SLEEP TIMER KINDLE ===================== */}
      {showSleepModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="sleep-modal-title"
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-4"
        >
          <div className="bg-black border border-zinc-800 rounded-3xl max-w-sm w-full p-6 shadow-2xl flex flex-col gap-4 text-white">
            <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
              <div className="flex items-center gap-2">
                <Moon size={22} className="text-white" />
                <h3 id="sleep-modal-title" className="text-lg font-bold text-white">
                  Timer di Sospensione
                </h3>
              </div>
              <button
                onClick={() => setShowSleepModal(false)}
                className="w-10 h-10 rounded-xl bg-zinc-900 border border-zinc-700 text-white flex items-center justify-center hover:bg-zinc-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2BA8A2] transition-colors"
                aria-label="Chiudi timer"
              >
                <X size={20} />
              </button>
            </div>

            <p className="text-xs text-zinc-400 font-medium">
              Ferma automaticamente la lettura dopo l'intervallo scelto:
            </p>

            <div className="flex flex-col gap-2">
              {[
                { id: 'off' as SleepTimerOption, label: 'Disattivato' },
                { id: 'end-of-page' as SleepTimerOption, label: 'Al termine di questa pagina' },
                { id: '15' as SleepTimerOption, label: '15 minuti' },
                { id: '30' as SleepTimerOption, label: '30 minuti' },
                { id: '45' as SleepTimerOption, label: '45 minuti' },
              ].map((opt) => {
                const isSelected = sleepTimerOption === opt.id;
                return (
                  <button
                    key={opt.id}
                    onClick={() => setSleepTimer(opt.id)}
                    className={`min-h-[48px] px-4 rounded-xl border font-bold text-xs flex items-center justify-between transition-all ${
                      isSelected
                        ? 'bg-[#FFD23F] text-slate-900 border-[#FFD23F] shadow-xs'
                        : 'bg-zinc-950 text-white border-zinc-800 hover:border-zinc-600 hover:bg-zinc-900'
                    }`}
                  >
                    <span>{opt.label}</span>
                    {isSelected && <Check size={16} className="text-black" />}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* ===================== MODAL: SELEZIONE VOCE AI / SISTEMA ===================== */}
      {showVoiceModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="voice-modal-title"
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="bg-black border border-zinc-800 rounded-3xl max-w-lg w-full max-h-[85vh] flex flex-col shadow-2xl text-white">
            <div className="p-5 border-b border-zinc-800 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2">
                <Sparkles size={22} className="text-white" />
                <h3 id="voice-modal-title" className="text-lg font-bold text-white">
                  Seleziona Voce di Lettura
                </h3>
              </div>
              <button
                onClick={() => {
                  ttsService.stop();
                  setPreviewVoiceUri(null);
                  setShowVoiceModal(false);
                }}
                className="w-10 h-10 rounded-xl bg-zinc-900 border border-zinc-700 text-white flex items-center justify-center hover:bg-zinc-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white transition-colors"
                aria-label="Chiudi selezione voce"
              >
                <X size={20} />
              </button>
            </div>

            <div className="p-4 overflow-y-auto flex-1 flex flex-col gap-3">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-zinc-300">
                <Sparkles size={14} className="text-white" />
                <span>Voci AI Neurali in Italiano</span>
              </div>

              <div className="grid grid-cols-1 gap-2">
                {ttsService.getAiVoices().map((v) => {
                  const isSelected = settings.voiceUri === v.uri;
                  const isPlayingThis = previewVoiceUri === v.uri;

                  return (
                    <div
                      key={v.uri}
                      onClick={() => handleVoiceSelect(v.uri, v.name)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          handleVoiceSelect(v.uri, v.name);
                        }
                      }}
                      className={`p-3.5 rounded-2xl border flex items-center justify-between gap-3 transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2BA8A2] ${
                        isSelected
                          ? 'border-[#2BA8A2] bg-zinc-900 shadow-xs'
                          : 'border-zinc-850 bg-black hover:border-zinc-600 hover:bg-zinc-950'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        {isSelected ? (
                          <span className="w-5 h-5 rounded-full bg-[#FFD23F] text-slate-900 flex items-center justify-center font-black text-xs shrink-0">
                            <Check size={13} className="stroke-[3]" />
                          </span>
                        ) : (
                          <span className="w-5 h-5 rounded-full border border-zinc-700 shrink-0" />
                        )}
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-bold text-white truncate">
                              {v.name.split(' - ')[0]}
                            </span>
                            <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-zinc-900 border border-zinc-700 text-zinc-300 shrink-0">
                              {v.gender}
                            </span>
                          </div>
                          <p className="text-xs text-zinc-400 font-medium truncate mt-0.5">
                            {v.description}
                          </p>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          if (isPlayingThis) {
                            ttsService.stop();
                            setPreviewVoiceUri(null);
                          } else {
                            setPreviewVoiceUri(v.uri);
                            ttsService.previewVoice({ ...settings, voiceUri: v.uri, voiceName: v.name }, undefined, () => {
                              setPreviewVoiceUri(null);
                            });
                          }
                        }}
                        className={`min-h-[38px] px-3 rounded-lg border text-xs font-bold flex items-center gap-1.5 transition-all shrink-0 ${
                          isPlayingThis
                            ? 'bg-[#FFD23F] text-slate-900 border-[#FFD23F] animate-pulse'
                            : 'bg-zinc-900 text-white border-zinc-700 hover:bg-zinc-800'
                        }`}
                        aria-label={`Ascolta anteprima ${v.name}`}
                      >
                        <Play size={13} className="fill-current" />
                        <span>{isPlayingThis ? 'Ferma' : 'Prova'}</span>
                      </button>
                    </div>
                  );
                })}
              </div>

              {/* System voices accordion / section */}
              {ttsService.getSystemVoices().length > 0 && (
                <>
                  <div className="pt-2 border-t border-zinc-800 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-zinc-400">
                    <Volume2 size={14} className="text-white" />
                    <span>Voci di Sistema (Browser Offline)</span>
                  </div>
                  <div className="grid grid-cols-1 gap-2">
                    {ttsService.getSystemVoices().slice(0, 4).map((v) => {
                      const isSelected = settings.voiceUri === v.uri;
                      return (
                        <div
                          key={v.uri}
                          onClick={() => handleVoiceSelect(v.uri, v.name)}
                          role="button"
                          tabIndex={0}
                          className={`p-3 rounded-xl border flex items-center justify-between gap-3 transition-all cursor-pointer ${
                            isSelected
                              ? 'border-[#2BA8A2] bg-zinc-900 shadow-xs'
                              : 'border-zinc-850 bg-black hover:border-zinc-600 hover:bg-zinc-950'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            {isSelected ? (
                              <span className="w-5 h-5 rounded-full bg-[#FFD23F] text-slate-900 flex items-center justify-center font-black text-xs shrink-0">
                                <Check size={13} className="stroke-[3]" />
                              </span>
                            ) : (
                              <span className="w-5 h-5 rounded-full border border-zinc-700 shrink-0" />
                            )}
                            <span className="text-xs font-semibold text-white truncate">
                              {v.name}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ===================== MODAL: INCOLLA TESTO NEL LETTORE ===================== */}
      {showPasteModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="reader-paste-title"
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-4 animate-fade-in select-none"
        >
          <div className="bg-black border border-zinc-800 rounded-3xl max-w-lg w-full p-5 sm:p-6 shadow-2xl flex flex-col gap-4 text-white max-h-[90vh] overflow-hidden">
            {/* Header */}
            <div className="flex items-center justify-between pb-3 border-b border-zinc-800 shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-zinc-900 border border-zinc-800 text-white flex items-center justify-center shrink-0">
                  <ClipboardPaste size={20} />
                </div>
                <div>
                  <h3 id="reader-paste-title" className="text-base sm:text-lg font-black text-white">
                    Incolla Testo nel Lettore
                  </h3>
                  <p className="text-xs text-zinc-400 font-medium">
                    Incolla un testo copiato per leggerlo e ascoltarlo
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowPasteModal(false)}
                className="w-9 h-9 rounded-xl bg-zinc-900 border border-zinc-800 text-white flex items-center justify-center hover:bg-zinc-800 hover:text-white transition-colors shrink-0"
              >
                <X size={18} />
              </button>
            </div>

            {/* Notice */}
            {pasteModalNotice && (
              <div className="bg-zinc-900 border border-zinc-700 p-3 rounded-xl flex items-center gap-2 text-xs font-bold text-white shrink-0 animate-fade-in">
                <Check size={16} />
                <span>{pasteModalNotice}</span>
              </div>
            )}

            {/* Body */}
            <div className="flex-1 min-h-0 flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2 shrink-0">
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      if (navigator.clipboard?.readText) {
                        const txt = await navigator.clipboard.readText();
                        if (txt?.trim()) {
                          setPasteInputText(txt.trim());
                          setPasteModalNotice('Testo dagli appunti incollato!');
                          setTimeout(() => setPasteModalNotice(null), 3000);
                          return;
                        }
                      }
                      setPasteModalNotice('Tieni premuto nel riquadro e seleziona "Incolla"');
                      setTimeout(() => setPasteModalNotice(null), 3500);
                    } catch {
                      setPasteModalNotice('Tieni premuto nel riquadro e seleziona "Incolla"');
                      setTimeout(() => setPasteModalNotice(null), 3500);
                    }
                  }}
                  className="py-2 px-3.5 rounded-xl bg-[#FFD23F] text-slate-900 font-black text-xs hover:bg-[#FFE47A] active:scale-95 transition-all shadow-md flex items-center gap-1.5"
                >
                  <ClipboardPaste size={14} />
                  <span>Incolla dagli appunti</span>
                </button>

                {pasteInputText && (
                  <button
                    type="button"
                    onClick={() => setPasteInputText('')}
                    className="text-xs text-zinc-400 hover:text-white underline font-semibold"
                  >
                    Cancella
                  </button>
                )}
              </div>

              <textarea
                value={pasteInputText}
                onChange={(e) => setPasteInputText(e.target.value)}
                placeholder="Incolla qui il testo copiato..."
                className="w-full flex-1 min-h-[160px] bg-zinc-950 border border-zinc-800 focus:border-[#2BA8A2] rounded-2xl p-3.5 text-sm sm:text-base text-white placeholder-zinc-500 focus:outline-none resize-none leading-relaxed"
              />

              <div className="text-[11px] text-zinc-400 flex items-center justify-between px-1 shrink-0">
                <span>{pasteInputText.trim() ? pasteInputText.trim().split(/\s+/).filter(Boolean).length : 0} parole</span>
                <span>{pasteInputText.length} caratteri</span>
              </div>
            </div>

            {/* Actions */}
            <div className="pt-3 border-t border-zinc-800 flex flex-col sm:flex-row items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={!pasteInputText.trim()}
                onClick={() => {
                  const trimmed = pasteInputText.trim();
                  if (!trimmed) return;
                  const newPages = [...book.pages];
                  newPages[currentPage] = trimmed;
                  onUpdateContent(newPages);
                  setShowPasteModal(false);
                  setEnhanceNotice('Testo della pagina aggiornato!');
                  setTimeout(() => setEnhanceNotice(null), 3500);
                }}
                className="w-full sm:flex-1 py-2.5 rounded-xl bg-[#FFD23F] text-slate-900 font-black text-xs hover:bg-[#FFE47A] active:scale-95 transition-all shadow-md disabled:opacity-40"
              >
                Sostituisci Pagina Attuale
              </button>

              <button
                type="button"
                disabled={!pasteInputText.trim()}
                onClick={() => {
                  const trimmed = pasteInputText.trim();
                  if (!trimmed) return;
                  const newSplits = fileParser.splitIntoPages(trimmed, 260);
                  const newPages = [...book.pages, ...newSplits];
                  onUpdateContent(newPages);
                  setCurrentPage(book.pages.length);
                  onPageChange(book.pages.length);
                  setShowPasteModal(false);
                  setEnhanceNotice('Aggiunta nuova pagina con il testo incollato!');
                  setTimeout(() => setEnhanceNotice(null), 3500);
                }}
                className="w-full sm:flex-1 py-2.5 rounded-xl bg-zinc-900 border border-zinc-700 text-white font-bold text-xs hover:bg-zinc-800 active:scale-95 transition-all disabled:opacity-40"
              >
                Aggiungi come Nuova Pagina
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ===================== MODAL: SEGNALIBRI ===================== */}
      <BookmarksModal
        isOpen={showBookmarksModal}
        onClose={() => setShowBookmarksModal(false)}
        book={book}
        currentPage={currentPage}
        bookmarks={bookmarks}
        onSelectPage={(pageIdx) => changePage(pageIdx, isPlaying)}
        onAddBookmark={(pageIdx, note) => handleAddBookmark(pageIdx, note)}
        onRemoveBookmark={(bmId) => handleRemoveBookmark(bmId)}
        onUpdateBookmarkNote={(bmId, note) => handleUpdateBookmarkNote(bmId, note)}
      />

      {/* ===================== MODAL: ESPORTAZIONE AUDIO LIBRO ===================== */}
      <AudioExportModal
        isOpen={showAudioExportModal}
        onClose={() => setShowAudioExportModal(false)}
        book={book}
        currentPage={currentPage}
        settings={settings}
      />
    </div>
  );
};
