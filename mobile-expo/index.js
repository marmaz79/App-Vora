// Punto di ingresso dell'app: senza registerRootComponent Expo Go non sa quale
// componente montare e resta sulla schermata di caricamento (o mostra un errore).
import { registerRootComponent } from 'expo';

import App from './App';

registerRootComponent(App);
