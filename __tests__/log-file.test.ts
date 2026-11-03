import * as FS from '@dr.pogodin/react-native-fs';
import { storage } from '@/services/storage';
import { log, clearLogs, useLogStore } from '@/services/logger';
import { LOG_FILE_PATH, readLogFile } from '@/services/log-file';
import { sanitizeLogMessage } from '@/services/log-format';
import { RuleEngine } from '@/collector/engine/rule-engine';
import { parsePluginRule } from '@/collector/models/plugin-rule';
import { SourceSearchSession } from '@/services/source-search';
const mockFiles = new Map<string, string>();
jest.mock('@dr.pogodin/react-native-fs', () => ({
  DocumentDirectoryPath: '/docs',
  exists: jest.fn(async (path: string) => mockFiles.has(path)),
  mkdir: jest.fn(async () => undefined),
  writeFile: jest.fn(async (path: string, value: string) => {
    mockFiles.set(path, value);
  }),
  appendFile: jest.fn(async (path: string, value: string) => {
    mockFiles.set(path, (mockFiles.get(path) ?? '') + value);
  }),
  readFile: jest.fn(async (path: string) => mockFiles.get(path) ?? ''),
}));
beforeEach(() => {
  mockFiles.clear();
  useLogStore.setState({ entries: [] });
  storage.remove('kazumi-logs');
  jest.clearAllMocks();
});
it('persists warning/error and forced entries with source formatting and redacted single-line content', async () => {
  log('ordinary info');
  log('warning\nsecond line', 'warning');
  log(
    'Bearer secret password=hidden https://user:pass@example.test/a?token=signed',
    'error',
  );
  log('explicit debug', 'debug', true);
  const file = await readLogFile();
  expect(file.content).not.toContain('ordinary info');
  expect(file.content).toMatch(
    /\d{2}:\d{2}:\d{2}\.\d{3} WARNING warning second line\n/,
  );
  expect(file.content).toContain('DEBUG   explicit debug');
  expect(file.content).toContain('https://example.test/a');
  for (const secret of ['secret', 'hidden', 'signed', 'user:pass'])
    expect(file.content).not.toContain(secret);
});
it('keeps in-memory and file logs usable if the local log cache write fails', async () => {
  const write = jest.spyOn(storage, 'set').mockImplementation(() => { throw Error('storage unavailable'); });
  try {
    expect(() => log('network failed', 'error')).not.toThrow();
    expect(useLogStore.getState().entries[0].message).toBe('network failed');
    expect((await readLogFile()).content).toContain('network failed');
  } finally {
    write.mockRestore();
  }
});

it('still publishes a captcha status from the real rule engine when log storage fails', async () => {
  const oldXhr = globalThis.XMLHttpRequest;
  globalThis.XMLHttpRequest = undefined as never;
  const write = jest.spyOn(storage, 'set').mockImplementation(() => { throw Error('storage unavailable'); });
  const request = jest.spyOn(globalThis, 'fetch').mockResolvedValue({
    ok: false, status: 403, headers: new Headers({ 'cf-mitigated': 'challenge' }),
    text: async () => '',
  } as Response);
  const rule = parsePluginRule({
    name: 'captcha-log-fixture', baseURL: 'https://fixture.test',
    searchURL: 'https://fixture.test/search?q=@keyword',
    antiCrawlerConfig: { enabled: true },
  });
  const engine = new RuleEngine(), published = jest.fn();
  const session = new SourceSearchSession(
    (plugin, word, signal) => engine.search(plugin, word, signal), published,
  );
  try {
    await session.query(rule, '番剧');
    expect(published.mock.lastCall?.[0]).toMatchObject({
      pluginName: rule.name, keyword: '番剧', status: 'captcha',
    });
  } finally {
    session.dispose();
    request.mockRestore();
    write.mockRestore();
    globalThis.XMLHttpRequest = oldXhr;
  }
});
it('redacts URL credentials, queries and fragments with the actual RN URL before storing logs', async () => {
  const originalUrl = globalThis.URL;
  globalThis.URL = jest.requireActual('react-native/Libraries/Blob/URL').URL;
  try {
    log('request https://fixture-user:fixture-pass@example.test/path?access=fixture-query#fixture-fragment', 'error');
    const file = await readLogFile();
    const stored = storage.getString('kazumi-logs') ?? '';
    const memory = useLogStore.getState().entries[0].message;
    for (const content of [file.content, stored, memory]) {
      expect(content).toContain('https://example.test/path');
      for (const secret of ['fixture-user', 'fixture-pass', 'fixture-query', 'fixture-fragment'])
        expect(content).not.toContain(secret);
    }
  } finally {
    globalThis.URL = originalUrl;
  }
});
it.each([
  ['HTTPS://name:pw@example.test/one?key=value#fragment', 'HTTPS://example.test/one'],
  ['http://name:pw@[::1]:8080/path#fragment', 'http://[::1]:8080/path'],
  ['https://one@two@host.test/path?x=y', 'https://host.test/path'],
  ['https://host.test?key=value#fragment', 'https://host.test'],
])('removes credentials and suffixes from %s', (input, expected) => {
  expect(sanitizeLogMessage(input)).toBe(expected);
});
it('migrates existing error records once, in chronological order, without duplicating the new append', async () => {
  useLogStore.setState({
    entries: [
      { at: 2000, level: 'info', message: 'legacy info' },
      { at: 1000, level: 'error', message: 'legacy error' },
    ],
  });
  log('new error', 'error');
  const file = await readLogFile();
  expect(file.content).toContain('legacy error');
  expect(file.content).not.toContain('legacy info');
  expect(file.content.match(/new error/g)).toHaveLength(1);
  expect(file.content.indexOf('legacy error')).toBeLessThan(
    file.content.indexOf('new error'),
  );
});
it('retains the full source-style file past the 300-entry memory cache', async () => {
  for (let i = 0; i < 350; i++) log(`warning-${i}`, 'warning');
  const file = await readLogFile();
  expect(file.content.trimEnd().split('\n')).toHaveLength(350);
  expect(file.content).toContain('warning-0\n');
  expect(file.content).toContain('warning-349\n');
  expect(useLogStore.getState().entries).toHaveLength(300);
});
it('serializes an in-flight append, read and clear, preserving other host directories', async () => {
  let release: () => void = () => undefined;
  let started: () => void = () => undefined;
  const hold = new Promise<void>(resolve => {
    release = resolve;
  });
  const began = new Promise<void>(resolve => {
    started = resolve;
  });
  jest.mocked(FS.appendFile).mockImplementationOnce(async (path, value) => {
    started();
    await hold;
    mockFiles.set(path, (mockFiles.get(path) ?? '') + value);
  });
  mockFiles.set('/docs/another-app/logs.txt', 'keep');
  log('first', 'error');
  log('second', 'error');
  const read = readLogFile();
  const clear = clearLogs();
  await began;
  release();
  expect((await read).content).toMatch(/first\n.*second\n/s);
  await clear;
  expect(mockFiles.get(LOG_FILE_PATH)).toBe('');
  expect(useLogStore.getState().entries).toEqual([]);
  expect(mockFiles.get('/docs/another-app/logs.txt')).toBe('keep');
});
