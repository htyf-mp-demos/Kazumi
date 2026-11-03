import {
  acceleratedImageUrl,
  bangumiPublicUrl,
  rulesRepoUrl,
} from '@/services/network-acceleration';
import { useSettingsStore } from '@/stores/settings-store';
afterEach(() => useSettingsStore.getState().reset());
it('routes only the canonical rule repository through the selected mirror', () => {
  const original =
    'https://raw.githubusercontent.com/Predidit/KazumiRules/main/AGE.json';
  useSettingsStore.getState().set('rulesMirror', 'gitcode');
  expect(rulesRepoUrl(original)).toBe(
    'https://raw.gitcode.com/gh_mirrors/ka/KazumiRules/raw/main/AGE.json',
  );
  expect(rulesRepoUrl('https://example.com/AGE.json')).toBe(
    'https://example.com/AGE.json',
  );
  useSettingsStore.getState().set('rulesMirror', 'direct');
  expect(rulesRepoUrl(original)).toBe(original);
});
it('direct mode never silently uses a Bangumi mirror and mirror mode preserves the query', () => {
  const url = 'https://next.bgm.tv/p1/subjects/1/comments?limit=20&offset=40';
  expect(bangumiPublicUrl(url)).toBe(
    'https://api.kazumi.fyi/p1/subjects/1/comments?limit=20&offset=40',
  );
  useSettingsStore.getState().set('bangumiAcceleration', 'direct');
  expect(bangumiPublicUrl(url)).toBe(url);
  expect(bangumiPublicUrl('https://example.com/?key=keep')).toBe(
    'https://example.com/?key=keep',
  );
});
it('image mirror handles Bangumi GIF frames and leaves unrelated images alone', () => {
  expect(acceleratedImageUrl('https://lain.bgm.tv/pic/test.gif?a=1')).toBe(
    'https://wsrv.nl/?url=lain.bgm.tv%2Fpic%2Ftest.gif%3Fa%3D1&n=-1',
  );
  expect(acceleratedImageUrl('https://example.com/cover.jpg')).toBe(
    'https://example.com/cover.jpg',
  );
});
it('reports unsupported ECH instead of sending an unencrypted-handshake substitute', () => {
  useSettingsStore.getState().set('bangumiAcceleration', 'ech');
  expect(() => bangumiPublicUrl('https://api.bgm.tv/v0/subjects/1')).toThrow(
    'ECH',
  );
  useSettingsStore.getState().set('imageAcceleration', 'ech');
  expect(() => acceleratedImageUrl('https://lain.bgm.tv/a.jpg')).toThrow('ECH');
});
