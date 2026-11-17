import React, { useState, useEffect } from 'react';
import {
  X,
  Download,
  FileAudio,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Play,
  Pause,
  RotateCcw,
  Sparkles,
  Volume2,
  Clock,
  HardDrive,
  FileText,
} from 'lucide-react';
import { Book, TtsSettings } from '../types';
import {
  exportBookToAudio,
  downloadAudioBlob,
  formatAudioDuration,
  formatAudioFileSize,
  AudioExportResult,
} from '../services/audioExportService';
import { AI_VOICE_LIST } from '../services/ttsService';

interface AudioExportModalProps {
  isOpen: boolean;
  onClose: () => void;
  book: Book;
  currentPage: number;
  settings?: TtsSettings;
}

export const AudioExportModal: React.FC<AudioExportModalProps> = ({
  isOpen,
  onClose,
  book,
  currentPage,
  settings,
}) => {
  const [scope, setScope] = useState<'current-page' | 'whole-book'>('current-page');
  const [selectedVoice, setSelectedVoice] = useState<string>(() => {
    if (settings?.voiceUri?.startsWith('gemini:')) {
      return settings.voiceUri.replace(/^gemini:/, '');
    }
    return 'Kore';
  });
  const [rate, setRate] = useState<number>(settings?.rate || 1.0);

  const [isExporting, setIsExporting] = useState<boolean>(false);
  const [progressStep, setProgressStep] = useState<string>('');
  const [progressPercent, setProgressPercent] = useState<number>(0);
  const [exportError, setExportError] = useState<string | null>(null);
  const [result, setResult] = useState<AudioExportResult | null>(null);

  // Audio player state for preview
  const [isPlayingPreview, setIsPlayingPreview] = useState<boolean>(false);
  const audioRef = React.useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    if (!isOpen) {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
      setIsPlayingPreview(false);
      setResult(null);
      setExportError(null);
      setIsExporting(false);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const totalPages = book.pages?.length || 1;
  const currentPageText = (book.pages && book.pages[currentPage]) || '';
  const wholeBookText = (book.pages || []).join(' ');

  const currentWords = (scope === 'current-page' ? currentPageText : wholeBookText)
    .split(/\s+/)
    .filter(Boolean).length;

  // Average reading speed: ~130 words per minute
  const estimatedDurationMinutes = Math.max(1, Math.ceil(currentWords / (130 * rate)));

  const handleStartExport = async () => {
    setIsExporting(true);
    setExportError(null);
    setProgressPercent(10);
    setProgressStep('Preparazione del testo...');

    try {
      const res = await exportBookToAudio(
        {
          book,
          scope,
          pageIndex: currentPage,
          voiceName: selectedVoice,
          rate,
        },
        (step, pct) => {
          setProgressStep(step);
          setProgressPercent(pct);
        }
      );

      setResult(res);
      setIsExporting(false);

      // Trigger instant download to user device
      downloadAudioBlob(res.blob, res.filename);
    } catch (err: any) {
      console.error('Errore esportazione audio:', err);
      setIsExporting(false);
      setExportError(err?.message || 'Si è verificato un errore durante l\'esportazione del file audio.');
    }
  };

  const handleTogglePreview = () => {
    if (!result?.blobUrl) return;

    if (!audioRef.current) {
      audioRef.current = new Audio(result.blobUrl);
      audioRef.current.onended = () => setIsPlayingPreview(false);
      audioRef.current.onerror = () => setIsPlayingPreview(false);
    }

    if (isPlayingPreview) {
      audioRef.current.pause();
      setIsPlayingPreview(false);
    } else {
      audioRef.current.play().then(() => {
        setIsPlayingPreview(true);
      }).catch((e) => {
        console.warn('Playback error:', e);
        setIsPlayingPreview(false);
      });
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="audio-export-title"
      className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-3 sm:p-4 select-none animate-fade-in font-sans"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-black border border-zinc-800 rounded-3xl max-w-lg w-full p-5 sm:p-6 shadow-2xl flex flex-col gap-4 text-white max-h-[90vh] overflow-y-auto animate-slide-up"
      >
        {/* Header */}
        <div className="flex items-start justify-between border-b border-zinc-800 pb-3.5 gap-3">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-[#FFD23F] text-slate-950 flex items-center justify-center shrink-0 shadow-accent-glow">
              <FileAudio size={22} className="stroke-[2.5]" />
            </div>
            <div className="min-w-0">
              <h3 id="audio-export-title" className="text-lg font-black text-white leading-tight truncate">
                Esporta in File Audio
              </h3>
              <p className="text-xs text-zinc-400 truncate mt-0.5 font-medium">
                Salva "{book.title}" nel tuo dispositivo
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="w-9 h-9 rounded-xl bg-zinc-900 border border-zinc-800 text-zinc-400 hover:text-white hover:bg-zinc-800 flex items-center justify-center transition-colors shrink-0 cursor-pointer"
            aria-label="Chiudi esportazione audio"
          >
            <X size={18} />
          </button>
        </div>

        {/* Content Body */}
        {!result ? (
          <div className="flex flex-col gap-4">
            {/* Scelta Ambito di Esportazione */}
            <div>
              <label className="text-xs font-bold uppercase tracking-wider text-zinc-400 block mb-2">
                Cosa desideri esportare?
              </label>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  disabled={isExporting}
                  onClick={() => setScope('current-page')}
                  className={`p-3 rounded-2xl border text-left transition-all flex flex-col gap-1 cursor-pointer ${
                    scope === 'current-page'
                      ? 'bg-zinc-900 border-[#FFD23F] text-white shadow-xs'
                      : 'bg-zinc-950 border-zinc-800 text-zinc-400 hover:border-zinc-700 hover:text-white'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-white flex items-center gap-1.5">
                      <FileText size={14} className={scope === 'current-page' ? 'text-[#FFD23F]' : 'text-zinc-500'} />
                      Pagina Corrente
                    </span>
                    {scope === 'current-page' && (
                      <span className="w-2 h-2 rounded-full bg-[#FFD23F] shadow-accent-glow" />
                    )}
                  </div>
                  <span className="text-[11px] text-zinc-400 font-medium">
                    Pagina {currentPage + 1} di {totalPages}
                  </span>
                </button>

                <button
                  type="button"
                  disabled={isExporting}
                  onClick={() => setScope('whole-book')}
                  className={`p-3 rounded-2xl border text-left transition-all flex flex-col gap-1 cursor-pointer ${
                    scope === 'whole-book'
                      ? 'bg-zinc-900 border-[#FFD23F] text-white shadow-xs'
                      : 'bg-zinc-950 border-zinc-800 text-zinc-400 hover:border-zinc-700 hover:text-white'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-white flex items-center gap-1.5">
                      <Sparkles size={14} className={scope === 'whole-book' ? 'text-[#FFD23F]' : 'text-zinc-500'} />
                      Tutto il Libro
                    </span>
                    {scope === 'whole-book' && (
                      <span className="w-2 h-2 rounded-full bg-[#FFD23F] shadow-accent-glow" />
                    )}
                  </div>
                  <span className="text-[11px] text-zinc-400 font-medium">
                    Tutte le {totalPages} {totalPages === 1 ? 'pagina' : 'pagine'}
                  </span>
                </button>
              </div>
            </div>

            {/* Voce di Lettura */}
            <div>
              <label className="text-xs font-bold uppercase tracking-wider text-zinc-400 block mb-2">
                Voce Narrante (Gemini AI TTS)
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {AI_VOICE_LIST.map((v) => {
                  const voiceKey = v.uri.replace(/^gemini:/, '');
                  const isSelected = selectedVoice.toLowerCase() === voiceKey.toLowerCase();
                  return (
                    <button
                      key={v.uri}
                      type="button"
                      disabled={isExporting}
                      onClick={() => setSelectedVoice(voiceKey)}
                      className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer flex flex-col gap-0.5 ${
                        isSelected
                          ? 'bg-zinc-900 border-[#FFD23F] text-white'
                          : 'bg-zinc-950 border-zinc-800 text-zinc-400 hover:border-zinc-700 hover:text-white'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-white truncate">{voiceKey}</span>
                        {isSelected && <span className="w-1.5 h-1.5 rounded-full bg-[#FFD23F]" />}
                      </div>
                      <span className="text-[10px] text-zinc-500 truncate">{v.gender}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Velocità di Riproduzione */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <label className="text-xs font-bold uppercase tracking-wider text-zinc-400 block">
                  Velocità Vocale
                </label>
                <span className="text-xs font-mono font-bold text-[#FFD23F]">{rate}x</span>
              </div>
              <div className="grid grid-cols-4 gap-2">
                {[0.85, 1.0, 1.25, 1.5].map((r) => (
                  <button
                    key={r}
                    type="button"
                    disabled={isExporting}
                    onClick={() => setRate(r)}
                    className={`py-1.5 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                      rate === r
                        ? 'bg-[#FFD23F] text-slate-950 border-[#FFD23F] font-black'
                        : 'bg-zinc-950 border-zinc-800 text-zinc-400 hover:text-white'
                    }`}
                  >
                    {r}x
                  </button>
                ))}
              </div>
            </div>

            {/* Dettagli e Stime */}
            <div className="bg-zinc-900/80 border border-zinc-800 rounded-2xl p-3.5 flex items-center justify-between text-xs text-zinc-300">
              <div className="flex items-center gap-2">
                <Clock size={16} className="text-[#FFD23F] shrink-0" />
                <span>Durata stimata: <strong>~{estimatedDurationMinutes} min</strong></span>
              </div>
              <div className="flex items-center gap-2">
                <HardDrive size={16} className="text-[#2BA8A2] shrink-0" />
                <span>Formato: <strong>WAV (Audio Studio)</strong></span>
              </div>
            </div>

            {/* Errore eventuale */}
            {exportError && (
              <div className="p-3 rounded-2xl bg-red-950/60 border border-red-700/60 text-xs font-bold text-red-300 flex items-start gap-2.5">
                <AlertCircle size={18} className="text-red-400 shrink-0 mt-0.5" />
                <span className="leading-relaxed">{exportError}</span>
              </div>
            )}

            {/* Barra di avanzamento durante l'esportazione */}
            {isExporting && (
              <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4 flex flex-col gap-2.5 animate-fade-in">
                <div className="flex items-center justify-between text-xs font-bold">
                  <span className="flex items-center gap-2 text-white">
                    <Loader2 size={16} className="animate-spin text-[#FFD23F]" />
                    <span>{progressStep || 'Generazione file audio in corso...'}</span>
                  </span>
                  <span className="text-[#FFD23F] font-mono">{progressPercent}%</span>
                </div>
                <div className="w-full bg-zinc-800 h-2.5 rounded-full overflow-hidden">
                  <div
                    className="bg-[#FFD23F] h-full transition-all duration-300 rounded-full"
                    style={{ width: `${progressPercent}%` }}
                  />
                </div>
                <p className="text-[11px] text-zinc-400">
                  La sintesi vocale sta convertendo il testo in un file audio WAV masterizzato ad alta fedeltà.
                </p>
              </div>
            )}

            {/* Pulsante Azione Principale */}
            <button
              type="button"
              disabled={isExporting}
              onClick={handleStartExport}
              className="min-h-[50px] w-full px-5 py-3 rounded-2xl bg-[#FFD23F] hover:bg-[#FFE47A] active:scale-95 disabled:opacity-50 text-slate-950 font-black text-sm flex items-center justify-center gap-2.5 shadow-accent-glow transition-all cursor-pointer"
            >
              {isExporting ? (
                <>
                  <Loader2 size={20} className="animate-spin text-slate-950" />
                  <span>Esportazione in corso...</span>
                </>
              ) : (
                <>
                  <Download size={20} className="stroke-[2.5]" />
                  <span>Genera e Salva File Audio (.wav)</span>
                </>
              )}
            </button>
          </div>
        ) : (
          /* Schermata di Successo & Ascolto / Download */
          <div className="flex flex-col gap-4 animate-fade-in py-1">
            <div className="p-4 rounded-2xl bg-zinc-900 border border-emerald-500/40 flex items-start gap-3.5">
              <div className="w-10 h-10 rounded-xl bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 flex items-center justify-center shrink-0">
                <CheckCircle2 size={24} />
              </div>
              <div className="min-w-0 flex-1">
                <h4 className="text-sm font-black text-white leading-tight">
                  File audio generato con successo!
                </h4>
                <p className="text-xs text-zinc-300 mt-1">
                  Il download è stato avviato automaticamente nel tuo dispositivo.
                </p>
              </div>
            </div>

            {/* Scheda File con Dettagli */}
            <div className="bg-zinc-950 border border-zinc-800 rounded-2xl p-4 flex flex-col gap-3">
              <div className="flex items-center justify-between border-b border-zinc-800 pb-2.5">
                <span className="text-xs text-zinc-400 font-bold uppercase">Nome File</span>
                <span className="text-xs font-mono font-bold text-white truncate max-w-[240px]">
                  {result.filename}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="flex flex-col">
                  <span className="text-zinc-500 font-bold uppercase text-[10px]">Dimensioni</span>
                  <span className="text-sm font-bold text-white">
                    {formatAudioFileSize(result.fileSizeBytes)}
                  </span>
                </div>
                <div className="flex flex-col">
                  <span className="text-zinc-500 font-bold uppercase text-[10px]">Durata Audio</span>
                  <span className="text-sm font-bold text-[#FFD23F]">
                    {formatAudioDuration(result.durationSeconds)}
                  </span>
                </div>
              </div>

              {/* Player Audio Integrato per ascoltare subito l'anteprima */}
              <div className="pt-2 border-t border-zinc-800 flex items-center gap-3">
                <button
                  type="button"
                  onClick={handleTogglePreview}
                  className="w-11 h-11 rounded-full bg-[#FFD23F] text-slate-950 hover:bg-[#FFE47A] flex items-center justify-center active:scale-95 transition-all shadow-accent-glow shrink-0 cursor-pointer"
                  title={isPlayingPreview ? "Pausa anteprima" : "Ascolta anteprima"}
                  aria-label={isPlayingPreview ? "Pausa anteprima" : "Ascolta anteprima"}
                >
                  {isPlayingPreview ? (
                    <Pause size={20} className="fill-current" />
                  ) : (
                    <Play size={20} className="fill-current translate-x-0.5" />
                  )}
                </button>
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-bold text-white truncate">
                    {isPlayingPreview ? 'Riproduzione in corso...' : 'Ascolta l\'audio generato'}
                  </p>
                  <p className="text-[11px] text-zinc-400">
                    Voce AI: {result.voiceName} · Formato WAV
                  </p>
                </div>
              </div>
            </div>

            {/* Pulsanti Azione Post-Download */}
            <div className="flex items-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => downloadAudioBlob(result.blob, result.filename)}
                className="flex-1 min-h-[46px] px-4 py-2.5 rounded-2xl bg-zinc-800 hover:bg-zinc-700 active:scale-95 text-white font-bold text-xs flex items-center justify-center gap-2 border border-zinc-700 transition-all cursor-pointer"
              >
                <Download size={16} />
                <span>Scarica di nuovo</span>
              </button>

              <button
                type="button"
                onClick={onClose}
                className="flex-1 min-h-[46px] px-4 py-2.5 rounded-2xl bg-[#FFD23F] hover:bg-[#FFE47A] active:scale-95 text-slate-950 font-black text-xs flex items-center justify-center gap-2 shadow-accent-glow transition-all cursor-pointer"
              >
                <span>Fatto</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
