/* eslint-env jest */
require('react-native-gesture-handler/jestSetup');

jest.mock('expo-crypto', () => ({
  CryptoDigestAlgorithm: { MD5: 'MD5', SHA256: 'SHA-256' },
  digestStringAsync: jest.fn(async (algorithm, text) =>
    require('node:crypto')
      .createHash(algorithm.toLowerCase())
      .update(text, 'utf8')
      .digest('hex'),
  ),
  getRandomBytesAsync: jest.fn(async length =>
    Uint8Array.from({ length }, (_, i) => i + 1),
  ),
}));

jest.mock('@react-navigation/native', () => ({
  NavigationContext: require('react').createContext(undefined),
  NavigationRouteContext: require('react').createContext(undefined),
}));

jest.mock('@react-native-clipboard/clipboard', () => ({
  getString: jest.fn(async () => ''),
  setString: jest.fn(),
}));

jest.mock('react-native-webview', () => {
  const React = require('react');
  const { View } = require('react-native');
  return {
    __esModule: true,
    default: props => React.createElement(View, props),
  };
});

jest.mock('react-native-mmkv', () => {
  const stores = new Map();
  return {
    createMMKV: (options = {}) => {
      const id = options.id || 'default';
      if (!stores.has(id)) {
        stores.set(id, new Map());
      }
      const data = stores.get(id);
      return {
        id,
        getString: key => data.get(key),
        set: (key, value) => data.set(key, value),
        remove: key => data.delete(key),
        getAllKeys: () => [...data.keys()],
        clearAll: () => data.clear(),
        contains: key => data.has(key),
      };
    },
  };
});

jest.mock('@dr.pogodin/react-native-fs', () => ({
  DocumentDirectoryPath: '/tmp',
}));

jest.mock('expo-font', () => ({ useFonts: () => [true, null] }));
jest.mock('@htyf-mp/js-sdk', () => ({
  __esModule: true,
  default: {
    getMenuButtonBoundingClientRect: () => ({
      top: 0,
      bottom: 0,
      left: 0,
      right: 0,
      width: 0,
      height: 0,
    }),
    getMenuButtonBoundingClientRectAsync: async () => ({
      top: 0,
      bottom: 0,
      left: 0,
      right: 0,
      width: 0,
      height: 0,
    }),
    addOrientationListener: () => () => {},
    getNetworkState: async () => ({ type: 'wifi' }),
    addNetworkListener: () => () => {},
    getVolume: async () => 1,
    setVolume: async () => {},
    addVolumeListener: () => () => {},
    lockToPortrait: async () => {},
    unlockAllOrientations: async () => {},
    lockToLandscapeLeft: async () => {},
    getLaunchOptionsSync: () => ({}),
  },
}));

jest.mock('expo-video', () => ({ createVideoPlayer: jest.fn() }));
jest.mock('expo-brightness', () => ({
  __esModule: true,
  getBrightnessAsync: async () => 0.5,
  setBrightnessAsync: async () => {},
  restoreSystemBrightnessAsync: async () => {},
}));
jest.mock('expo-image-manipulator', () => ({
  ImageManipulator: { manipulate: jest.fn() },
  SaveFormat: { PNG: 'png' },
}));

jest.mock('@kesha-antonov/react-native-background-downloader', () => ({
  getExistingDownloadTasks: jest.fn(async () => {
    throw new Error('native module unavailable in unit test');
  }),
  createDownloadTask: jest.fn(),
  completeHandler: jest.fn(),
}));
