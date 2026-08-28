declare module 'xpath' {
  export function select(
    expression: string,
    node: Node,
  ): Node[] | Node | string | number | boolean | null;

  export function useNamespaces(
    namespaces: Record<string, string>,
  ): typeof select;
}

declare module '@xmldom/xmldom' {
  export class DOMParser {
    parseFromString(source: string, mimeType: string): Document;
  }
}
