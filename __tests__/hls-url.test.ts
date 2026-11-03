import { resolveHlsUrl } from '@/services/hls-url';
import { planHls } from '@/services/hls';
import { resolveNestedHlsMedia } from '@/services/hls-ad-filter';
it('resolves HLS document-relative paths under the actual RN URL implementation, including extensionless redirects, keys and maps', async () => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'URL')!;
  const NativeURL = jest.requireActual('react-native/Libraries/Blob/URL').URL;
  Object.defineProperty(globalThis, 'URL', {
    configurable: true,
    writable: true,
    enumerable: original.enumerable,
    value: NativeURL,
  });
  try {
    expect(
      new NativeURL('segment.ts', 'https://cdn.test/media/stream').toString(),
    ).toBe('https://cdn.test/media/stream/segment.ts');
    const raw =
      '#EXTM3U\n#EXT-X-KEY:METHOD=AES-128,URI="../key?token=a%2Fb"\n#EXT-X-MAP:URI="/init.mp4"\n#EXTINF:8,\nsegment.ts\n#EXT-X-ENDLIST';
    const expanded = await resolveNestedHlsMedia(
      raw,
      'https://cdn.test/media/stream?token=abc',
      jest.fn(),
    );
    const plan = planHls(expanded, 'https://cdn.test/media/stream?token=abc');
    expect(plan.resources.map(r => r.url)).toEqual([
      'https://cdn.test/key?token=a%2Fb',
      'https://cdn.test/init.mp4',
      'https://cdn.test/media/segment.ts',
    ]);
    expect(
      resolveHlsUrl('//other.test/seg.ts', 'https://cdn.test/media/stream'),
    ).toBe('https://other.test/seg.ts');
    expect(
      resolveHlsUrl('?part=2', 'https://cdn.test/media/stream?part=1'),
    ).toBe('https://cdn.test/media/stream?part=2');
    expect(() =>
      resolveHlsUrl('file:///private/seg.ts', 'https://cdn.test/media/stream'),
    ).toThrow('不支持的资源协议');
  } finally {
    Object.defineProperty(globalThis, 'URL', original);
  }
});
