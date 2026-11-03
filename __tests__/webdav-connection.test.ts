import {
  initWebdav,
  pingWebdav,
  setWebdavEnabled,
  webdavInitialized,
} from '@/services/webdav';
import { useSettingsStore } from '@/stores/settings-store';
import { davXml } from '../test-support/source-webdav-fixture';
const response = (status: number, text = '') =>
  ({
    status,
    ok: status >= 200 && status < 300,
    text: async () => text,
  }) as Response;
let id = 0;
beforeEach(() => {
  useSettingsStore.getState().reset();
  useSettingsStore
    .getState()
    .set('webDavURL', `https://connection107-${id++}.example/dav/`);
});
afterEach(() => {
  jest.restoreAllMocks();
  useSettingsStore.getState().reset();
});
test('Source init sends OPTIONS200 then MKCOL201/405 with octet-stream and charset; cached enable avoids another ping', async () => {
  const fetch = jest
    .spyOn(globalThis, 'fetch')
    .mockImplementation(async (_url, init) =>
      response(init?.method === 'MKCOL' ? 405 : 200),
    );
  await initWebdav();
  expect(webdavInitialized()).toBe(true);
  expect(fetch.mock.calls.map(([, init]) => init?.method)).toEqual([
    'OPTIONS',
    'MKCOL',
  ]);
  expect(fetch.mock.calls[0][1]?.headers).toMatchObject({
    'Content-Type': 'application/octet-stream',
    'accept-charset': 'utf-8',
  });
  await setWebdavEnabled(true);
  expect(fetch).toHaveBeenCalledTimes(2);
  expect(useSettingsStore.getState().settings.webDavEnable).toBe(true);
  await pingWebdav();
  expect(fetch.mock.calls[2][1]?.method).toBe('OPTIONS');
});
test('a successful PROPFIND does not substitute for Source OPTIONS200; failed enable leaves flags unchanged', async () => {
  jest.spyOn(globalThis, 'fetch').mockResolvedValue(response(207));
  await expect(setWebdavEnabled(true)).rejects.toThrow('HTTP 207');
  expect(webdavInitialized()).toBe(false);
  expect(useSettingsStore.getState().settings.webDavEnable).toBe(false);
});
test('mkdir error checks parent like Source; absent entry fails without marking connection initialized', async () => {
  const fetch = jest
    .spyOn(globalThis, 'fetch')
    .mockImplementation(async (_url, init) =>
      init?.method === 'OPTIONS'
        ? response(200)
        : init?.method === 'MKCOL'
          ? response(403)
          : response(
              207,
              davXml('/dav', [{ name: 'kazumiSync', isDir: true }]),
            ),
    );
  await initWebdav();
  expect(webdavInitialized()).toBe(true);
  fetch.mockImplementation(async (_url, init) =>
    response(
      init?.method === 'OPTIONS' ? 200 : init?.method === 'MKCOL' ? 403 : 207,
      '<d:multistatus xmlns:d="DAV:"/>',
    ),
  );
  await expect(initWebdav()).rejects.toThrow('HTTP 403');
  expect(webdavInitialized()).toBe(false);
});
test('shared queue prevents init/enable overlap, and disabling clears content while keeping verified client', async () => {
  let release!: (value: Response) => void;
  const wait = new Promise<Response>(done => (release = done));
  let observed!: () => void;
  const sent = new Promise<void>(done => (observed = done));
  const fetch = jest
    .spyOn(globalThis, 'fetch')
    .mockImplementation(async (_url, init) => {
      if (init?.method === 'OPTIONS') {
        observed();
        return wait;
      }
      return response(201);
    });
  const first = initWebdav(),
    second = setWebdavEnabled(true);
  await sent;
  expect(fetch).toHaveBeenCalledTimes(1);
  release(response(200));
  await Promise.all([first, second]);
  expect(fetch).toHaveBeenCalledTimes(2);
  for (const key of [
    'webDavEnableHistory',
    'webDavEnableCollect',
    'webDavEnableDanmakuShield',
  ] as const)
    useSettingsStore.getState().set(key, true);
  await setWebdavEnabled(false);
  expect(webdavInitialized()).toBe(true);
  expect(useSettingsStore.getState().settings).toMatchObject({
    webDavEnable: false,
    webDavEnableHistory: false,
    webDavEnableCollect: false,
    webDavEnableDanmakuShield: false,
  });
});
test('changed server cannot inherit a completed old-server connection', async () => {
  let release!: (value: Response) => void;
  const wait = new Promise<Response>(done => (release = done));
  jest
    .spyOn(globalThis, 'fetch')
    .mockImplementation(async (_url, init) =>
      init?.method === 'MKCOL' ? wait : response(200),
    );
  const first = initWebdav();
  await Promise.resolve();
  await Promise.resolve();
  useSettingsStore.getState().set('webDavPassword', 'changed');
  release(response(201));
  await expect(first).rejects.toThrow('服务器配置已改变');
  expect(webdavInitialized()).toBe(false);
});
