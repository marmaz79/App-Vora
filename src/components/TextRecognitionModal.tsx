import React from 'react';
import { RecognitionProgress } from '../services/bookTextRecognitionService';
import { Book } from '../types';
import { Sparkles, ScanText, FileText, X } from 'lucide-react';

interface TextRecognitionModalProps {
  isOpen: boolean;
  book: Book | null;
  progress: RecognitionProgress | null;
  onCancel: () => void;
}

export const TextRecognitionModal: React.FC<TextRecognitionModalProps> = ({
  isOpen,
  book,
  progress,
  onCancel,
}) => {
  if (!isOpen || !book) return null;

  const percent = progress?.percent ?? 10;
  const message = progress?.message || 'Avvio riconoscimento testo con OCR...';
  const isOcr = progress?.isOcr ?? true;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="ocr-recognition-title"
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4 animate-fade-in select-none font-sans"
    >
      <div className="bg-[#18181B] border-2 border-[#FFD23F]/40 rounded-3xl max-w-md w-full p-6 sm:p-7 shadow-2xl flex flex-col gap-5 text-white relative overflow-hidden animate-scale-in">
        {/* Decorative ambient top glow */}
        <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-transparent via-[#FFD23F] to-transparent animate-pulse" />

        {/* Top Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-[#FFD23F]/15 border border-[#FFD23F]/30 text-[#FFD23F] flex items-center justify-center shrink-0 shadow-accent-glow">
              <ScanText size={24} className="animate-pulse" />
            </div>
            <div>
              <div className="flex items-center gap-1.5 mb-1">
                <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-[#FFD23F] text-slate-950 uppercase tracking-wider">
                  {isOcr ? 'OCR ATTIVO' : 'ESTRAZIONE TESTO'}
                </span>
                <span className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider">
                  Vora Reader
                </span>
              </div>
              <h3
                id="ocr-recognition-title"
                className="text-base sm:text-lg font-black text-white truncate max-w-[240px] sm:max-w-[280px]"
              >
                {book.title}
              </h3>
            </div>
          </div>

          <button
            type="button"
            onClick={onCancel}
            aria-label="Annulla riconoscimento"
            className="w-8 h-8 rounded-full bg-zinc-800 hover:bg-zinc-700 text-zinc-400 hover:text-white flex items-center justify-center transition-all cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>

        {/* Central Scan Animation Banner */}
        <div className="w-full bg-black/60 rounded-2xl border border-zinc-800 p-4 flex flex-col items-center justify-center gap-3 relative overflow-hidden">
          <div className="w-full flex items-center justify-between text-xs text-zinc-400 font-bold px-1">
            <span className="flex items-center gap-1.5 text-zinc-300">
              <FileText size={14} className="text-[#FFD23F]" />
              <span>
                {progress?.current && progress?.total
                  ? `Pagina ${progress.current} di ${progress.total}`
                  : 'Preparazione documento...'}
              </span>
            </span>
            <span className="text-[#FFD23F] font-black text-sm">{percent}%</span>
          </div>

          {/* Progress Bar with Yellow Glow */}
          <div className="w-full h-3 bg-zinc-800 rounded-full overflow-hidden p-0.5 border border-zinc-700/50">
            <div
              className="h-full bg-gradient-to-r from-[#FFD23F] to-[#FFE066] rounded-full transition-all duration-300 shadow-accent-glow"
              style={{ width: `${Math.max(5, Math.min(100, percent))}%` }}
            />
          </div>

          {/* Live Message */}
          <p className="text-xs text-zinc-300 font-medium text-center line-clamp-2 min-h-[32px] flex items-center justify-center px-2">
            {message}
          </p>
        </div>

        {/* Feature Hint Box */}
        <div className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl bg-zinc-900/80 border border-zinc-800 text-[11px] text-zinc-400">
          <Sparkles size={16} className="text-[#FFD23F] shrink-0" />
          <span>
            Il file originale rimane intatto. Il riconoscimento testo abilita la sintesi vocale AI naturale e la lettura parola per parola.
          </span>
        </div>

        {/* Cancel Action */}
        <div className="flex justify-end pt-1">
          <button
            type="button"
            onClick={onCancel}
            className="px-4 py-2 rounded-xl text-xs font-bold text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors cursor-pointer"
          >
            Annulla riconoscimento
          </button>
        </div>
      </div>
    </div>
  );
};
