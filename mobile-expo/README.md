# Vora - Test su Dispositivo Reale con Expo Go

Questa cartella contiene il wrapper **React Native (Expo)** che apre l'app **Vora** su uno
smartphone reale (Android o iOS) dentro **Expo Go**.

Il wrapper non contiene una copia dell'app: carica nella WebView l'app web **in esecuzione sul
tuo computer**, sulla porta `3000`.

---

## Requisiti

- **Node.js 20+** e `npm`.
- **Expo Go** installato sul telefono. Il progetto usa **Expo SDK 58**, quindi serve una build di
  Expo Go per l'SDK 58: è quella distribuita attualmente dal Play Store (Android).
  Su **iPhone** l'Expo Go dell'App Store si ferma all'SDK 54: per SDK 55 e successivi serve una
  build di Expo Go via TestFlight (`eas go`), altrimenti usa Chrome/Safari sul telefono.
- Telefono e computer **sulla stessa rete Wi-Fi** (se la rete li isola, vedi il tunnel qui sotto).
- **Account Expo** su Expo CLI (`npx expo login`) e nell'app Expo Go, con lo stesso account: è
  richiesto da Expo Go su iPhone/iPad e dal tunnel dell'SDK 58 (vedi la sezione "L'app è privata").

---

## 🚀 Avvio in 3 passaggi

### 1. Avvia l'app web Vora (nella cartella principale del progetto)
```bash
npm install
npm run dev
```
Lascia il terminale aperto: l'app risponde su `http://localhost:3000` e sulla porta 3000
dell'indirizzo IP del computer.

### 2. Avvia il server Expo
```bash
cd mobile-expo
npm install
npx expo start
```

### 3. Inquadra il QR Code
- Su **Android**: apri **Expo Go** e tocca **"Scan QR code"**.
- Su **iPhone**: apri la **Fotocamera** e tocca la notifica che apre Expo Go.

Se il QR Code non si connette (rete che blocca il traffico locale, computer e telefono su reti
diverse), riavvia con il tunnel:
```bash
npm run start:tunnel
```

---

## Come viene scelto l'indirizzo caricato

1. `EXPO_PUBLIC_VORA_URL`, se impostata (es. `EXPO_PUBLIC_VORA_URL=https://vora.example.com npx expo start`);
2. altrimenti `http://<IP del computer che esegue Metro>:3000`, cioè la stessa macchina che serve
   il QR Code.

Se nessuno dei due è disponibile, l'app mostra una schermata di configurazione invece di restare
bianca. Gli errori di rete mostrano l'indirizzo usato e il pulsante **Riprova connessione**.

---

## ⚠️ Fotocamera: serve un indirizzo HTTPS

Lo scanner usa `getUserMedia`, disponibile solo in un contesto sicuro: `http://` su un IP di rete
locale **non** lo è. Per provare la scansione con la fotocamera reale indica un indirizzo HTTPS:

```bash
EXPO_PUBLIC_VORA_URL=https://<tuo-dominio-o-tunnel-https> npx expo start
```

Con l'indirizzo locale `http://` il resto dell'app (libreria, lettura, sintesi vocale) funziona, ma
il browser interno di Expo Go nasconde `navigator.mediaDevices`.

---

## 🆘 "L'app è privata" / Expo Go chiede di accedere

Expo Go non è un browser: apre un progetto solo se il QR è quello stampato da `npx expo start`
(nella cartella `mobile-expo`), cioè un indirizzo `exp://...`. Le cause più comuni:

1. **QR sbagliato.** Il QR della scheda "Smartphone (Chrome / Safari)" dell'app Vora è il link del
   sito web, non un progetto Expo: va aperto con Chrome/Safari, non con Expo Go.
2. **Account Expo.** Le versioni recenti di Expo Go (iPhone/iPad) aprono un progetto servito da un
   computer solo se Expo Go ed Expo CLI usano **lo stesso account**; anche il tunnel dell'SDK 58
   (`npm run start:tunnel`) richiede l'accesso. Verifica con `npx expo whoami`, accedi con
   `npx expo login`, poi in Expo Go tocca l'icona dell'account in alto a destra e accedi con lo
   stesso account. Infine premi **Try Again** sulla schermata di errore (non serve riavviare).
3. **Indirizzo non pubblico in `EXPO_PUBLIC_VORA_URL`.** Se punta a un'anteprima privata, che
   richiede il login del proprietario, la WebView riceve `403` e l'app resta bloccata: usa
   `http://<IP del computer>:3000` in locale o un deployment pubblico.

---

## Funzionalità verificate su dispositivo reale
- Fotocamera reale ad alta risoluzione per lo scanner con **OpenCV.js** (solo con indirizzo HTTPS).
- Sintesi vocale italiana sia tramite AI che tramite il motore vocale del dispositivo.
- Modalità scura OLED, pieno schermo senza barre del browser e supporto pulsante Indietro su Android.
