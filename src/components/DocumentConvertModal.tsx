import React, { useEffect, useRef, useState } from 'react';
import { X, FileText, FileType2, ArrowLeftRight, Download, Loader2, AlertCircle, CheckCircle2, Upload } from 'lucide-react';
import {
  documentConvertService,
  DirezioneConversione,
  RisultatoConversione,
} from '../services/documentConvertService';

interface DocumentConvertModalProps {
  isOpen: boolean;
  onClose: () => void;
}

/**
 * Modale di conversione documenti: PDF → DOCX e DOCX → PDF, sempre nel browser.
 */
export const DocumentConvertModal: React.FC<DocumentConvertModalProps> = ({ isOpen, onClose }) => {
  const [direzione, setDirezione] = useState<DirezioneConversione>('pdf-docx');
  const [file, setFile] = useState<File | null>(null);
  const [inCorso, setInCorso] = useState(false);
  const [messaggio, setMessaggio] = useState<string>('');
  const [errore, setErrore] = useState<string | null>(null);
  const [risultato, setRisultato] = useState<RisultatoConversione | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      setDirezione('pdf-docx');
      setFile(null);
      setInCorso(false);
      setMessaggio('');
      setErrore(null);
      setRisultato(null);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const accetta = direzione === 'pdf-docx' ? '.pdf,application/pdf' : '.docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document';
  const descrizioneFile = direzione === 'pdf-docx' ? 'PDF da convertire in Word (.docx)' : 'Documento Word (.docx) da convertire in PDF';

  const cambiaDirezione = (nuova: DirezioneConversione) => {
    setDirezione(nuova);
    setFile(null);
    setRisultato(null);
    setErrore(null);
    setMessaggio('');
    if (inputRef.current) inputRef.current.value = '';
  };

  const selezionaFile = (scelto: File | null) => {
    setFile(scelto);
    setRisultato(null);
    setErrore(null);
    setMessaggio('');
  };

  const gestisciSceltaFile = (evento: React.ChangeEvent<HTMLInputElement>) => {
    const scelto = evento.target.files?.[0] || null;
    selezionaFile(scelto);
    // Azzeriamo il valore dell'input per poter riselezionare lo stesso file
    evento.target.value = '';
  };

  const avviaConversione = async () => {
    if (!file || inCorso) return;
    setInCorso(true);
    setErrore(null);
    setRisultato(null);
    setMessaggio('Preparazione della conversione...');

    try {
      const esito = await documentConvertService.convert(file, direzione, setMessaggio);
      setRisultato(esito);
      setMessaggio('Conversione completata');
      documentConvertService.download(esito.blob, esito.fileName);
    } catch (err: any) {
      console.error('Errore conversione documento:', err);
      setErrore(err?.message || 'Errore durante la conversione del documento.');
      setMessaggio('');
    } finally {
      setInCorso(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-3 sm:p-5 animate-fade-in select-none font-sans"
      onClick={onClose}
    >
      <div
        className="bg-white dark:bg-black/95 border-2 border-[#2BA8A2]/30 dark:border-none rounded-t-3xl sm:rounded-3xl max-w-lg w-full p-4 sm:p-6 shadow-card flex flex-col gap-4 text-slate-800 dark:text-white max-h-[92vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Intestazione */}
        <div className="flex items-center justify-between pb-3 border-b-2 border-dashed border-[#2BA8A2]/20 dark:border-none shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-[#E8F6F5] dark:bg-transparent border-2 border-[#2BA8A2]/30 dark:border-none flex items-center justify-center text-[#1E8C86] dark:text-white shrink-0">
              <ArrowLeftRight size={20} />
            </div>
            <div className="min-w-0">
              <h3 className="text-base font-black text-[#1E8C86] dark:text-white leading-tight">
                Converti documento
              </h3>
              <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-300">
                PDF ↔ DOCX, senza caricare nulla sul server
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label="Chiudi"
            className="w-9 h-9 rounded-full bg-[#E8F6F5] dark:bg-white/10 text-[#1E8C86] dark:text-white flex items-center justify-center active:scale-95 cursor-pointer border-none shrink-0"
          >
            <X size={18} />
          </button>
        </div>

        {/* Scelta direzione */}
        <div className="grid grid-cols-2 gap-2" role="group" aria-label="Direzione della conversione">
          <button
            type="button"
            onClick={() => cambiaDirezione('pdf-docx')}
            className={`min-h-[64px] rounded-2xl border-2 px-2 py-2.5 flex flex-col items-center justify-center gap-1 font-black text-[11px] transition-all active:scale-95 cursor-pointer ${
              direzione === 'pdf-docx'
                ? 'bg-[#2BA8A2] text-white border-[#2BA8A2]'
                : 'bg-[#FFF8E7] dark:bg-transparent text-slate-700 dark:text-white border-[#2BA8A2]/30 dark:border-white/30'
            }`}
          >
            <FileText size={18} />
            <span>PDF → Word</span>
          </button>
          <button
            type="button"
            onClick={() => cambiaDirezione('docx-pdf')}
            className={`min-h-[64px] rounded-2xl border-2 px-2 py-2.5 flex flex-col items-center justify-center gap-1 font-black text-[11px] transition-all active:scale-95 cursor-pointer ${
              direzione === 'docx-pdf'
                ? 'bg-[#2BA8A2] text-white border-[#2BA8A2]'
                : 'bg-[#FFF8E7] dark:bg-transparent text-slate-700 dark:text-white border-[#2BA8A2]/30 dark:border-white/30'
            }`}
          >
            <FileType2 size={18} />
            <span>Word → PDF</span>
          </button>
        </div>

        {/* Selezione file: la label apre il selettore nativo, più affidabile del click via JavaScript
            su un input display:none (che iOS e la WebView di Expo Go spesso ignorano) */}
        <label
          htmlFor="vora-converti-file"
          className="border-2 border-dashed border-[#2BA8A2]/40 hover:border-[#2BA8A2] rounded-2xl p-4 flex flex-col items-center justify-center gap-1.5 cursor-pointer transition-colors bg-[#EFF8F7] dark:bg-transparent hover:bg-[#E8F6F5] dark:hover:bg-white/5 text-center"
        >
          <input
            id="vora-converti-file"
            ref={inputRef}
            type="file"
            accept={accetta}
            onChange={gestisciSceltaFile}
            className="sr-only"
          />
          <Upload size={20} className="text-[#1E8C86] dark:text-white" />
          <span className="text-xs font-black text-slate-800 dark:text-white">
            {file ? file.name : descrizioneFile}
          </span>
          <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-300">
            {file ? `${Math.max(1, Math.round(file.size / 1024))} KB · tocca per cambiare file` : 'Tocca per scegliere il file'}
          </span>
        </label>

        {/* Avanzamento / errore / risultato */}
        {inCorso && (
          <div className="flex items-center gap-2 text-xs font-bold text-[#1E8C86] dark:text-white bg-[#FFD23F]/20 border-2 border-[#FFD23F] rounded-2xl px-3 py-2.5">
            <Loader2 size={16} className="animate-spin shrink-0" />
            <span>{messaggio || 'Conversione in corso...'}</span>
          </div>
        )}

        {errore && (
          <div className="flex items-start gap-2 text-xs font-bold text-[#D45233] dark:text-[#FFA085] bg-[#FFF8E7] dark:bg-[#2A1815] border-2 border-[#EF6C4A] rounded-2xl px-3 py-2.5">
            <AlertCircle size={16} className="shrink-0 mt-0.5" />
            <span>{errore}</span>
          </div>
        )}

        {risultato && !inCorso && (
          <div className="flex flex-col gap-2 bg-[#E8F6F5] dark:bg-white/5 border-2 border-[#2BA8A2]/30 dark:border-none rounded-2xl px-3 py-2.5">
            <div className="flex items-center gap-2 text-xs font-black text-[#1E8C86] dark:text-white">
              <CheckCircle2 size={16} className="shrink-0" />
              <span className="truncate">{risultato.fileName}</span>
            </div>
            <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
              {risultato.dettaglio} · {risultato.parole.toLocaleString('it-IT')} parole
            </span>
            <button
              type="button"
              onClick={() => documentConvertService.download(risultato.blob, risultato.fileName)}
              className="mt-1 min-h-[40px] rounded-full bg-[#FFD23F] hover:bg-[#FFE47A] text-slate-900 font-black text-xs flex items-center justify-center gap-1.5 active:scale-95 transition-all cursor-pointer border-none"
            >
              <Download size={15} />
              <span>Scarica di nuovo</span>
            </button>
          </div>
        )}

        <button
          type="button"
          onClick={avviaConversione}
          disabled={!file || inCorso}
          className={`min-h-[46px] rounded-full font-black text-sm flex items-center justify-center gap-2 transition-all border-none ${
            !file || inCorso
              ? 'bg-slate-300 dark:bg-white/10 text-slate-500 dark:text-slate-400 cursor-not-allowed'
              : 'bg-[#2BA8A2] hover:bg-[#1E8C86] text-white active:scale-95 cursor-pointer'
          }`}
        >
          {inCorso ? <Loader2 size={17} className="animate-spin" /> : <ArrowLeftRight size={17} />}
          <span>{direzione === 'pdf-docx' ? 'Converti in Word' : 'Converti in PDF'}</span>
        </button>

        <p className="text-[10px] font-semibold text-slate-500 dark:text-slate-300 leading-relaxed">
          La conversione avviene nel dispositivo. Il PDF generato contiene il testo del documento
          Word senza immagini; il documento Word generato contiene il testo del PDF, senza la
          formattazione originale.
        </p>
      </div>
    </div>
  );
};
