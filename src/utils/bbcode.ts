/** 源 BBCode 的安全树解析。未知/不闭合标签保留原文；不执行 HTML 或表达式。 */
export type BBNode =
  | { kind: 'text'; text: string }
  | { kind: 'tag'; tag: string; attr?: string; children: BBNode[] };
const tags = new Set([
  'b',
  'i',
  'u',
  's',
  'size',
  'color',
  'quote',
  'code',
  'spoiler',
  'mask',
  'img',
  'url',
  'align',
  'center',
]);
export const safeWebUrl = (value: string) =>
  /^https?:\/\/[^\s]+$/i.test(value) ? value : null;
export const nodeText = (nodes: BBNode[]): string =>
  nodes.map(n => (n.kind === 'text' ? n.text : nodeText(n.children))).join('');
/** Keep document order and duplicate images: the clicked occurrence owns its index. */
export function bbcodeImages(nodes: BBNode[]) {
  const images: { node: BBNode; uri: string }[] = [];
  function visit(items: BBNode[]) {
    for (const node of items) {
      if (node.kind !== 'tag') continue;
      if (node.tag === 'img') {
        const uri = safeWebUrl(nodeText(node.children).trim());
        if (uri) images.push({ node, uri });
      } else visit(node.children);
    }
  }
  visit(nodes);
  return images;
}
export function parseBBCode(input: string): BBNode[] {
  const root: BBNode[] = [];
  const stack: { tag: string; raw: string; attr?: string; nodes: BBNode[] }[] =
    [{ tag: '', raw: '', nodes: root }];
  const re = /\[(\/?)([a-z]+)(?:=([^\]]*))?\]/gi;
  let pos = 0,
    match: RegExpExecArray | null;
  const add = (text: string) => {
    if (text) stack[stack.length - 1].nodes.push({ kind: 'text', text });
  };
  const source = input.slice(0, 200000);
  while ((match = re.exec(source))) {
    add(source.slice(pos, match.index));
    pos = re.lastIndex;
    const tag = match[2].toLowerCase();
    if (!tags.has(tag)) {
      add(match[0]);
      continue;
    }
    if (match[1]) {
      if (stack.length > 1 && stack[stack.length - 1].tag === tag) {
        const item = stack.pop()!;
        stack[stack.length - 1].nodes.push({
          kind: 'tag',
          tag,
          attr: item.attr,
          children: item.nodes,
        });
      } else add(match[0]);
    } else if (stack.length < 24)
      stack.push({ tag, raw: match[0], attr: match[3], nodes: [] });
    else add(match[0]);
  }
  add(source.slice(pos));
  while (stack.length > 1) {
    const item = stack.pop()!;
    stack[stack.length - 1].nodes.push(
      { kind: 'text', text: item.raw },
      ...item.nodes,
    );
  }
  return root;
}
export function smileUrl(text: string): string | null {
  let m = /^\(bgm(\d+)\)$/i.exec(text);
  if (m) {
    const n = Number(m[1]);
    if (n < 1 || n > 200) return null;
    return n < 24
      ? `https://bangumi.tv/img/smiles/bgm/${n}.${n === 11 || n === 23 ? 'gif' : 'png'}`
      : `https://bangumi.tv/img/smiles/tv/${String(n - 23).padStart(2, '0')}.gif`;
  }
  m = /^\(musume_(\d+)\)$/.exec(text);
  if (m) return `https://lain.bgm.tv/img/smiles/musume/musume_${m[1]}.gif`;
  const stickers = [
    '(=A=)',
    '(=w=)',
    '(-w=)',
    '(S_S)',
    '(=v=)',
    '(@_@)',
    '(=W=)',
    '(TAT)',
    '(T_T)',
    "(='=)",
    '(=3=)',
    "(= =')",
    '(=///=)',
    '(=.,=)',
    '(:P)',
    '(LOL)',
  ];
  const index = stickers.indexOf(text);
  return index >= 0 ? `https://bangumi.tv/img/smiles/${index + 1}.gif` : null;
}
