// React Native's AnimatedProps checks NODE_ENV before resolving native view tags.
// Jest preserves an inherited development value unless the test process resets it.
process.env.NODE_ENV = 'test';

module.exports = {
  preset: '@react-native/jest-preset',
  watchman: false,
  // Generated SDK/source/package references carry their own unrelated tests.
  testPathIgnorePatterns: ['/node_modules/', '<rootDir>/\\.htyf(?:-migration)?/'],
  moduleNameMapper: {
    '\\.(ttf|otf|png|jpg)$': '<rootDir>/test-support/asset-mock.cjs',
  },
  setupFilesAfterEnv: ['<rootDir>/jest.setup.js'],
  transformIgnorePatterns: [
    'node_modules/(?!(?:@react-navigation/stack|@material/material-color-utilities|parse5|entities|react-native|@react-native|react-native-video|react-native-webview|react-native-gesture-handler|react-native-reanimated|react-native-safe-area-context|@gorhom/bottom-sheet)/)',
  ],
};
