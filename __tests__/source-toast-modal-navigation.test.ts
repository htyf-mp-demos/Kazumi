import {
  sourceToastPageKeys,
  sourceToastActivePage,
  sourceToastRootPageName,
  observeSourceToastPages,
  showSourceToast,
  removeSourceToast,
  useSourceToast,
} from '@/services/source-toast';
const main = {
  key: 'main',
  name: 'MainTabs',
  state: {
    type: 'tab',
    index: 0,
    routes: [{ key: 'popular', name: 'Popular' }],
  },
};
const modal = { key: 'modal', name: 'KazumiDialog' };
afterEach(() => {
  removeSourceToast();
  jest.restoreAllMocks();
});
it('keeps popup routes out of page-removal observation and resolves the underlying active page and shell', () => {
  const state = {
    type: 'stack',
    index: 2,
    routes: [main, modal, { key: 'nested-modal', name: 'KazumiDialog' }],
  };
  expect(sourceToastPageKeys(state)).toEqual(['main']);
  expect(sourceToastActivePage(state)).toBe('popular');
  expect(sourceToastRootPageName(state)).toBe('MainTabs');
});
it('does not clear a toast when a root dialog pops and still clears when an actual page is removed', () => {
  const frames: (() => void)[] = [];
  jest
    .spyOn(globalThis, 'requestAnimationFrame')
    .mockImplementation(callback => {
      frames.push(() => callback(0));
      return frames.length;
    });
  showSourceToast({ message: '原页面提示' });
  observeSourceToastPages(
    sourceToastPageKeys({ type: 'stack', index: 1, routes: [main, modal] }),
    sourceToastPageKeys({ type: 'stack', index: 0, routes: [main] }),
  );
  expect(frames).toHaveLength(0);
  expect(useSourceToast.getState().current?.message).toBe('原页面提示');
  observeSourceToastPages(['main', 'actual-page'], ['main']);
  expect(frames).toHaveLength(1);
  frames[0]();
  expect(useSourceToast.getState().current).toBeNull();
});
it('uses a newly pushed page above a dialog and retains nested settings ownership below one', () => {
  expect(
    sourceToastRootPageName({
      type: 'stack',
      index: 2,
      routes: [main, modal, { key: 'shop', name: 'PluginShop' }],
    }),
  ).toBe('PluginShop');
  const settings = {
    key: 'settings',
    name: 'Settings',
    state: {
      type: 'stack',
      index: 1,
      routes: [
        { key: 'sync', name: 'Sync' },
        { key: 'logs', name: 'Logs' },
      ],
    },
  };
  const state = { type: 'stack', index: 1, routes: [settings, modal] };
  expect(sourceToastPageKeys(state)).toEqual(['settings', 'sync', 'logs']);
  expect(sourceToastActivePage(state)).toBe('logs');
  expect(sourceToastRootPageName(state)).toBe('Settings');
});
