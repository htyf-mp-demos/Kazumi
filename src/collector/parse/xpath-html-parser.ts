/** HTML5 tree + the original Source XPath selector dialect. */
import { DOMImplementation } from '@xmldom/xmldom';
import type { DefaultTreeAdapterMap } from 'parse5';
import { parseSourceHtml5, sourceHtmlOuter } from './source-html5';
import { sourceTrim } from '@/utils/source-string';
import { querySourceXPath } from './source-xpath-select';
type DomElement = Node & {
  textContent?: string | null;
  nodeValue?: string | null;
  getAttribute?: (name: string) => string | null;
};

export class XPathRuleFormatError extends Error {
  constructor(
    readonly expression: string,
    readonly kind = 'invalidSelector',
    message = `XPath 无效或为空: ${expression}`,
    readonly cause?: unknown,
  ) {
    super(message);
    this.name = 'XPathRuleFormatError';
  }
  toString() {
    return `XPathRuleFormatException.${this.kind}: ${this.message}${this.cause != null ? ` (${String(this.cause)})` : ''}`;
  }
}

/** Add the Source field context without discarding the parser's actual cause. */
export function runXPathSelector<T>(
  label: string,
  expression: string,
  query: () => T,
): T {
  if (!sourceTrim(expression))
    throw new XPathRuleFormatError(
      expression,
      'invalidSelector',
      `${label} XPath 不能为空`,
    );
  try {
    return query();
  } catch (error) {
    throw new XPathRuleFormatError(
      expression,
      'invalidSelector',
      `${label} XPath 无效: ${expression}`,
      error,
    );
  }
}
/** 使用与 Flutter html/parser 一致的 HTML5 树修复，再构造 XPath 可查询的 DOM。 */
export function parseHtmlDocument(html: string): Element {
  const doc = new DOMImplementation().createDocument(null, 'html', null);
  doc.removeChild(doc.documentElement);
  // Source non-element fragments use node.text,which is empty for Document.
  doc.toString = () => '';
  function append(
    parent: globalThis.Node,
    node: DefaultTreeAdapterMap['node'],
  ) {
    if (node.nodeName === '#text') {
      parent.appendChild(
        doc.createTextNode(
          (node as DefaultTreeAdapterMap['textNode']).value,
        ) as unknown as Node,
      );
      return;
    }
    if (node.nodeName === '#comment') {
      parent.appendChild(
        doc.createComment(
          (node as DefaultTreeAdapterMap['commentNode']).data,
        ) as unknown as Node,
      );
      return;
    }
    if ('tagName' in node) {
      const element = doc.createElement(node.tagName);
      element.toString = () => sourceHtmlOuter(node);
      for (const attr of node.attrs)
        element.setAttribute(
          attr.prefix ? `${attr.prefix}:${attr.name}` : attr.name,
          attr.value,
        );
      parent.appendChild(element as unknown as Node);
      for (const child of node.childNodes)
        append(element as unknown as Node, child);
    }
  }
  for (const child of parseSourceHtml5(html).childNodes)
    append(doc as unknown as Node, child);
  return doc.documentElement as unknown as Element;
}

/** Source's full selector result keeps elements behind attribute/function outputs. */
export function queryXPathNodes(context: Node, expression: string): Node[] {
  return querySourceXPath(context, expression).nodes;
}

export function queryXPathText(context: Node, expression: string): string {
  const nodes = queryXPathNodes(context, expression);
  const first = nodes[0] as DomElement | undefined;
  if (!first) {
    return '';
  }
  return sourceTrim(first.textContent ?? first.nodeValue ?? '');
}

export function queryXPathAttribute(
  context: Node,
  expression: string,
  attribute: string,
): string {
  const nodes = queryXPathNodes(context, expression);
  const first = nodes[0] as DomElement | undefined;
  if (!first) {
    return '';
  }
  const fromElement = first.getAttribute?.(attribute);
  if (fromElement) {
    return fromElement;
  }
  // 支持 //a/@href、@href 等返回属性节点的情况
  return first.nodeValue ?? '';
}

/**
 * 搜索页专用：遍历 searchList，提取每项的 name 与 href。
 * 单条解析失败时跳过，与 Kazumi Plugin.queryBangumi 行为一致。
 */
export function queryXPathList(
  document: Node,
  listExpression: string,
  nameExpression: string,
  resultExpression: string,
): Array<{ name: string; src: string }> {
  const items: Array<{ name: string; src: string }> = [];
  for (const node of queryXPathNodes(document, listExpression)) {
    try {
      const name = queryXPathText(node, nameExpression);
      const src = queryXPathAttribute(node, resultExpression, 'href');
      if (name && src) {
        items.push({ name, src });
      }
    } catch (error) {
      if (error instanceof XPathRuleFormatError) throw error;
    }
  }
  return items;
}
