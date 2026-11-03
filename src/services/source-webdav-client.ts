import type { SourceDavBody } from '@/services/source-webdav-transport';
import { DOMParser } from '@xmldom/xmldom';
import { base64, decodeBase64Bytes as toByteArray } from '@/utils/base64';
import { sourceTrim } from '@/utils/source-string';
import { sourceCollectDate } from '@/utils/source-collect-date';

export type SourceDavRequest = (
  path: string,
  method: string,
  body?: SourceDavBody,
  headers?: Record<string, string>,
) => Promise<Response>;
export const sourceDavPropfind = `<d:propfind xmlns:d='DAV:'>
\t\t\t<d:prop>
\t\t\t\t<d:displayname/>
\t\t\t\t<d:resourcetype/>
\t\t\t\t<d:getcontentlength/>
\t\t\t\t<d:getcontenttype/>
\t\t\t\t<d:getetag/>
\t\t\t\t<d:getlastmodified/>
\t\t\t</d:prop>
\t\t</d:propfind>`;
type DavFile = { name: string; isDir: boolean; readonly size: bigint | null };
const slash = (path: string) =>
  (path.startsWith('/') ? path : '/' + path).replace(/\/?$/, '/');
function children(element: Element, name: string) {
  return Array.from(element.childNodes).filter(
    (node): node is Element =>
      node.nodeType === 1 && (node as Element).localName === name,
  );
}
function single<T>(values: T[]): T {
  if (values.length !== 1) throw Error('Invalid WebDAV XML element count');
  return values[0];
}
const text = (element: Element) => element.textContent ?? '';
function validateSize(raw: string) {
  const value = sourceTrim(raw);
  const hexadecimal = /^[+-]?0[xX][\da-fA-F]+$/.test(value);
  if (!hexadecimal && !/^[+-]?\d+$/.test(value))
    throw Error('Invalid WebDAV content length');
  const negative = value.startsWith('-'),
    magnitude = BigInt(value.replace(/^[+-]/, ''));
  const integer = negative ? -magnitude : magnitude;
  if (hexadecimal && negative && magnitude > 9223372036854775808n)
    throw Error('Invalid WebDAV content length');
  if (
    hexadecimal
      ? magnitude > 18446744073709551615n
      : integer < -9223372036854775808n || integer > 9223372036854775807n
  )
    throw Error('Invalid WebDAV content length');
  return hexadecimal ? BigInt.asIntN(64, integer) : integer;
}
function validateDate(raw: string) {
  if (sourceCollectDate(raw) === null) throw Error('Invalid WebDAV timestamp');
}
/** webdav_client1.2.2 WebdavXml.toFiles: any namespace, direct prop children,
 * first successful directory is self, status contains200, metadata is parsed
 * even for files that the caller later ignores. */
export function parseSourceDavFiles(xml: string): DavFile[] {
  const document = new DOMParser({
    errorHandler: {
      warning() {
        throw Error('Invalid WebDAV XML');
      },
      error() {
        throw Error('Invalid WebDAV XML');
      },
      fatalError() {
        throw Error('Invalid WebDAV XML');
      },
    },
  }).parseFromString(xml, 'text/xml');
  const files: DavFile[] = [];
  let skipSelf = true;
  for (const response of Array.from(document.getElementsByTagName('*')).filter(
    e => e.localName === 'response',
  )) {
    const hrefs = children(response, 'href'),
      href = hrefs.length ? text(single(hrefs)) : '';
    for (const propstat of children(response, 'propstat')) {
      if (!text(single(children(propstat, 'status'))).includes('200')) continue;
      for (const prop of children(propstat, 'prop')) {
        const types = children(prop, 'resourcetype'),
          isDir = types.length
            ? children(single(types), 'collection').length > 0
            : false;
        if (skipSelf) {
          skipSelf = false;
          if (isDir) break;
          throw Error('xml parse error(405)');
        }
        for (const name of ['getcontenttype', 'getetag']) {
          const values = children(prop, name);
          if (values.length) single(values);
        }
        const sizes = children(prop, 'getcontentlength');
        const size =
          !isDir && sizes.length ? validateSize(text(single(sizes))) : null;
        const created = children(prop, 'creationdate');
        if (created.length) validateDate(text(single(created)));
        const modified = children(prop, 'getlastmodified');
        if (modified.length) {
          const raw = text(single(modified)).toLowerCase(),
            parts = raw.split(' '),
            months = [
              'jan',
              'feb',
              'mar',
              'apr',
              'may',
              'jun',
              'jul',
              'aug',
              'sep',
              'oct',
              'nov',
              'dec',
            ];
          const month = parts.length === 6 ? months.indexOf(parts[2]) : -1;
          if (raw.endsWith('gmt') && month >= 0)
            validateDate(
              `${parts[3]}-${String(month + 1).padStart(2, '0')}-${parts[1].padStart(2, '0')}T${parts[4]}Z`,
            );
        }
        // Dart Uri.decodeFull consumes ASCII plus percent-encoded UTF8.
        if (/[^\x00-\x7f]/.test(href))
          throw Error('Invalid encoded WebDAV href');
        const decoded = decodeURIComponent(href).replace(/\/+$/, ''),
          index = decoded.lastIndexOf('/');
        // Metadata stays non-enumerable to preserve the existing public
        // name/isDir projection; Source history needs the exact optional size.
        const file = {
          name: (index < 0 ? decoded : decoded.slice(index + 1)) || '/',
          isDir,
        } as DavFile;
        Object.defineProperty(file, 'size', { value: size });
        files.push(file);
        break;
      }
    }
  }
  return files;
}
export type SourceRemoteCommit = {
  remove: (path: string) => Promise<void>;
  upload: (path: string) => Promise<void>;
  rename: (source: string, destination: string) => Promise<void>;
  exists: (path: string) => Promise<boolean>;
};
/** Complete Source WebDavRemoteFileCommitter control flow. Cleanup failures
 * retain their original failure behavior; local merges precede remote publish. */
