import { sourceDioRequestUrl } from '@/collector/http/source-dio-wire';
const NativeURL = jest.requireActual('react-native/Libraries/Blob/URL').URL;
const originalURL = globalThis.URL;
afterEach(() => {
  globalThis.URL = originalURL;
});
test('actual RN getter-only URL must not prevent a normal provider request', () => {
  globalThis.URL = NativeURL;
  expect(
    sourceDioRequestUrl('https://fixture.test/search', { q: 'two words' }),
  ).toBe('https://fixture.test/search?q=two+words');
});
test('actual RN URL must preserve Source path normalization and query escaping', () => {
  globalThis.URL = NativeURL;
  expect(
    sourceDioRequestUrl('https://fixture.test/a/../search?old=1', {
      q: 'a[b]',
    }),
  ).toBe('https://fixture.test/search?old=1&q=a%5Bb%5D');
});
