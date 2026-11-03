import {
  Parser,
  html,
  defaultTreeAdapter,
  serializeOuter,
  type DefaultTreeAdapterMap,
  type Token,
} from 'parse5';

/** html 0.15.6 has no special template insertion mode: template is an ordinary
 * element. Change the token category before parse5's insertion rules run;
 * content/attributes/raw text remain tokenizer-owned. These internal hooks are
 * pinned to parse5 7.3.0 and covered by actual Dart tree fixtures. */
class SourceHtmlParser extends Parser<DefaultTreeAdapterMap> {
  onStartTag(token: Token.TagToken) {
    if (token.tagID === html.TAG_ID.TEMPLATE) token.tagID = html.TAG_ID.UNKNOWN;
    super.onStartTag(token);
  }
  onEndTag(token: Token.TagToken) {
    if (token.tagID === html.TAG_ID.TEMPLATE) token.tagID = html.TAG_ID.UNKNOWN;
    super.onEndTag(token);
  }
}
const treeAdapter = {
  ...defaultTreeAdapter,
  getTemplateContent: (element: DefaultTreeAdapterMap['template']) =>
    element.content ?? {
      nodeName: '#document-fragment' as const,
      childNodes: element.childNodes,
    },
};

/** Parse into the Source-era HTML5 tree without global changes or HTML rewrites. */
export function parseSourceHtml5(raw: string) {
  const parser = new SourceHtmlParser({ treeAdapter });
  parser.tokenizer.write(raw, true);
  return parser.document;
}

/** Serialize fragments with Source's ordinary-template children and HTML syntax. */
export function sourceHtmlOuter(node: DefaultTreeAdapterMap['node']): string {
  return serializeOuter(node, { treeAdapter });
}
