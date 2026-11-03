import {
  CryptoDigestAlgorithm,
  digestStringAsync,
  getRandomBytesAsync,
} from 'expo-crypto';
import {
  SourceDavAuth,
  type SourceDavAuthPrimitives,
} from '@/utils/source-webdav-auth';

export type SourceDavBody = string | Uint8Array;
export type SourceDavServer = { url: string; user: string; password: string };
export class SourceDavResponseError extends Error {
  constructor(
    readonly status: number,
    readonly method: string,
    readonly path: string,
  ) {
    super(`WebDAV HTTP ${status}`);
  }
}
const primitives: SourceDavAuthPrimitives = {
  md5: text => digestStringAsync(CryptoDigestAlgorithm.MD5, text),
  nonce: async () =>
    Array.from(await getRandomBytesAsync(16), byte =>
      byte.toString(16).padStart(2, '0'),
    )
      .join('')
      .slice(0, 16),
};
export const sameSourceDavServer = (a: SourceDavServer, b: SourceDavServer) =>
  a.url === b.url && a.user === b.user && a.password === b.password;
/** Source WdDio.req negotiation/retry loop over a text/binary-body fetch adapter.
 * Source configures no connect/send/receive timeout; no invented total timer.
 * Raw URI/native streaming/header multiplicity still need transport acceptance. */
export class SourceDavTransport {
  readonly auth: SourceDavAuth;
  constructor(
    readonly server: SourceDavServer,
    private readonly send: (
      url: string,
      options: RequestInit,
    ) => Promise<Response> = (url, options) => fetch(url, options),
    authPrimitives: SourceDavAuthPrimitives = primitives,
  ) {
    this.auth = new SourceDavAuth(server.user, server.password, authPrimitives);
  }
  async request(
    path: string,
    method: string,
    body?: SourceDavBody,
    extra: Record<string, string> = {},
  ): Promise<Response> {
    let route = path;
    for (;;) {
      const authorization = await this.auth.authorize(method, route);
      const headers: Record<string, string> = {
        'accept-charset': 'utf-8',
        'Content-Type': 'application/octet-stream',
        ...extra,
      };
      if (authorization !== null) {
        for (const key of Object.keys(headers))
          if (key.toLowerCase() === 'authorization') delete headers[key];
        headers.Authorization = authorization;
      }
      const url = /^(http|https):\/\//.test(route)
        ? route
        : this.server.url.replace(/\/+$/, '') + '/' + route.replace(/^\/+/, '');
      const response = await this.send(url, {
        method,
        body: body instanceof Uint8Array ? new Uint8Array(body).buffer : body,
        headers,
        redirect: 'manual',
      });
      if (response.status === 401) {
        if (
          !this.auth.challenge(
            response.headers?.get('www-authenticate') ?? null,
          )
        )
          throw new SourceDavResponseError(401, method, route);
        continue;
      }
      if (response.status === 302) {
        const location = response.headers?.get('location');
        if (location !== null && location !== undefined) {
          route = location;
          continue;
        }
      }
      return response;
    }
  }
}
