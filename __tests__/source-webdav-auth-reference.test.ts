import cases from '../test-support/source-webdav-auth/cases.json';
import expected from '../test-support/source-webdav-auth/results.json';
import {
  SourceDavAuth,
  parseSourceDigestParts,
  type SourceDavAuthMode,
} from '@/utils/source-webdav-auth';
import { SourceDavTransport } from '@/services/source-webdav-transport';
type Row = {
  kind: string;
  header?: string | null;
  mode?: string;
  user?: string;
  password?: string;
  method?: string;
  path?: string;
  base?: string;
  body?: string;
  extra?: Record<string, string>;
  nonces?: string[];
  responses?: { status: number; headers?: Record<string, string> }[];
};
const names = { none: 'NoAuth', basic: 'BasicAuth', digest: 'DigestAuth' };
const snapshot = (auth: SourceDavAuth) => ({
  mode: names[auth.mode],
  ...(auth.mode === 'digest' ? { parts: auth.parts } : {}),
});
function setup(row: Row) {
  let nonceCalls = 0;
  return {
    primitives: {
      md5: async (text: string) =>
        require('node:crypto')
          .createHash('md5')
          .update(text, 'utf8')
          .digest('hex'),
      nonce: async () => {
        const values = row.nonces ?? ['0123456789abcdef'];
        return values[nonceCalls++ % values.length];
      },
    },
    calls: () => nonceCalls,
  };
}
test('546actual installed DigestParts/Auth cases match complete headers, MD5 variants, UTF8/Base64 and Uri escaping', async () => {
  for (let i = 0; i < cases.length; i++) {
    const row = cases[i] as Row;
    if (row.kind === 'request') continue;
    let actual: unknown;
    if (row.kind === 'parts')
      actual = { parts: parseSourceDigestParts(row.header ?? null) };
    else {
      const state = setup(row),
        auth = new SourceDavAuth(row.user!, row.password!, state.primitives);
      auth.mode = row.mode as SourceDavAuthMode;
      if (auth.mode === 'digest')
        auth.parts = parseSourceDigestParts(row.header ?? null);
      try {
        actual = {
          ok: true,
          authorization: await auth.authorize(row.method!, row.path!),
          ...snapshot(auth),
          nonceCalls: state.calls(),
        };
      } catch {
        actual = { ok: false, ...snapshot(auth), nonceCalls: state.calls() };
      }
    }
    expect({ i, ...(actual as object) }).toEqual({ i, ...expected[i] });
  }
});
test('38complete installed WdDio.req traces match first challenge, stale nonce,302method/body/headers replay and unsupported-status behavior', async () => {
  for (let i = 0; i < cases.length; i++) {
    const row = cases[i] as Row;
    if (row.kind !== 'request') continue;
    const state = setup(row),
      trace: unknown[] = [];
    let index = 0;
    const client = new SourceDavTransport(
      { url: row.base!, user: row.user!, password: row.password! },
      async (url, options) => {
        trace.push({
          url,
          method: options.method,
          body: options.body ?? null,
          headers: Object.fromEntries(
            Object.entries(options.headers ?? {}).map(([k, v]) => [
              k.toLowerCase(),
              v,
            ]),
          ),
        });
        const step = row.responses![index++];
        if (!step) throw Error('Script exhausted');
        return {
          status: step.status,
          headers: {
            get: (name: string) =>
              Object.entries(step.headers ?? {}).find(
                ([key]) => key.toLowerCase() === name.toLowerCase(),
              )?.[1] ?? null,
          },
        } as Response;
      },
      state.primitives,
    );
    let actual: unknown;
    try {
      const response = await client.request(
        row.path!,
        row.method!,
        row.body,
        row.extra,
      );
      actual = {
        ok: true,
        status: response.status,
        trace,
        ...snapshot(client.auth),
        nonceCalls: state.calls(),
      };
    } catch {
      actual = {
        ok: false,
        trace,
        ...snapshot(client.auth),
        nonceCalls: state.calls(),
      };
    }
    expect({ i, ...(actual as object) }).toEqual({ i, ...expected[i] });
  }
});
