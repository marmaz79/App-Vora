import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  BackHandler,
  NativeModules,
  Platform,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { WebView } from 'react-native-webview';

// Porta su cui gira l'app web Vora (npm run dev nella cartella principale del progetto).
const PORTA_VORA = 3000;

// Indirizzo del computer che esegue Metro: è lo stesso computer che serve l'app web,
// quindi il telefono lo raggiunge con lo stesso IP usato per caricare il bundle del QR code.
function hostComputerSviluppo() {
  const scriptURL = NativeModules.SourceCode && NativeModules.SourceCode.scriptURL;
  if (typeof scriptURL !== 'string') return null;

  const trovato = scriptURL.match(/^https?:\/\/(\[[^\]]+\]|[^/:?#]+)/);
  return trovato ? trovato[1] : null;
}

// Ordine di scelta dell'URL da caricare nella WebView:
// 1. EXPO_PUBLIC_VORA_URL, per puntare a un deployment https pubblico;
// 2. l'app web locale sullo stesso computer di Metro (porta 3000).
function urlVora() {
  const esplicito =
    typeof process !== 'undefined' && process.env ? process.env.EXPO_PUBLIC_VORA_URL : null;

  if (esplicito && esplicito.trim()) {
    return esplicito.trim().replace(/\/+$/, '');
  }

  const host = hostComputerSviluppo();
  if (host) {
    return `http://${host}:${PORTA_VORA}`;
  }

  return null;
}

export default function App() {
  const webViewRef = useRef(null);
  const [canGoBack, setCanGoBack] = useState(false);
  const [loading, setLoading] = useState(true);
  const [errore, setErrore] = useState(null);

  const targetUrl = useMemo(urlVora, []);

  // Gestione pulsante Indietro fisico su dispositivi Android
  useEffect(() => {
    if (Platform.OS === 'android') {
      const onBackPress = () => {
        if (canGoBack && webViewRef.current) {
          webViewRef.current.goBack();
          return true;
        }
        return false;
      };
      const subscription = BackHandler.addEventListener('hardwareBackPress', onBackPress);
      return () => subscription.remove();
    }
  }, [canGoBack]);

  // Un errore riguarda la pagina principale solo se l'URL che ha fallito è quello
  // dell'app: le risorse secondarie (immagini, script) non devono far comparire
  // la schermata di errore a tutto schermo.
  const isPaginaPrincipale = (url) => !url || url.startsWith(targetUrl || '');

  const erroreConnessione = (descrizione) => {
    setErrore(descrizione || "Impossibile raggiungere l'app Vora.");
    setLoading(false);
  };

  const ricarica = () => {
    setErrore(null);
    setLoading(true);
    webViewRef.current?.reload();
  };

  return (
    <SafeAreaProvider>
      <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
        <StatusBar barStyle="light-content" backgroundColor="#000000" />

        {/* URL non determinabile: manca sia la variabile d'ambiente sia l'host di Metro. */}
        {!targetUrl ? (
          <View style={styles.messaggioContainer}>
            <Text style={styles.titolo}>Indirizzo di Vora non configurato</Text>
            <Text style={styles.testo}>
              Imposta la variabile <Text style={styles.codice}>EXPO_PUBLIC_VORA_URL</Text> con
              l'indirizzo completo dell'app (ad esempio https://vora.example.com) e riavvia il
              server Expo.
            </Text>
          </View>
        ) : (
          <>
            <WebView
              ref={webViewRef}
              source={{ uri: targetUrl }}
              style={styles.webview}
              // Fotocamera e media inline per lo scanner CamScanner & OpenCV
              allowsInlineMediaPlayback={true}
              mediaPlaybackRequiresUserAction={false}
              javaScriptEnabled={true}
              domStorageEnabled={true}
              scalesPageToFit={true}
              originWhitelist={['*']}
              allowsBackForwardNavigationGestures={true}
              mixedContentMode="always"
              onNavigationStateChange={(navState) => setCanGoBack(navState.canGoBack)}
              onLoadStart={() => {
                setErrore(null);
                setLoading(true);
              }}
              onLoadEnd={() => setLoading(false)}
              onError={(syntheticEvent) => {
                const { url, description } = syntheticEvent.nativeEvent;
                if (isPaginaPrincipale(url)) {
                  erroreConnessione(description);
                }
              }}
              onHttpError={(syntheticEvent) => {
                const { url, statusCode } = syntheticEvent.nativeEvent;
                if (!isPaginaPrincipale(url)) return;

                // 403: l'indirizzo esiste ma non è raggiungibile senza un account (tipico delle
                // anteprime private). Meglio dirlo chiaramente che mostrare un errore generico.
                if (statusCode === 403) {
                  erroreConnessione(
                    "L'indirizzo configurato risponde 403: l'app non è pubblica e richiede un accesso. Usa un indirizzo raggiungibile senza login (in locale http://<IP del computer>:3000) oppure un deployment pubblico."
                  );
                  return;
                }

                erroreConnessione(`Il server ha risposto con l'errore ${statusCode}.`);
              }}
            />

            {/* Indicatore di caricamento iniziale */}
            {loading && !errore && (
              <View style={styles.loaderContainer}>
                <ActivityIndicator size="large" color="#FFD23F" />
                <Text style={styles.loaderText}>Avvio di Vora in Expo Go...</Text>
                <Text style={styles.loaderSub}>{targetUrl}</Text>
              </View>
            )}

            {/* Schermata di errore con tasto Riprova */}
            {errore && (
              <View style={styles.erroreContainer}>
                <Text style={styles.erroreTitolo}>Connessione non riuscita</Text>
                <Text style={styles.erroreDesc}>{errore}</Text>
                <Text style={styles.erroreUrl}>{targetUrl}</Text>
                <Text style={styles.erroreSuggerimento}>
                  Avvia l'app web con "npm run dev" nella cartella principale del progetto (porta{' '}
                  {PORTA_VORA}) e verifica che telefono e computer siano sulla stessa rete Wi-Fi.
                </Text>
                <TouchableOpacity style={styles.retryButton} onPress={ricarica}>
                  <Text style={styles.retryText}>Riprova connessione</Text>
                </TouchableOpacity>
              </View>
            )}
          </>
        )}
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#000000',
  },
  webview: {
    flex: 1,
    backgroundColor: '#000000',
  },
  loaderContainer: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: '#000000',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    zIndex: 10,
  },
  loaderText: {
    marginTop: 14,
    color: '#FFFFFF',
    fontWeight: 'bold',
    fontSize: 15,
  },
  loaderSub: {
    marginTop: 6,
    color: '#FFD23F',
    fontSize: 12,
    textAlign: 'center',
  },
  messaggioContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  titolo: {
    color: '#FFD23F',
    fontSize: 18,
    fontWeight: 'bold',
    marginBottom: 10,
    textAlign: 'center',
  },
  testo: {
    color: '#CCCCCC',
    fontSize: 13,
    lineHeight: 20,
    textAlign: 'center',
  },
  codice: {
    color: '#FFD23F',
    fontWeight: 'bold',
  },
  erroreContainer: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: '#000000',
    padding: 24,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 20,
  },
  erroreTitolo: {
    color: '#FFD23F',
    fontSize: 18,
    fontWeight: 'bold',
    marginBottom: 8,
  },
  erroreDesc: {
    color: '#CCCCCC',
    textAlign: 'center',
    marginBottom: 10,
    fontSize: 13,
  },
  erroreUrl: {
    color: '#FFFFFF',
    textAlign: 'center',
    fontSize: 11,
    marginBottom: 10,
  },
  erroreSuggerimento: {
    color: '#CCCCCC',
    textAlign: 'center',
    fontSize: 12,
    lineHeight: 18,
    marginBottom: 20,
  },
  retryButton: {
    backgroundColor: '#FFD23F',
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 24,
  },
  retryText: {
    color: '#000000',
    fontWeight: 'bold',
    fontSize: 14,
  },
});
