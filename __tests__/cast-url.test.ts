import { castToDevice } from '@/services/cast';

const NativeURL = jest.requireActual('react-native/Libraries/Blob/URL').URL;
const originalURL = globalThis.URL;
const originalFetch = globalThis.fetch;

function description(control: string, base = '') {
  return `<?xml version="1.0"?><root>
    ${base ? `<URLBase>${base}</URLBase>` : ''}
    <device><friendlyName>Test TV</friendlyName><serviceList><service>
      <serviceType>urn:schemas-upnp-org:service:AVTransport:1</serviceType>
      <controlURL>${control}</controlURL>
    </service></serviceList></device></root>`;
}
afterEach(() => {
  globalThis.URL = originalURL;
  globalThis.fetch = originalFetch;
});

it.each([
  ['http://192.168.1.20:1400/device/description.xml', '', '/control', 'http://192.168.1.20:1400/control'],
  ['http://192.168.1.20:1400/device/description.xml', '', '../control', 'http://192.168.1.20:1400/control'],
  ['http://192.168.1.20:1400/device/description.xml', 'http://192.168.1.20:1400/upnp/root/', '../control', 'http://192.168.1.20:1400/upnp/control'],
])('sends UPnP actions to the resolved control endpoint with the actual RN URL: %s %s %s', async (url, base, path, expected) => {
  globalThis.URL = NativeURL;
  const request = jest.fn()
    .mockResolvedValueOnce({ ok: true, url, text: async () => description(path, base) })
    .mockResolvedValue({ ok: true });
  globalThis.fetch = request;
  await expect(castToDevice(url, 'https://media.test/video.m3u8?a=1&b=2')).resolves.toBe('Test TV');
  expect(request.mock.calls.map(call => call[0])).toEqual([url, expected, expected]);
  expect(request.mock.calls[1][1].headers.SOAPACTION).toBe('"urn:schemas-upnp-org:service:AVTransport:1#SetAVTransportURI"');
  expect(request.mock.calls[1][1].body).toContain('https://media.test/video.m3u8?a=1&amp;b=2');
  expect(request.mock.calls[2][1].headers.SOAPACTION).toBe('"urn:schemas-upnp-org:service:AVTransport:1#Play"');
});

it('uses the final device description URL after an HTTP redirect', async () => {
  globalThis.URL = NativeURL;
  const url = 'http://192.168.1.20:1400/description.xml';
  const request = jest.fn()
    .mockResolvedValueOnce({ ok: true, url: 'http://192.168.1.21:1400/device/description.xml', text: async () => description('control') })
    .mockResolvedValue({ ok: true });
  globalThis.fetch = request;
  await castToDevice(url, 'https://media.test/video.mp4');
  expect(request.mock.calls[1][0]).toBe('http://192.168.1.21:1400/device/control');
});

it.each(['', 'file:///private/control'])(
  'rejects the missing or non-HTTP control endpoint %s before sending commands', async control => {
  globalThis.URL = NativeURL;
  const request = jest.fn().mockResolvedValue({
    ok: true, url: 'http://192.168.1.20/device.xml', text: async () => description(control),
  });
  globalThis.fetch = request;
  await expect(castToDevice('http://192.168.1.20/device.xml', 'https://media.test/video.mp4')).rejects.toThrow();
  expect(request).toHaveBeenCalledTimes(1);
  },
);

it('sends the episode title as escaped DIDL-Lite metadata', async () => {
  const url = 'http://192.168.1.20/device.xml';
  const request = jest.fn()
    .mockResolvedValueOnce({ ok: true, url, text: async () => description('/control') })
    .mockResolvedValue({ ok: true });
  globalThis.fetch = request;
  await castToDevice(url, 'https://media.test/video.mp4', 'A & B · 第 1 集');
  expect(request.mock.calls[1][1].body).toContain(
    '&lt;dc:title&gt;A &amp;amp; B · 第 1 集&lt;/dc:title&gt;',
  );
});
