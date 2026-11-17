import React, { useRef, useState, useEffect } from 'react';
import {
  StyleSheet,
  View,
  SafeAreaView,
  StatusBar,
  ActivityIndicator,
  Text,
  TouchableOpacity,
  BackHandler,
  Platform,
} from 'react-native';
import { WebView } from 'react-native-webview';

// URL attivo Cloud Run dell'applicazione Vora
const VORA_LIVE_URL = 'https://ais-dev-rpih35zl3jjoxjxhdpmvy2-536394712556.europe-west1.run.app';

export default function App() {
  const webViewRef = useRef(null);
  const [canGoBack, setCanGoBack] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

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

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor="#000000" />
      <WebView
        ref={webViewRef}
        source={{ uri: VORA_LIVE_URL }}
        style={styles.webview}
        // Abilita fotocamera e media inline per lo scanner CamScanner & OpenCV
        allowsInlineMediaPlayback={true}
        mediaPlaybackRequiresUserAction={false}
        javaScriptEnabled={true}
        domStorageEnabled={true}
        scalesPageToFit={true}
        originWhitelist={['*']}
        allowsBackForwardNavigationGestures={true}
        mixedContentMode="always"
        onNavigationStateChange={(navState) => setCanGoBack(navState.canGoBack)}
        onLoadStart={() => setError(null)}
        onLoadEnd={() => setLoading(false)}
        onError={(syntheticEvent) => {
          const { nativeEvent } = syntheticEvent;
          setError(nativeEvent.description || 'Impossibile connettersi all\'app Vora.');
          setLoading(false);
        }}
      />

      {/* Indicatore di caricamento iniziale */}
      {loading && (
        <View style={styles.loaderContainer}>
          <ActivityIndicator size="large" color="#FFD23F" />
          <Text style={styles.loaderText}>Avvio di Vora in Expo Go...</Text>
          <Text style={styles.loaderSub}>Caricamento fotocamera & OpenCV.js</Text>
        </View>
      )}

      {/* Schermata di errore con tasto Riprova */}
      {error && (
        <View style={styles.errorContainer}>
          <Text style={styles.errorTitle}>Connessione non riuscita</Text>
          <Text style={styles.errorDesc}>{error}</Text>
          <TouchableOpacity
            style={styles.retryButton}
            onPress={() => {
              setError(null);
              setLoading(true);
              webViewRef.current?.reload();
            }}
          >
            <Text style={styles.retryText}>Riprova connessione</Text>
          </TouchableOpacity>
        </View>
      )}
    </SafeAreaView>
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
    zIndex: 10,
  },
  loaderText: {
    marginTop: 14,
    color: '#FFFFFF',
    fontWeight: 'bold',
    fontSize: 15,
  },
  loaderSub: {
    marginTop: 4,
    color: '#FFD23F',
    fontSize: 12,
  },
  errorContainer: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: '#000000',
    padding: 24,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 20,
  },
  errorTitle: {
    color: '#FFD23F',
    fontSize: 18,
    fontWeight: 'bold',
    marginBottom: 8,
  },
  errorDesc: {
    color: '#CCCCCC',
    textAlign: 'center',
    marginBottom: 20,
    fontSize: 13,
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
