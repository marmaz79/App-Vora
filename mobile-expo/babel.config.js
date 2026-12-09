// Configurazione Babel standard di Expo: serve a Metro per trasformare JSX
// e gli import usati da React Native durante il bundle inviato a Expo Go.
module.exports = function (api) {
  api.cache(true);
  return {
    presets: ['babel-preset-expo'],
  };
};
