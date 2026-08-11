module.exports = function (api) {
  api.cache(true);
  return {
    presets: [['babel-preset-expo', { unstable_transformImportMeta: true }]],
    // Reanimated 4 uses the Worklets Babel plugin. Keep it last so it can
    // transform worklets after Expo's preset has handled the application code.
    plugins: ['react-native-worklets/plugin'],
  };
};
