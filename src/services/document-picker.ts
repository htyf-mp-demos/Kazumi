import { Platform, TurboModuleRegistry, type TurboModule } from 'react-native';
import * as FS from '@dr.pogodin/react-native-fs';
import { snapshotScriptDirectory } from '@/services/local-script-directory';
type NativeDocumentPicker = TurboModule & {
  pick(options: {
    mode: 'import';
    allowMultiSelection: false;
    allowVirtualFiles: false;
    type: string[];
  }): Promise<{ uri?: string; name?: string }[]>;
  pickDirectory(options: object): Promise<{uri?:string}>;
  releaseSecureAccess(uris:string[]): Promise<unknown>;
};
type NativeFileAccess = TurboModule & {
  statDir(path:string):Promise<{filename:string; path:string; size:number; type:'file'|'directory'}[]>;
  readFile(path:string, encoding:string):Promise<string>;
};
export type TextDocumentKind = 'rule' | 'danmaku' | 'script-rule' | 'rule-or-script';
/** Host document picker forwards types verbatim: Apple UTIs and Android MIME differ. */
export function textDocumentTypes(
  kind: TextDocumentKind,
  platform = Platform.OS,
) {
  if (platform === 'ios' || platform === 'macos')
    return kind === 'rule-or-script'
      ? ['public.json', 'com.netscape.javascript-source']
      : kind === 'script-rule'
      ? ['com.netscape.javascript-source']
      : kind === 'rule'
      ? ['public.json']
      : ['public.json', 'public.xml', 'public.plain-text'];
  return kind === 'rule-or-script'
    ? ['application/json', 'application/javascript', 'text/javascript', 'text/plain']
    : kind === 'script-rule'
    ? ['application/javascript', 'text/javascript', 'text/plain']
    : kind === 'rule'
    ? ['application/json']
    : ['application/json', 'text/xml', 'application/xml', 'text/plain'];
}
export function documentFilePath(uri: string) {
  const local = /^file:\/\/(?:localhost)?(\/.*)$/i.exec(uri);
  if (!local) return uri;
  try {
    return decodeURIComponent(local[1]);
  } catch {
    return local[1];
  }
}
/** Returns null only when no document was selected; content URIs remain intact. */
async function pickDocument(kind: TextDocumentKind) {
  const picker =
    TurboModuleRegistry.get<NativeDocumentPicker>('RNDocumentPicker');
  if (!picker) throw Error('当前环境不支持文件选择');
  let files: { uri?: string; name?: string }[];
  try {
    files = await picker.pick({
      mode: 'import',
      allowMultiSelection: false,
      allowVirtualFiles: false,
      type: textDocumentTypes(kind),
    });
  } catch (error) {
    if (
      error &&
      typeof error === 'object' &&
      'code' in error &&
      error.code === 'OPERATION_CANCELED'
    )
      return null;
    throw error;
  }
  if (!files[0]) return null;
  if (!files[0].uri) throw Error('无法读取所选文件');
  return files[0] as { uri: string; name?: string };
}
export async function pickTextDocument(kind: TextDocumentKind) {
  const file = await pickDocument(kind);
  return file === null ? null : FS.readFile(documentFilePath(file.uri), 'utf8');
}
/** Preserve the provider's display name; content URI path IDs are not names. */
export async function pickNamedTextDocument(kind: TextDocumentKind) {
  const file = await pickDocument(kind);
  if (file === null) return null;
  const local = /^file:\/\//i.test(file.uri) ? documentFilePath(file.uri) : '';
  const name = file.name || local.split('/').at(-1) || '';
  if (!name) throw Error('无法读取所选文件名');
  return { name, text:await FS.readFile(documentFilePath(file.uri), 'utf8') };
}

/** The standard rule action accepts both formats. A provider without a name
 * can still supply JSON; script imports require a recognizable filename. */
export async function pickRuleDocument() {
  const file = await pickDocument('rule-or-script');
  if (file === null) return null;
  const local = /^file:\/\//i.test(file.uri) ? documentFilePath(file.uri) : '';
  const name = file.name || local.split('/').at(-1) || undefined;
  return { name, text:await FS.readFile(documentFilePath(file.uri), 'utf8') };
}

/** Snapshot while the selected directory's temporary permission is active. */
export async function pickScriptDirectory() {
  const picker = TurboModuleRegistry.get<NativeDocumentPicker>('RNDocumentPicker');
  if (!picker || typeof picker.pickDirectory !== 'function') throw Error('当前环境不支持文件夹选择');
  if (Platform.OS === 'ios' && typeof picker.releaseSecureAccess !== 'function') throw Error('当前环境无法释放文件夹访问权限');
  let selected: {uri?:string};
  try {
    selected = await picker.pickDirectory(Platform.OS === 'ios'
      ? {mode:'open',allowMultiSelection:false,type:['public.folder'],requestLongTermAccess:false}
      : {mode:'open',requestLongTermAccess:false});
  } catch (error) {
    if (error && typeof error === 'object' && 'code' in error && error.code === 'OPERATION_CANCELED') return null;
    throw error;
  }
  if (!selected?.uri) throw Error('无法读取所选文件夹');
  try {
    if (Platform.OS === 'ios') {
      if (!/^file:\/\//i.test(selected.uri)) throw Error('无法读取所选文件夹');
      return await snapshotScriptDirectory(documentFilePath(selected.uri), {
        list: async path => Promise.all((await FS.readDir(path)).map(async child => {
          const info = await FS.stat(child.path);
          return {name:child.name,path:child.path,size:Number(info.size),type:info.isFile() ? 'file' : info.isDirectory() ? 'directory' : 'other'};
        })),
        read: path => FS.readFile(path, 'base64'),
      });
    }
    if (Platform.OS !== 'android' || !/^content:\/\//i.test(selected.uri)) throw Error('当前环境不支持文件夹读取');
    const fs = TurboModuleRegistry.get<NativeFileAccess>('FileAccess');
    if (!fs) throw Error('当前环境不支持文件夹读取');
    return await snapshotScriptDirectory(selected.uri, {
      // This host version resolves every Android tree URI back to its root;
      // attempting to enumerate a nested URI would silently reread the root.
      list: async path => (await fs.statDir(path)).map(child => {
        if (child.type === 'directory') throw Error('当前 Android 文件接口暂不支持嵌套文件夹');
        return {name:child.filename,path:child.path,size:child.size,type:child.type};
      }),
      read: path => fs.readFile(path, 'base64'),
    });
  } finally {
    if (Platform.OS === 'ios') await picker.releaseSecureAccess([selected.uri]);
  }
}
