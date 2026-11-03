import { Platform } from 'react-native';
import {
  invokeSourceExternalNative,
  openSourceExternalPlayback,
} from '@/services/source-external-native';
import { sourceExternalVideo } from '@/services/source-external-video';
import { useSourceToast, removeSourceToast } from '@/services/source-toast';
import { SourceExternalPlatformError } from '@/services/source-external-playback';
import { decodeBase64 } from '@/utils/base64';
import { sourceDavWellFormed } from '@/utils/source-webdav-auth';
const mockView = jest.fn(async (_options: unknown) => null);
jest.mock('@react-native-documents/viewer', () => ({
  viewDocument: (options: unknown) => mockView(options),
}));
beforeEach(() => {
  jest.clearAllMocks();
  removeSourceToast();
});
afterEach(() => {
  jest.restoreAllMocks();
  removeSourceToast();
});
test.each([
  'https://media.test/a.m3u8?q=%26',
  'https://媒体.test/番组.mp4?x=😀',
  'file:///docs/a b.mp4',
  '',
  'x\ud800z',
])(
  'Android passes actual URI plus video/mp4 to registered ACTION_VIEW adapter: %s',
  async url => {
    jest.replaceProperty(Platform, 'OS', 'android');
    await invokeSourceExternalNative('openWithMime', {
      url,
      mimeType: 'video/mp4',
    });
    const data = mockView.mock.calls[0][0] as {
      bookmark: string;
      mimeType: string;
    };
    expect(data.mimeType).toBe('video/mp4');
    expect(data.bookmark).not.toContain('intent://');
    if (url !== '')
      expect(decodeBase64(data.bookmark)).toBe(sourceDavWellFormed(url));
    else expect(data.bookmark).toBe('');
  },
);
test('native rejection is a real platform failure and source feedback,with no URL/browser/VLC fallback', async () => {
  jest.replaceProperty(Platform, 'OS', 'android');
  mockView.mockRejectedValueOnce(new Error('No receiver'));
  await openSourceExternalPlayback('https://a', '');
  expect(useSourceToast.getState().current?.message).toBe('唤起外部播放器失败');
});
test('Android nonempty raw Referer keeps original unsupported-rule branch and does not invoke OS', async () => {
  jest.replaceProperty(Platform, 'OS', 'android');
  await openSourceExternalPlayback('https://a', ' ');
  expect(mockView).not.toHaveBeenCalled();
  expect(useSourceToast.getState().current?.message).toBe('暂不支持该规则');
});
test('iOS retains Referer in independent native owner and waits for actual presentation before attempted feedback', async () => {
  jest.replaceProperty(Platform, 'OS', 'ios');
  const detach = sourceExternalVideo.attach(),
    opened = openSourceExternalPlayback('https://a', 'https://origin/');
  expect(sourceExternalVideo.getSnapshot()).toMatchObject({
    uri: 'https://a',
    referer: 'https://origin/',
  });
  expect(useSourceToast.getState().current).toBe(null);
  const id = sourceExternalVideo.getSnapshot()!.id;
  sourceExternalVideo.willPresent(id);
  await opened;
  expect(useSourceToast.getState().current?.message).toBe('尝试唤起外部播放器');
  sourceExternalVideo.close(id);
  detach();
});
test('unsupported native platform cannot claim that an external app was opened', async () => {
  jest.replaceProperty(Platform, 'OS', 'ios');
  await expect(
    invokeSourceExternalNative('openWithMime', {
      url: 'https://a',
      mimeType: 'video/mp4',
    }),
  ).rejects.toBeInstanceOf(SourceExternalPlatformError);
});
