const { Buffer } = require('node:buffer');
/** Explicit native-file adapter for history service tests. Moves/copies reject
 * an existing destination, matching the inspected RNFS iOS implementation. */
type Entry = { bytes: Uint8Array; directory: boolean; modified: number };
export const historyFiles = new Map<string, Entry>();
const get = (path: string) => {
  const entry = historyFiles.get(path);
  if (!entry) throw Error('ENOENT:' + path);
  return entry;
};
export const putHistoryFile = (path: string, value: string | Uint8Array) =>
  historyFiles.set(path, {
    bytes: typeof value === 'string' ? Buffer.from(value) : Buffer.from(value),
    directory: false,
    modified: Date.now(),
  });
export const historyFileText = (path: string) =>
  Buffer.from(get(path).bytes).toString('utf8');
export const historyNativeFs = {
  DocumentDirectoryPath: '/tmp',
  exists: jest.fn(async (p: string) => historyFiles.has(p)),
  mkdir: jest.fn(async (p: string) => {
    if (!historyFiles.has(p))
      historyFiles.set(p, {
        bytes: Buffer.alloc(0),
        directory: true,
        modified: Date.now(),
      });
  }),
  stat: jest.fn(async (p: string) => ({
    size: get(p).bytes.length,
    mtime: new Date(get(p).modified),
  })),
  read: jest.fn(
    async (
      p: string,
      size: number,
      position: number,
      encoding: 'utf8' | 'base64',
    ) =>
      Buffer.from(get(p).bytes.subarray(position, position + size)).toString(
        encoding,
      ),
  ),
  readFile: jest.fn(async (p: string, encoding: 'utf8' | 'base64') =>
    Buffer.from(get(p).bytes).toString(encoding),
  ),
  writeFile: jest.fn(
    async (p: string, data: string, encoding: 'utf8' | 'base64') => {
      putHistoryFile(p, Buffer.from(data, encoding));
    },
  ),
  appendFile: jest.fn(
    async (p: string, data: string, encoding: 'utf8' | 'base64') => {
      const previous = historyFiles.get(p)?.bytes ?? Buffer.alloc(0);
      putHistoryFile(p, Buffer.concat([previous, Buffer.from(data, encoding)]));
    },
  ),
  readDir: jest.fn(async (p: string) =>
    [...historyFiles]
      .filter(
        ([path]) =>
          path.startsWith(p + '/') && !path.slice(p.length + 1).includes('/'),
      )
      .map(([path, e]) => ({
        path,
        name: path.slice(p.length + 1),
        size: e.bytes.length,
        mtime: new Date(e.modified),
        isDirectory: () => e.directory,
        isFile: () => !e.directory,
      })),
  ),
  copyFile: jest.fn(async (from: string, to: string) => {
    if (historyFiles.has(to)) throw Error('EEXIST');
    putHistoryFile(to, get(from).bytes);
  }),
  moveFile: jest.fn(async (from: string, to: string) => {
    if (historyFiles.has(to)) throw Error('EEXIST');
    historyFiles.set(to, get(from));
    historyFiles.delete(from);
  }),
  unlink: jest.fn(async (p: string) => {
    get(p);
    for (const key of historyFiles.keys())
      if (key === p || key.startsWith(p + '/')) historyFiles.delete(key);
  }),
};
