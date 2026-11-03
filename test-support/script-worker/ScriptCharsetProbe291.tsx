import React, { useEffect, useRef, useState } from 'react';
import { Text, View } from 'react-native';
import { ScriptWorkerHost } from '@/collector/script/ScriptWorkerHost';
import { ScriptWorkerSession } from '@/collector/script/script-worker-session';
import { createScriptHttpHost } from '@/collector/script/script-http-host';

const fixture = `export default {
  async search() {
    const first = await KazumiHost.request({url:'https://fixture.test/header',options:{encoding:'utf-8'}});
    const second = await KazumiHost.request({url:'https://fixture.test/option',options:{encoding:'gb18030'}});
    if (first.content !== '你好' || second.content !== '你好') throw Error('incorrect text: ' + first.content + ' / ' + second.content);
    const fallback = await KazumiHost.request({url:'https://fixture.test/unknown',options:{encoding:'unknown-charset'}});
    if (fallback.content !== '���') throw Error('incorrect UTF-8 fallback: ' + fallback.content);
    return first.content;
  }
};`;
class FixtureXhr {
  response = new Uint8Array([0xc4, 0xe3, 0xba, 0xc3]).buffer;
  status = 200;
  responseType = '';
  withCredentials = false;
  onload: (() => void) | null = null;
  onerror = null;
  onabort = null;
  onprogress = null;
  url = '';
  open(_method: string, url: string) { this.url = url; }
  setRequestHeader() {}
  getAllResponseHeaders() { return this.url.endsWith('/header') ? 'Content-Type: text/html; charset=gbk' : 'Content-Type: text/html'; }
  send() { Promise.resolve().then(() => this.onload?.()); }
  abort() {}
}
const network = createScriptHttpHost({
  authorize: (url, method) => url.startsWith('https://fixture.test/') && method === 'GET',
  createXhr: () => new FixtureXhr() as unknown as XMLHttpRequest,
});
export function ScriptCharsetProbe291() {
  const host = useRef<ScriptWorkerSession>(null);
  const [status, setStatus] = useState('charset bridge loading');
  useEffect(() => {
    let alive = true;
    const session = host.current!;
    void (async () => {
      try {
        await session.load(fixture);
        const text = await session.call('search', []);
        if (alive) setStatus('PASS GBK worker decode: ' + text);
      } catch (error) { if (alive) setStatus('FAIL ' + String(error)); }
    })();
    return () => { alive = false; };
  }, []);
  return <View style={{ flex: 1, paddingTop: 100 }}><Text>{status}</Text><ScriptWorkerHost ref={host} onHostRequest={network} /></View>;
}
