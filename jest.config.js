module.exports = {
  preset: '@react-native/jest-preset',
  watchman: false,
  setupFilesAfterEnv: ['<rootDir>/jest.setup.js'],
  transformIgnorePatterns: [
    'node_modules/(?!(?:react-native|@react-native|react-native-webview|react-native-gesture-handler|react-native-reanimated|react-native-safe-area-context|@gorhom/bottom-sheet)/)',
  ],
};
