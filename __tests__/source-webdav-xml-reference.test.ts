import cases from '../test-support/source-webdav-xml/cases.json';
import expected from '../test-support/source-webdav-xml/results.json';
import { parseSourceDavFiles } from '@/services/source-webdav-client';
import { isSourceShieldDeviceFile } from '@/utils/source-shield';
type Tree = { name: string; text?: string; children?: Tree[] };
const escape = (text: string) =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
function xml(tree: Tree, root = true): string {
  return `<${tree.name}${root ? ' xmlns:d="DAV:" xmlns:q="urn:other"' : ''}>${escape(tree.text ?? '')}${(tree.children ?? []).map(c => xml(c, false)).join('')}</${tree.name}>`;
}
test('95 complete installed Source XML traversal/core scenarios match namespaces/self/status, metadata failures, URI decoding and filename selection', () => {
  for (let i = 0; i < cases.length; i++) {
    let actual: unknown;
    try {
      const files = parseSourceDavFiles(xml(cases[i].tree));
      actual = {
        ok: true,
        files,
        selected: files
          .filter(f => !f.isDir && isSourceShieldDeviceFile(f.name))
          .map(f => f.name),
      };
    } catch {
      actual = { ok: false };
    }
    expect({ name: cases[i].name, ...(actual as object) }).toEqual({
      name: cases[i].name,
      ...expected[i],
    });
  }
});
