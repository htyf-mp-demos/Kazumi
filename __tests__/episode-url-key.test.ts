import { episodeUrlKey } from '@/utils/episode-url-key';
it.each([
  ['https://test.invalid/a///', 'https://test.invalid/a'],
  ['/ep/1/?a=/#b/', '/ep/1?a=/#b/'],
  ['/ep/1//#b/?a=/', '/ep/1#b/?a=/'],
  ['file:///a/b/', 'file:///a/b'],
  ['ep%2F?x=1', 'ep%2F?x=1'],
  ['', ''],
])('matches the source identity for %s', (input, expected) => {
  expect(episodeUrlKey(input)).toBe(expected);
  expect(episodeUrlKey(expected)).toBe(expected);
});
