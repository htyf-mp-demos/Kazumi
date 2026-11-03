import { createDrpyProxyRedirectResolver } from '@/collector/script/drpy-proxy-redirect';
import { DrpySourceDriver } from '@/collector/script/drpy-source-driver';

const origin = 'http://127.0.0.1:9978/proxy?do=js&url=';
const create = (proxy: (params:Record<string,string>, signal?:AbortSignal) => Promise<unknown>) =>
  new DrpySourceDriver('fixture', { search:async () => ({}), detail:async () => ({}), play:async () => ({}), proxy });
const context = { headers:{ Cookie:'secret', Referer:'https://site.test/' }, offset:4 };

it('follows a bounded proxy redirect chain and preserves decoded parameters', async () => {
  const proxy = jest.fn()
    .mockResolvedValueOnce([302, 'text/plain', '', {location:origin + encodeURIComponent('https://b.test/track?a=1&b=2')}])
    .mockResolvedValueOnce([307, 'text/plain', '', {Location:'https://cdn.test/play.m3u8'}]);
  const resolve = createDrpyProxyRedirectResolver(create(proxy));
  await expect(resolve(origin + encodeURIComponent('https://a.test/video'), context)).resolves.toEqual({
    url:'https://cdn.test/play.m3u8', headers:{Referer:'https://site.test/'}, offset:4, type:'online',
  });
  expect(proxy.mock.calls[1][0]).toEqual({do:'js', url:'https://b.test/track?a=1&b=2'});
});

it('rejects private redirects, loops, and playlist bodies without a server', async () => {
  for (const result of [
    [302, 'text/plain', '', {Location:'http://192.168.1.2/private'}],
    [302, 'text/plain', '', {Location:origin + 'x'}],
    [200, 'application/vnd.apple.mpegurl', '#EXTM3U'],
  ]) {
    const resolve = createDrpyProxyRedirectResolver(create(async () => result));
    await expect(resolve(origin + 'x', context)).rejects.toMatchObject({code:'proxyUnavailable'});
  }
});

it('cancels an in-flight proxy callback and ignores a late redirect', async () => {
  let finish!: (value:unknown) => void;
  const control = new AbortController();
  const proxy = jest.fn(() => new Promise<unknown>(resolve => { finish = resolve; }));
  const resolve = createDrpyProxyRedirectResolver(create(proxy));
  const pending = resolve(origin + 'x', {...context, signal:control.signal});
  pending.catch(() => {});
  control.abort(Error('cancelled'));
  await expect(pending).rejects.toThrow('cancelled');
  expect(proxy).toHaveBeenCalledWith({do:'js',url:'x'}, control.signal);
  finish([302,'text/plain','',{Location:'https://cdn.test/a.m3u8'}]);
});
