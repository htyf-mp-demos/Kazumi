import { MAX_LOCAL_SCRIPT_BYTES, MAX_LOCAL_SCRIPT_FILE_BYTES, MAX_LOCAL_SCRIPT_FILES, validLocalScriptPath } from '@/collector/script/script-source';
import { decodeBase64Bytes, encodeBase64Bytes } from '@/utils/base64';

type Entry = {name:string; path:string; type:'file'|'directory'|'other'; size:number};
type Adapter = {list(path:string):Promise<Entry[]>; read(path:string):Promise<string>};

/** Read the selected tree once; never retain document-provider access. */
export async function snapshotScriptDirectory(root:string, adapter:Adapter) {
  const files: {path:string; base64:string}[] = [], seen = new Set<string>();
  let total = 0, count = 0;
  async function visit(path:string, prefix:string, depth:number):Promise<void> {
    if (depth > 32) throw Error('规则文件目录层级过深');
    const entries = await adapter.list(path);
    if (!Array.isArray(entries)) throw Error('无法读取规则文件夹');
    for (const entry of entries) {
      if (++count > MAX_LOCAL_SCRIPT_FILES) throw Error('规则文件过多');
      const relative = prefix ? `${prefix}/${entry.name}` : entry.name;
      if (!validLocalScriptPath(relative) || entry.name.includes('/') || seen.has(relative.normalize('NFC'))) throw Error('规则文件路径无效');
      seen.add(relative.normalize('NFC'));
      if (entry.type === 'directory') await visit(entry.path, relative, depth + 1);
      else if (entry.type === 'file') {
        if (!Number.isSafeInteger(entry.size) || entry.size < 0 || entry.size > MAX_LOCAL_SCRIPT_FILE_BYTES || total + entry.size > MAX_LOCAL_SCRIPT_BYTES) throw Error('规则文件过大');
        const encoded = await adapter.read(entry.path);
        if (typeof encoded !== 'string' || encoded.length > Math.ceil(MAX_LOCAL_SCRIPT_FILE_BYTES / 3) * 4) throw Error('规则文件过大');
        const bytes = decodeBase64Bytes(encoded);
        if (encodeBase64Bytes(bytes) !== encoded) throw Error('规则文件内容无效');
        total += bytes.length;
        if (bytes.length > MAX_LOCAL_SCRIPT_FILE_BYTES || total > MAX_LOCAL_SCRIPT_BYTES) throw Error('规则文件过大');
        files.push({path:relative,base64:encoded});
      } else throw Error('规则文件夹包含不支持的文件');
    }
  }
  await visit(root, '', 0);
  const entries = files.filter(file => !file.path.includes('/') && /\.m?js$/i.test(file.path));
  if (!entries.length) throw Error('规则文件夹根目录没有 JavaScript 入口文件');
  return {entries:entries.map(file => file.path), files};
}
