import React, { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { createScriptHttpHost } from '@/collector/script/script-http-host';
import { createScriptNitroClient } from '@/collector/script/script-nitro-client';

type Result = { content: string; headers: Record<string, string>; __kazumiBytes?: true };
const start = 'http://127.0.0.1:55120';
const target = 'http://127.0.0.1:55121';
const signal = () => new AbortController().signal;
function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw Error(message);
}

/** Development-only native probe; fixture headers contain no real credentials. */
export function NitroRedirectProbe302() {
  const [status, setStatus] = useState('Nitro redirect probe loading');
  useEffect(() => {
    let live = true;
    void (async () => {
      let stage = 'create';
      try {
        const client = createScriptNitroClient();
        const restricted = createScriptHttpHost({
          redirectClient: client, authorize: url => url.startsWith(start + '/'),
        });
        stage = 'deny redirect';
        let denied = false;
        try { await restricted('request', { url: start + '/denied' }, signal()); }
        catch (error) { denied = String(error).includes('未获授权'); }
        assert(denied, 'redirect was not denied');
        const allowed = createScriptHttpHost({
          redirectClient: client,
          authorize: url => url.startsWith(start + '/') || url.startsWith(target + '/'),
        });
        stage = 'seed native cookie jar';
        await fetch(start + '/seed-cookie', { credentials: 'include' });
        const seeded = await (await fetch(start + '/cookie-check', { credentials: 'include' })).json() as { cookie: string };
        assert(seeded.cookie.includes('kazumi302=seed'), 'fixture cookie was not stored');
        stage = 'omit native cookies';
        const omitted = await allowed('request', { url: start + '/cookie-check' }, signal()) as Result;
        assert(JSON.parse(omitted.content).cookie === '', 'native cookie jar was sent');
        await allowed('request', { url: start + '/replace-cookie' }, signal());
        const retained = await (await fetch(start + '/cookie-check', { credentials: 'include' })).json() as { cookie: string };
        assert(retained.cookie.includes('kazumi302=seed') && !retained.cookie.includes('kazumi302=replace'),
          'native request changed the shared cookie jar');
        stage = 'follow redirect';
        const followed = await allowed('request', { url: start + '/redirect', options: {
          headers: { Cookie: 'fixture=one', Authorization: 'Bearer fixture' },
        } }, signal()) as Result;
        const final = JSON.parse(followed.content) as { cookie: string; authorization: string };
        assert(final.cookie === '' && final.authorization === '', 'cross-origin credentials leaked');
        stage = 'do not follow';
        const noFollow = await allowed('request', { url: start + '/redirect', options: { redirect: 0 } }, signal()) as Result;
        assert(noFollow.headers.status === 'HTTP 302', 'no-follow did not return 302');
        stage = 'binary bytes';
        const binary = await allowed('request', { url: start + '/bytes', options: { buffer: 1 } }, signal()) as Result;
        assert(binary.content === 'AID/' && binary.__kazumiBytes === true, 'binary response changed');
        stage = 'binary text ambiguity';
        let rejected = false;
        try { await allowed('request', { url: start + '/ascii', options: { buffer: 1 } }, signal()); }
        catch (error) { rejected = String(error).includes('原始字节'); }
        assert(rejected, 'ambiguous text was not rejected');
        stage = 'cancel request';
        const controller = new AbortController();
        const pending = allowed('request', { url: start + '/slow' }, controller.signal)
          .then(() => false, () => true);
        await new Promise(resolve => setTimeout(resolve, 250));
        controller.abort('probe cancelled');
        assert(await pending, 'cancel did not reject');
        await new Promise(resolve => setTimeout(resolve, 250));
        stage = 'stats';
        const stats = await (await fetch(start + '/stats')).json() as {
          redirects: { path: string; cookie: string; authorization: string }[]; final: number; denied: number;
          slowOpened: number; slowClosed: number;
        };
        assert(stats.final === 1 && stats.denied === 0, 'unexpected follow-up requests');
        assert(stats.slowOpened === 1 && stats.slowClosed === 1, 'native cancellation was not observed');
        const source = stats.redirects.find(item => item.path === '/redirect' && item.authorization);
        assert(source?.cookie === 'fixture=one' && source.authorization === 'Bearer fixture', 'fixture credentials missing on initial request');
        const result = JSON.stringify({ pass: true, final: stats.final, denied: stats.denied,
          cancelled: stats.slowClosed, cookieIsolation: true });
        if (live) setStatus(result);
        await fetch(start + '/report?result=' + encodeURIComponent(result));
      } catch (error) {
        const result = JSON.stringify({ pass: false, stage, error: String(error) });
        if (live) setStatus(result);
        await fetch(start + '/report?result=' + encodeURIComponent(result)).catch(() => {});
      }
    })();
    return () => { live = false; };
  }, []);
  return <View style={{ flex: 1, paddingTop: 100 }}><Text>{status}</Text></View>;
}
