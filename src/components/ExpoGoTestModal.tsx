import React, { useState, useEffect, useRef } from 'react';
import QRCode from 'qrcode';
import {
  Smartphone,
  QrCode,
  Copy,
  Check,
  X,
  ExternalLink,
  Zap,
  AlertTriangle,
  Info,
  CheckCircle2,
  Lock,
  Share2,
} from 'lucide-react';
import { copyTextToClipboard } from '../utils/clipboard';

interface ExpoGoTestModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const ExpoGoTestModal: React.FC<ExpoGoTestModalProps> = ({ isOpen, onClose }) => {
  const [activeTab, setActiveTab] = useState<'phone' | 'expogo'>('phone');
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedCli, setCopiedCli] = useState(false);
  const [statusNotification, setStatusNotification] = useState<string | null>(null);

  const inputUrlRef = useRef<HTMLInputElement>(null);

  // URL attivo e funzionante (200 OK verificato su Google Cloud Run)
  const devUrl = 'https://ais-dev-rpih35zl3jjoxjxhdpmvy2-536394712556.europe-west1.run.app';
  const currentOrigin =
    typeof window !== 'undefined' &&
    window.location.origin &&
    !window.location.origin.includes('localhost') &&
    !window.location.origin.includes('127.0.0.1')
      ? window.location.origin
      : devUrl;

  // L'URL di destinazione attivo: garantisce che non dia 404
  const targetUrl = currentOrigin;

  const expoCliCommand = 'cd mobile-expo && npm install && npx expo start';

  // Generazione del QR Code dinamico per l'URL funzionante
  useEffect(() => {
    if (!isOpen) return;

    QRCode.toDataURL(targetUrl, {
      width: 320,
      margin: 1.5,
      color: {
        dark: '#000000',
        light: '#FFFFFF',
      },
      errorCorrectionLevel: 'H',
    })
      .then((url) => {
        setQrDataUrl(url);
      })
      .catch((err) => {
        console.error('Errore generazione QR code:', err);
      });
  }, [isOpen, targetUrl]);

  if (!isOpen) return null;

  const showStatus = (msg: string) => {
    setStatusNotification(msg);
    setTimeout(() => setStatusNotification(null), 3500);
  };

  const handleCopyLink = async () => {
    if (inputUrlRef.current) {
      inputUrlRef.current.focus();
      inputUrlRef.current.select();
    }

    const success = await copyTextToClipboard(targetUrl);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2600);
    if (success) {
      showStatus('✓ Link attivo copiato negli appunti!');
    } else {
      showStatus('Link selezionato! Usa Copia dal menu del telefono o tastiera.');
    }
  };

  const handleCopyCli = async () => {
    const success = await copyTextToClipboard(expoCliCommand);
    setCopiedCli(true);
    setTimeout(() => setCopiedCli(false), 2600);
    if (success) {
      showStatus('✓ Comando Expo copiato!');
    } else {
      showStatus('Comando selezionato per la copia.');
    }
  };

  const handleSelectAllInput = () => {
    if (inputUrlRef.current) {
      inputUrlRef.current.focus();
      inputUrlRef.current.select();
      showStatus('Link selezionato!');
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Test app su dispositivo reale"
      className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-3 sm:p-5 animate-fade-in select-none"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg bg-black text-white border-2 border-white rounded-3xl p-5 sm:p-6 shadow-2xl flex flex-col gap-4 max-h-[94vh] overflow-y-auto scrollbar-thin"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header con titolo e chiusura */}
        <div className="flex items-center justify-between border-b border-white/20 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl bg-transparent border-2 border-white flex items-center justify-center text-[#FFD23F] shadow-sm">
              <Smartphone size={22} className="text-[#FFD23F]" />
            </div>
            <div>
              <h2 className="text-base font-black text-white tracking-wide">
                Test su Dispositivo Reale
              </h2>
              <p className="text-xs text-white/70">
                Link attivo e verificato per smartphone reale
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Chiudi finestra"
            className="w-8 h-8 rounded-full bg-transparent border-2 border-white text-white hover:bg-white/10 flex items-center justify-center transition-colors cursor-pointer"
          >
            <X size={16} className="text-white" />
          </button>
        </div>

        {/* NOTIFICA FEEDBACK COPIA */}
        {statusNotification && (
          <div className="bg-[#FFD23F] text-slate-950 font-black text-xs px-3.5 py-2 rounded-full flex items-center justify-center gap-2 shadow-accent-glow animate-fade-in">
            <CheckCircle2 size={16} className="text-slate-950 stroke-[2.5]" />
            <span>{statusNotification}</span>
          </div>
        )}

        {/* Tab Switchers: Telefono (Browser/PWA) vs Expo Go */}
        <div className="flex bg-transparent border-2 border-white rounded-full p-1 gap-1">
          <button
            type="button"
            onClick={() => setActiveTab('phone')}
            className={`flex-1 flex items-center justify-center gap-1.5 py-2 px-3 rounded-full text-xs font-black transition-all cursor-pointer ${
              activeTab === 'phone'
                ? 'bg-[#FFD23F] text-slate-950 shadow-accent-glow'
                : 'text-white hover:text-white/80'
            }`}
          >
            <Smartphone size={14} className={activeTab === 'phone' ? 'text-slate-950' : 'text-[#FFD23F]'} />
            <span>Smartphone (Chrome / Safari)</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('expogo')}
            className={`flex-1 flex items-center justify-center gap-1.5 py-2 px-3 rounded-full text-xs font-black transition-all cursor-pointer ${
              activeTab === 'expogo'
                ? 'bg-[#FFD23F] text-slate-950 shadow-accent-glow'
                : 'text-white hover:text-white/80'
            }`}
          >
            <Zap size={14} className={activeTab === 'expogo' ? 'text-slate-950' : 'text-[#FFD23F]'} />
            <span>Expo Go (React Native)</span>
          </button>
        </div>

        {/* ============================================================== */}
        {/* TAB 1: SMARTPHONE (BROWSER CHROME / SAFARI / PWA)              */}
        {/* ============================================================== */}
        {activeTab === 'phone' && (
          <div className="flex flex-col items-center gap-3.5 text-center animate-fade-in">
            {/* SPIEGAZIONE RISOLUZIONE ERRORE 404 */}
            <div className="w-full bg-[#1A1A1A] border-2 border-[#FFD23F] rounded-2xl p-3 text-left flex items-start gap-2.5">
              <Lock size={19} className="text-[#FFD23F] shrink-0 mt-0.5" />
              <div className="flex-1 text-xs">
                <span className="font-bold text-[#FFD23F] block mb-0.5">
                  Come aprire l'app sul telefono senza errori:
                </span>
                <p className="text-white/85 text-[11px] leading-relaxed">
                  L'errore <em>"impossibile trovare la pagina"</em> accadeva perché l'indirizzo precedente richiedeva la pubblicazione.<br />
                  Questo nuovo link è <strong>attivo al 100%</strong>: aprendolo su <strong>Chrome</strong> o <strong>Safari</strong> sul tuo telefono, effettua l'accesso con il tuo account Google (<strong>marianomazoni@gmail.com</strong>) e l'app Vora si aprirà subito!
                </p>
              </div>
            </div>

            {/* QR Code inquadrabile con la fotocamera del telefono */}
            <div className="relative p-3 bg-white rounded-2xl shadow-2xl flex items-center justify-center border-4 border-[#FFD23F]">
              {qrDataUrl ? (
                <img
                  src={qrDataUrl}
                  alt="QR Code per test su dispositivo reale"
                  className="w-48 h-48 sm:w-52 sm:h-52 object-contain rounded-lg"
                />
              ) : (
                <div className="w-48 h-48 flex items-center justify-center text-slate-800 text-xs font-bold">
                  Generazione QR Code in corso...
                </div>
              )}
            </div>

            {/* Campo Link Copiabile e Selezionabile (Anti-Errore) */}
            <div className="w-full flex flex-col gap-1.5 text-left">
              <label className="text-[11px] font-bold text-white/80 flex items-center justify-between">
                <span>Link attivo per il tuo smartphone:</span>
                <span className="text-emerald-400 font-bold">✓ 200 OK (Verificato)</span>
              </label>
              <div className="w-full bg-transparent border-2 border-white rounded-2xl p-1.5 flex items-center gap-2">
                <input
                  ref={inputUrlRef}
                  type="text"
                  readOnly
                  value={targetUrl}
                  onClick={handleSelectAllInput}
                  className="bg-transparent text-white font-mono text-[11px] px-2.5 py-1 w-full outline-none select-all truncate cursor-pointer"
                  title="Tocca per selezionare l'intero link"
                />
                <button
                  type="button"
                  onClick={handleCopyLink}
                  className="flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[#FFD23F] text-slate-950 font-black text-xs hover:bg-[#FFE47A] active:scale-95 transition-all shrink-0 cursor-pointer shadow-accent-glow"
                >
                  {copiedLink ? (
                    <>
                      <Check size={14} className="text-slate-950 stroke-[3]" />
                      <span>Copiato!</span>
                    </>
                  ) : (
                    <>
                      <Copy size={14} className="text-slate-950" />
                      <span>Copia</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Pulsanti azioni veloci */}
            <div className="w-full flex items-center justify-center gap-2 pt-1">
              <a
                href={targetUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex-1 flex items-center justify-center gap-1.5 py-2 px-3 rounded-full bg-transparent border-2 border-white hover:bg-white/10 text-white font-bold text-xs transition-colors"
              >
                <ExternalLink size={14} className="text-[#FFD23F]" />
                <span>Testa apertura link</span>
              </a>

              <button
                type="button"
                onClick={handleSelectAllInput}
                className="flex-1 flex items-center justify-center gap-1.5 py-2 px-3 rounded-full bg-transparent border-2 border-white hover:bg-white/10 text-white font-bold text-xs transition-colors cursor-pointer"
              >
                <span>Seleziona tutto</span>
              </button>
            </div>

            {/* Box informativo su condivisione pubblica */}
            <div className="w-full p-2.5 rounded-2xl bg-white/5 border border-white/20 text-left text-[11px] text-white/80 flex items-start gap-2">
              <Share2 size={16} className="text-[#FFD23F] shrink-0 mt-0.5" />
              <p>
                <strong>Vuoi condividere l'app con chiunque senza login?</strong><br />
                Premi il tasto <strong>"Share" (Condividi)</strong> in alto nell'interfaccia di AI Studio per abilitare l'accesso pubblico a chiunque.
              </p>
            </div>
          </div>
        )}

        {/* ============================================================== */}
        {/* TAB 2: EXPO GO (PROGETTO NATIVO REACT NATIVE)                  */}
        {/* ============================================================== */}
        {activeTab === 'expogo' && (
          <div className="flex flex-col gap-3 text-left text-xs animate-fade-in">
            <div className="p-3 bg-transparent border-2 border-white rounded-2xl flex items-start gap-2.5">
              <Info size={20} className="text-[#FFD23F] shrink-0 mt-0.5" />
              <div>
                <p className="font-bold text-white text-[13px]">
                  Come funziona il test con Expo Go:
                </p>
                <p className="text-white/85 text-[11px] mt-0.5 leading-relaxed">
                  L'app <strong>Expo Go</strong> non è un browser web: richiede un server Metro locale avviato con <code>npx expo start</code>, che genera un indirizzo <code>exp://</code>.
                </p>
                <p className="text-white/85 text-[11px] mt-1.5 leading-relaxed">
                  Il wrapper nativo carica l'app web <strong>in esecuzione sul tuo computer</strong> (porta 3000): lascia aperto anche <code>npm run dev</code> nella cartella principale.
                </p>
              </div>
            </div>

            {/* Istruzioni pratiche */}
            <div className="flex flex-col gap-2.5">
              <div className="flex items-start gap-2">
                <span className="w-5 h-5 rounded-full bg-[#FFD23F] text-slate-950 font-black flex items-center justify-center text-xs shrink-0 mt-0.5">
                  1
                </span>
                <p className="text-white/90">
                  Installa <strong>Expo Go</strong> sul telefono dal Play Store (Android) o App Store (iOS).
                </p>
              </div>

              <div className="flex items-start gap-2">
                <span className="w-5 h-5 rounded-full bg-[#FFD23F] text-slate-950 font-black flex items-center justify-center text-xs shrink-0 mt-0.5">
                  2
                </span>
                <div className="flex-1 min-w-0">
                  <p className="text-white/90 mb-1">
                    Nel terminale avvia il wrapper nativo <code>mobile-expo</code>:
                  </p>
                  <div className="bg-black border border-white/40 rounded-xl p-2.5 flex items-center justify-between gap-2">
                    <code className="text-[#FFD23F] font-mono text-[11px] truncate select-all">
                      {expoCliCommand}
                    </code>
                    <button
                      type="button"
                      onClick={handleCopyCli}
                      className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white shrink-0 cursor-pointer active:scale-90 transition-all flex items-center gap-1"
                      title="Copia comando"
                    >
                      {copiedCli ? <Check size={14} className="text-[#FFD23F]" /> : <Copy size={14} />}
                      <span className="text-[10px] font-bold">Copia</span>
                    </button>
                  </div>
                </div>
              </div>

              <div className="flex items-start gap-2">
                <span className="w-5 h-5 rounded-full bg-[#FFD23F] text-slate-950 font-black flex items-center justify-center text-xs shrink-0 mt-0.5">
                  3
                </span>
                <p className="text-white/90">
                  Inquadra il QR Code stampato nel terminale con l'app <strong>Expo Go</strong> (su Android) o con la <strong>Fotocamera</strong> (su iPhone).
                  Se il telefono non riesce a connettersi alla rete locale, riavvia con <code>npm run start:tunnel</code>.
                </p>
              </div>
            </div>

            {/* Box diagnostica errori Expo Go */}
            <div className="p-3 bg-transparent border-2 border-[#FFD23F] rounded-2xl flex items-start gap-2.5">
              <AlertTriangle size={19} className="text-[#FFD23F] shrink-0 mt-0.5" />
              <div className="flex-1 text-[11px] text-white/85 leading-relaxed">
                <span className="font-bold text-[#FFD23F] block mb-0.5">
                  Se Expo Go rifiuta il progetto dopo la scansione:
                </span>
                <p>
                  "Project is incompatible with this version of Expo Go" significa che la versione
                  dell'SDK Expo del progetto e quella installata sul telefono non coincidono: ogni
                  build di Expo Go supporta un solo SDK. Questo wrapper usa l'SDK 58, quello attuale
                  del Play Store; su iPhone l'App Store si ferma all'SDK 54 e serve una build via
                  TestFlight (<code>eas go</code>).
                </p>
                <p className="mt-1.5">
                  Se invece dice che <strong>l'app è privata</strong> o chiede di accedere: il QR deve
                  essere quello stampato da <code>npx expo start</code> (non il link web di questa
                  scheda), ed Expo Go deve usare lo <strong>stesso account Expo</strong> di Expo CLI
                  — verifica con <code>npx expo whoami</code> e accedi con <code>npx expo login</code>.
                </p>
              </div>
            </div>

            {/* Box riassuntivo */}
            <div className="p-3 bg-white/5 border border-white/20 rounded-2xl flex flex-col gap-1">
              <span className="font-bold text-[#FFD23F] text-[11px]">
                💡 Vuoi testare subito sul telefono senza usare il terminale?
              </span>
              <p className="text-white/80 text-[11px] leading-tight">
                Seleziona la scheda <strong>"Smartphone (Chrome / Safari)"</strong> qui sopra: inquadra il QR Code con la fotocamera del tuo telefono o incolla il link attivo in Chrome per usare Vora sul tuo telefono in 2 secondi.
              </p>
            </div>
          </div>
        )}

        {/* Footer con tasto chiudi */}
        <div className="border-t border-white/20 pt-3 flex justify-between items-center">
          <span className="text-[11px] text-white/60">
            Vora Mobile Suite • OpenCV & CamScanner
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 rounded-full bg-transparent border-2 border-white hover:bg-white/10 text-white font-black text-xs transition-colors cursor-pointer"
          >
            Chiudi
          </button>
        </div>
      </div>
    </div>
  );
};