export async function replaceSourceDavFile(
  temporary: string,
  destination: string,
  io: SourceRemoteCommit,
) {
  const remove = async (path: string) => {
    try {
      await io.remove(path);
    } catch (error) {
      if (await io.exists(path)) throw error;
    }
  };
  await remove(temporary);
  try {
    await io.upload(temporary);
    await remove(destination);
    await io.rename(temporary, destination);
  } catch (error) {
    await remove(temporary);
    throw error;
  }
}
export function sourceDavClient(send: SourceDavRequest, baseUrl: string) {
  const expect = (response: Response, statuses: number[]) => {
    if (!statuses.includes(response.status))
      throw Error(`WebDAV HTTP ${response.status}`);
  };
  const list = async (path: string) => {
    const response = await send(slash(path), 'PROPFIND', sourceDavPropfind, {
      Depth: '1',
      'Content-Type': 'application/xml;charset=UTF-8',
      accept: 'application/xml,text/xml',
      'accept-charset': 'utf-8',
      'accept-encoding': '',
    });
    expect(response, [207]);
    return parseSourceDavFiles(await response.text());
  };
  const exists = async (path: string) => {
    const normalized = path.length > 1 ? path.replace(/\/$/, '') : path,
      index = normalized.lastIndexOf('/'),
      parent = index <= 0 ? '/' : normalized.slice(0, index),
      name = normalized.slice(index + 1);
    try {
      return (await list(parent)).some(file => file.name === name);
    } catch {
      return false;
    }
  };
  const mkdir = async (path: string) => {
    expect(await send(slash(path), 'MKCOL'), [201, 405]);
  };
  const ensureDirectory = async (path: string) => {
    try {
      await mkdir(path);
    } catch (error) {
      if (!(await exists(path))) throw error;
    }
  };
  const mkdirAll = async (path: string) => {
    const response = await send(slash(path), 'MKCOL');
    if ([201, 405].includes(response.status)) return;
    if (response.status !== 409) {
      expect(response, [201, 405]);
      return;
    }
    let sub = '/';
    for (const part of path.split('/').filter(Boolean)) {
      sub += part + '/';
      await mkdir(sub);
    }
  };
  const options = async (path: string) => {
    expect(await send(path, 'OPTIONS', undefined, { Depth: '0' }), [200]);
  };
  const remove = async (path: string) => {
    expect(await send(path, 'DELETE'), [200, 204, 404]);
  };
  const rename = async (
    source: string,
    destination: string,
    overwrite = true,
  ): Promise<void> => {
    const response = await send(source, 'MOVE', undefined, {
      destination: encodeURI(
        baseUrl.replace(/\/+$/, '') + '/' + destination.replace(/^\/+/, ''),
      ),
      overwrite: overwrite ? 'T' : 'F',
    });
    if (response.status === 409) {
      await mkdirAll(destination.slice(0, destination.lastIndexOf('/') + 1));
      return rename(source, destination, overwrite);
    }
    expect(response, [201, 204, 207]);
  };
  return {
    list,
    ensureDirectory,
    remove,
    rename,
    async read(path: string) {
      await options(path);
      const response = await send(path, 'GET');
      expect(response, [200]);
      return response.text();
    },
    async readBytes(path: string) {
      await options(path);
      const response = await send(path, 'GET');
      expect(response, [200]);
      return new Uint8Array(await response.arrayBuffer());
    },
    async publish(
      destination: string,
      body: SourceDavBody,
      temporary = destination + '.cache',
    ) {
      await replaceSourceDavFile(temporary, destination, {
        remove,
        rename,
        exists,
        upload: async path => {
          await options(path);
          await mkdirAll(path.slice(0, path.lastIndexOf('/') + 1));
          expect(
            await send(path, 'PUT', body, {
              'Content-Length': String(
                typeof body === 'string'
                  ? toByteArray(base64(body)).length
                  : body.byteLength,
              ),
            }),
            [200, 201, 204],
          );
        },
      });
    },
  };
}
