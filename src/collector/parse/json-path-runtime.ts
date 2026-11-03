import parse from 'jsonpath-rfc9535/parser';

/** Trusted parser AST subset shared by Source type validation and evaluation. */
export type AstNode = {
  type: string;
  name?: string;
  arguments?: AstNode[];
  expression?: AstNode;
  left?: AstNode;
  right?: AstNode;
  value?: unknown;
  node?: AstNode;
  selectors?: AstNode[];
  segments?: AstNode[];
  op?: string;
  start?: number | null;
  end?: number | null;
  step?: number | null;
};
type Kind = 'value' | 'singular' | 'nodes' | 'logical';

/** Match the installed Dart json_path0.9.0 parser's read-stage boundaries after
 * RestrictedJsonPath validation has passed. The RFC engine handles complete
 * unions/filters; this adapter retains Source integer/UTF-16 diagnostics and
 * reports the start of a failed segment, as PetitParser's segment.star().end(). */
export function assertSourceJsonPathRuntime(expression: string): void {
  const syntax = (at: number): never => {
    const lines = expression.slice(0, at).split(/\r\n|\r|\n/);
    throw Error(
      `ParserException[${lines.length}:${lines[lines.length - 1].length + 1}]: end of input expected`,
    );
  };
  // Dart validates RFC function arity/types while building the query, including
  // when the document has no matching rows. The JS evaluator checks some of
  // these lazily, so retain Source's eager read-stage rejection here.
  const kinds = (node: AstNode, at: number): Kind => {
    if (node.type === 'Literal') return 'value';
    if (node.type === 'FilterQuery') return kinds(node.value as AstNode, at);
    if (node.type === 'FunctionExpr') {
      const signatures: Record<string, { args: Kind[]; result: Kind }> = {
        count: { args: ['nodes'], result: 'value' },
        length: { args: ['value'], result: 'value' },
        value: { args: ['nodes'], result: 'value' },
        match: { args: ['value', 'value'], result: 'logical' },
        search: { args: ['value', 'value'], result: 'logical' },
      };
      const signature = Object.prototype.hasOwnProperty.call(
        signatures,
        node.name!,
      )
        ? signatures[node.name!]
        : undefined;
      const args = node.arguments ?? [];
      if (!signature || args.length !== signature.args.length) syntax(at);
      args.forEach((arg, i) => {
        const actual = kinds(arg, at),
          wanted = signature!.args[i];
        if (
          actual !== wanted &&
          !(actual === 'singular' && (wanted === 'nodes' || wanted === 'value'))
        )
          syntax(at);
      });
      return signature!.result;
    }
    if (node.type === 'TestExpr') {
      const actual = kinds(node.expression!, at);
      if (actual === 'value') syntax(at);
      return 'logical';
    }
    if (node.type === 'ComparisonExpr') {
      for (const arg of [node.left!, node.right!])
        if (!['value', 'singular'].includes(kinds(arg, at))) syntax(at);
      return 'logical';
    }
    if (node.type === 'LogicalNotExpr') {
      if (kinds(node.expression!, at) !== 'logical') syntax(at);
      return 'logical';
    }
    if (node.type === 'LogicalAndExpr' || node.type === 'LogicalOrExpr') {
      if (
        kinds(node.left!, at) !== 'logical' ||
        kinds(node.right!, at) !== 'logical'
      )
        syntax(at);
      return 'logical';
    }
    let singular = true;
    for (const segment of node.segments ?? []) {
      const child = segment.node!;
      if (segment.type === 'DescendantSegment') singular = false;
      if (child.type === 'BracketedSelection') {
        const selectors = child.selectors!;
        if (selectors.length !== 1) singular = false;
        for (const selector of selectors) {
          if (
            selector.type === 'FilterSelector' &&
            kinds(selector.value as AstNode, at) !== 'logical'
          )
            syntax(at);
          if (
            selector.type !== 'NameSelector' &&
            selector.type !== 'IndexSelector'
          )
            singular = false;
        }
      } else if (
        child.type !== 'MemberNameShorthand' &&
        child.type !== 'NameSelector' &&
        child.type !== 'IndexSelector'
      )
        singular = false;
    }
    return singular ? 'singular' : 'nodes';
  };
  const literals = (segment: string, start: number) => {
    for (let index = 1; index < segment.length - 1; ) {
      const char = segment[index];
      if (char === '"' || char === "'") {
        const quote = char;
        let decoded = '',
          closed = false;
        for (index++; index < segment.length; index++) {
          const next = segment[index];
          if (next === quote) {
            closed = true;
            index++;
            break;
          }
          if (next.charCodeAt(0) < 32) syntax(start);
          if (next !== '\\') {
            decoded += next;
            continue;
          }
          const escape = segment[++index];
          if (escape === quote || escape === '\\' || escape === '/')
            decoded += escape;
          else if (escape && 'bfnrt'.includes(escape)) {
            decoded += (
              { b: '\b', f: '\f', n: '\n', r: '\r', t: '\t' } as Record<
                string,
                string
              >
            )[escape];
          } else if (
            escape === 'u' &&
            /^[a-fA-F0-9]{4}$/.test(segment.slice(index + 1, index + 5))
          ) {
            decoded += String.fromCharCode(
              parseInt(segment.slice(index + 1, index + 5), 16),
            );
            index += 4;
          } else syntax(start);
        }
        if (!closed) syntax(start);
        if (
          /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/.test(
            decoded,
          )
        )
          throw Error(
            'FormatException: Invalid UTF code units in childSelector.',
          );
      } else if (/[A-Za-z_]/.test(char)) {
        while (/[A-Za-z0-9_]/.test(segment[index] ?? '')) index++;
      } else if (char === '-' || /[0-9]/.test(char)) {
        const literal =
          /^-?(?:0|[1-9][0-9]*)(?:\.[0-9]+)?(?:[eE][-+]?[0-9]+)?/.exec(
            segment.slice(index),
          );
        if (!literal) {
          index++;
          continue;
        }
        if (/^-?[0-9]+$/.test(literal[0])) {
          const integer = BigInt(literal[0]);
          if (integer < -9223372036854775808n || integer > 9223372036854775807n)
            throw Error(
              `FormatException: ${integer < 0 ? 'Negative' : 'Positive'} input exceeds the limit of integer\n${literal[0]}`,
            );
          if (integer < -9007199254740991n || integer > 9007199254740991n)
            syntax(start);
        }
        index += literal[0].length;
      } else index++;
    }
  };
  for (let index = 1; index < expression.length; ) {
    if (expression[index] === '.') {
      const name = /^\.[A-Za-z_][A-Za-z0-9_]*/.exec(expression.slice(index));
      if (!name) syntax(index);
      index += name![0].length;
    } else if (expression[index] === '[') {
      const start = index++;
      let quote: string | undefined,
        escaped = false;
      for (; index < expression.length; index++) {
        const char = expression[index];
        if (escaped) escaped = false;
        else if (char === '\\') escaped = true;
        else if (quote) {
          if (char === quote) quote = undefined;
        } else if (char === '"' || char === "'") quote = char;
        else if (char === ']') break;
      }
      const segment = expression.slice(start, index + 1);
      literals(segment, start);
      try {
        kinds(parse('$' + segment) as AstNode, start);
      } catch {
        syntax(start);
      }
      index++;
    } else syntax(index);
  }
}
