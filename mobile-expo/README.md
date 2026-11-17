# Vora - Test su Dispositivo Reale con Expo Go

Questa cartella contiene l'applicazione nativa **React Native (Expo)** per testare l'app **Vora** su qualsiasi smartphone reale (Android o iOS) tramite **Expo Go**.

---

## 🚀 Guida Rapida in 3 Passaggi

### 1. Installa l'app "Expo Go" sul tuo smartphone
- **Android**: Scarica [Expo Go dal Google Play Store](https://play.google.com/store/apps/details?id=host.exp.exponent)
- **iPhone / iPad**: Scarica [Expo Go dall'App Store](https://apps.apple.com/app/expo-go/id982107779)

### 2. Avvia il server Expo sul tuo computer
Apri il terminale nella cartella `mobile-expo`:
```bash
cd mobile-expo
npm install
npx expo start
```

### 3. Inquadra il QR Code
- Su **Android**: Apri l'app **Expo Go** e tocca **"Scan QR code"**.
- Su **iPhone**: Apri semplicemente l'app **Fotocamera** nativa di iOS e tocca la notifica per aprire l'app in Expo Go.

---

## ✨ Funzionalità abilitate su dispositivo reale:
- Fotocamera reale ad alta risoluzione per lo scanner con **OpenCV.js** e ritaglio prospettico automatico.
- Sintesi vocale italiana naturale sia tramite AI che tramite il motore vocale del dispositivo.
- Modalità scura OLED, pieno schermo senza barre del browser e supporto pulsante Indietro su Android.
