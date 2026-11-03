import { SOURCE_XPATH_NOTICES } from './source-xpath-notices';
import { sourceTrim } from '@/utils/source-string';
import { sourceRuleInt } from './source-rule-values';

/** Port of xpath_selector 3.0.2's selector grammar and execution order.
 * It deliberately retains that library's nonstandard empty token groups,
 * union order, per-parent positions and element-backed attribute results.
 * See test-support/source-xpath172/dependencies for the original BSD source. */
export class SourceXPathError extends Error {
  static readonly thirdPartyNotices = SOURCE_XPATH_NOTICES;
  toString() {
    return this.message;
  }
}
const fail = (message: string): never => {
  throw new SourceXPathError(message);
};
const unsupported = (message: string): never =>
  fail(`Unsupported operation: ${message}`);
const format = (message: string): never => fail(`FormatException: ${message}`);
type Axis =
  | 'ancestor'
  | 'ancestor-or-self'
  | 'child'
  | 'descendant'
  | 'descendant-or-self'
  | 'following'
  | 'following-sibling'
  | 'parent'
  | 'preceding-sibling'
  | 'self'
  | 'attribute';
type Selector = {
  descendant: boolean;
  axis?: Axis;
  nodeTest: string;
  predicates: string[];
  attr?: string;
  fn?: string;
};
const axes: Axis[] = [
  'ancestor',
  'ancestor-or-self',
  'child',
  'descendant',
  'descendant-or-self',
  'following',
  'following-sibling',
  'parent',
  'preceding-sibling',
  'self',
  'attribute',
];
const tokenPattern = /\/{0,2}@?[\w*-]+:{0,2}[*\w]*(?:\[.+?\])*(?:\(\))?/g;
const predicates = /\[(?<predicate>.+?)\]/g;
const positionPattern = /position\(\s*\)\s*(?<op><|<=|>|>=)\s*(?<num>\d+)/g;
const equalPattern =
  /(?<not>(?:not)?)\s*\(?\s*(?<function>@?[\w-]+\(?\s*\)?)\s*(?<op>=|~=|\|=|\^=|\$=|\*=|!=)\s*['"](?<value>.+?)['"]\)?/g;
const childPattern = /(?<child>\w+)\s*(?<op><|<=|>|>=)\s*(?<num>\d+)/g;
const functionPattern =
  /(?<not>(?:not)?)\s*\(?\s*(?<function>[\w-]{4,})\s*\(\s*(?<param1>.+?)\s*,\s*['"](?<param2>.+?)\s*['"]\s*\)\)?/g;
const matches = (pattern: RegExp, text: string) => {
  const out: RegExpExecArray[] = [];
  pattern.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(text)) !== null) out.push(match);
  pattern.lastIndex = 0;
  return out;
};
const unique = (nodes: Node[]) => [...new Set(nodes)];
const children = (node: Node): Node[] =>
  Array.from(node.childNodes ?? []).filter(n => n.nodeType === 1);
const attributes = (node: Node): Record<string, string> =>
  node.nodeType === 1
    ? Object.assign(
        Object.create(null),
        Object.fromEntries(
          Array.from((node as Element).attributes).map(a => [a.name, a.value]),
        ),
      )
    : Object.create(null);
const text = (node: Node) => node.textContent ?? '';
const name = (node: Node) => (node.nodeType === 1 ? node.nodeName : null);
const int = (value: string): bigint | null => {
  try {
    return sourceRuleInt(value);
  } catch {
    return null;
  }
};
function parseToken(input: string): Selector {
  const descendant = input.startsWith('//');
  if (!input.startsWith('/'))
    return format(`'${input}' is not a valid xpath query string`);
  const source = input.slice(descendant ? 2 : 1),
    base: Selector = { descendant, nodeTest: '*', predicates: [] };
  if (source.startsWith('@'))
    return { ...base, axis: 'self', attr: source.slice(1) };
  if (source === '..') return { ...base, axis: 'parent' };
  if (source === '.') return { ...base, axis: 'self' };
  if (source === 'node()')
    return { ...base, axis: 'child', nodeTest: 'node()' };
  if (/^\w*\(\s*\)$/.test(source)) return { ...base, axis: 'self', fn: source };
  let withoutAxis = source;
  if (source.includes('::')) {
    const parts = source.split('::');
    if (parts.length > 2) return unsupported('Not support multiple axis');
    const axis = sourceTrim(parts[0]);
    if (!axes.includes(axis as Axis))
      return format(`not support axis: ${axis}`);
    base.axis = axis as Axis;
    withoutAxis = sourceTrim(parts[1]);
  }
  const found = matches(predicates, withoutAxis);
  base.nodeTest = found.reduce((s, m) => s.replaceAll(m[0], ''), withoutAxis);
  base.predicates = found.map(m => m.groups!.predicate);
  if (base.nodeTest === '.' || base.nodeTest === '..') {
    base.axis = base.nodeTest === '.' ? 'self' : 'parent';
    base.nodeTest = '*';
  }
  return base;
}
function descendants(node: Node): Node[] {
  return children(node).flatMap(n => [n, ...descendants(n)]);
}
function ancestors(node: Node): Node[] {
  const out: Node[] = [];
  for (let p = node.parentNode; p; p = p.parentNode)
    if (name(p) != null) out.push(p);
  return out;
}
function siblings(node: Node, backwards = false): Node[] {
  const out: Node[] = [];
  for (
    let p = backwards ? node.previousSibling : node.nextSibling;
    p;
    p = backwards ? p.previousSibling : p.nextSibling
  )
    if (p.nodeType === 1) out.push(p);
  return out;
}
function axisNodes(node: Node, axis?: Axis): Node[] {
  switch (axis) {
    case 'self':
    case 'attribute':
      return [node];
    case 'parent':
      return node.parentNode ? [node.parentNode] : [];
    case 'ancestor':
      return ancestors(node);
    case 'ancestor-or-self':
      return [node, ...ancestors(node)];
    case 'descendant':
      return descendants(node);
    case 'descendant-or-self':
      return [node, ...descendants(node)];
    case 'following-sibling':
      return siblings(node);
    case 'preceding-sibling':
      return siblings(node, true);
    case 'following': {
      let root = node;
      while (root.parentNode) root = root.parentNode;
      let found = false;
      return descendants(root).filter(n => {
        if (n === node) found = true;
        return found;
      });
    }
    default:
      return children(node);
  }
}
function elementFunction(node: Node, fn: string): string | null {
  if (fn.startsWith('@')) return attributes(node)[fn.slice(1)] ?? null;
  switch (fn) {
    case 'text()':
    case 'string()':
      return text(node);
    case 'name()':
    case 'qualified()':
    case 'local-name()':
      return name(node);
    case 'namespace()':
    case 'prefix()':
      return null;
    default:
      return unsupported(`Unsupported function: ${fn}`);
  }
}
function compare(a: bigint, b: bigint, op: string): boolean {
  switch (op) {
    case '<':
      return a < b;
    case '<=':
      return a <= b;
    case '>':
      return a > b;
    case '>=':
      return a >= b;
    case '==':
    case '=':
      return a === b;
    case '!=':
      return a !== b;
    default:
      return fail(`Unknown operator: ${op}`);
  }
}
function stringCompare(a: string, b: string, op: string): boolean {
  switch (op) {
    case '=':
      return a === b;
    case '!=':
      return a !== b;
    case '~=':
      return a.split(' ').includes(b);
    case '*=':
      return a.includes(b);
    case '^=':
      return a.startsWith(b);
    case '$=':
      return a.endsWith(b);
    default:
      return fail(`Unknown operator: ${op}`);
  }
}
function positionMatch(
  node: Node,
  index: number,
  match: RegExpMatchArray,
): boolean {
  return compare(
    BigInt(index + 1),
    int(match.groups!.num) ?? 0n,
    match.groups!.op,
  );
}
function equalMatch(
  node: Node,
  _index: number,
  match: RegExpMatchArray,
): boolean {
  const g = match.groups!,
    left = elementFunction(node, g.function.replaceAll(' ', ''));
  if (left == null) return false;
  const value = stringCompare(left, g.value, g.op);
  return g.not === 'not' ? !value : value;
}
function childMatch(
  node: Node,
  _index: number,
  match: RegExpMatchArray,
): boolean {
  const g = match.groups!,
    value = children(node)
      .filter(n => name(n) === g.child)
      .map(n => int(text(n)))
      .find(v => v != null);
  return value == null ? false : compare(value, int(g.num) ?? 0n, g.op);
}
function functionMatch(
  node: Node,
  _index: number,
  match: RegExpMatchArray,
): boolean {
  const g = match.groups!,
    fn = sourceTrim(g.function.toLowerCase()),
    left = elementFunction(node, sourceTrim(g.param1.toLowerCase()));
  if (left == null) return false;
  let value: boolean;
  if (fn === 'contains') value = left.includes(g.param2);
  else if (fn === 'starts-with') value = left.startsWith(g.param2);
  else if (fn === 'ends-with') value = left.endsWith(g.param2);
  else return unsupported(`UnSupport ${fn}`);
  return g.not === 'not' ? !value : value;
}
const matchers = [
  [positionPattern, positionMatch],
  [equalPattern, equalMatch],
  [childPattern, childMatch],
  [functionPattern, functionMatch],
] as const;
function matchPredicate(
  node: Node,
  index: number,
  length: number,
  input: string,
): boolean {
  const predicate = input
    .replaceAll(' and ', ' && ')
    .replaceAll(' or ', ' || ')
    .replaceAll(' div ', ' / ')
    .replaceAll(' mod ', ' % ');
  if (predicate.includes(' && ') || predicate.includes(' || ')) {
    let expression = predicate;
    for (const [pattern, match] of matchers)
      for (const m of matches(pattern, predicate))
        expression = expression.replaceAll(m[0], String(match(node, index, m)));
    const value = evaluateBooleanExpression(expression);
    if (typeof value === 'boolean') return value;
    return format(
      `Expression parse error, raw: ${predicate}, replaced: ${predicate}`,
    );
  }
  if (/last\(\s*\)/.test(predicate) || /^\d+$/.test(predicate)) {
    const last = /last\(\s*\)\s*(?<op>\+|\-|\*|\/%\^)\s*(?<num>\d+)/.exec(
      predicate,
    );
    if (last) {
      const a = BigInt(length),
        b = int(last.groups!.num) ?? 0n,
        op = last.groups!.op;
      let result: bigint;
      if (op === '+') result = a + b;
      else if (op === '-') result = a - b;
      else if (op === '*') result = a * b;
      else return fail(`Unknown operator: ${op}`);
      return BigInt.asIntN(64, result) === BigInt(index + 1);
    }
    if (/last\(\s*\)/.test(predicate)) return length === index + 1;
    return (int(predicate) ?? 0n) === BigInt(index + 1);
  }
  for (const [pattern, match] of matchers) {
    const m = matches(pattern, predicate)[0];
    if (m) return match(node, index, m);
  }
  return unsupported(`Unsupported predicate: ${predicate}`);
}

/** Evaluate the expression grammar left after the Source predicate replacements.
 * No eval,Function constructor or host callbacks are used. */
function evaluateBooleanExpression(source: string): unknown {
  type Eval = () => any;
  let at = 0;
  const space = () => {
    while (at < source.length && /[\s\u0085]/.test(source[at])) at++;
  };
  const syntax = (message = 'end of input expected'): never => {
    const lines = source.slice(0, at).split(/\r\n|\r|\n/);
    return fail(
      `ParserException[${lines.length}:${lines[lines.length - 1].length + 1}]: ${message}`,
    );
  };
  const type = (value: unknown) =>
    value === null
      ? 'Null'
      : typeof value === 'boolean'
        ? 'bool'
        : typeof value === 'bigint'
          ? 'int'
          : typeof value === 'number'
            ? 'double'
            : typeof value === 'string'
              ? 'String'
              : value instanceof Map
                ? '_Map<dynamic, dynamic>'
                : Array.isArray(value)
                  ? 'List<dynamic>'
                  : 'Object';
  const bool = (value: unknown): boolean =>
    typeof value === 'boolean'
      ? value
      : fail(`type '${type(value)}' is not a subtype of type 'bool'`);
  const priorities: Record<string, number> = {
    '??': 0,
    '||': 1,
    '&&': 2,
    '|': 3,
    '^': 4,
    '&': 5,
    '==': 6,
    '!=': 6,
    '<=': 7,
    '>=': 7,
    '<': 7,
    '>': 7,
    '<<': 8,
    '>>': 8,
    '+': 9,
    '-': 9,
    '*': 10,
    '/': 10,
    '%': 10,
    '~/': 10,
  };
  const same = (a: unknown, b: unknown) =>
    (typeof a === 'bigint' && typeof b === 'number') ||
    (typeof a === 'number' && typeof b === 'bigint')
      ? Number(a) === Number(b)
      : a === b;
  const wrap = (v: any) => (typeof v === 'bigint' ? BigInt.asIntN(64, v) : v);
  function apply(op: string, left: Eval, right: Eval): Eval {
    return () => {
      const l = left();
      if (op === '&&') return bool(l) && bool(right());
      if (op === '||') return bool(l) || bool(right());
      if (op === '??') return l ?? right();
      const r = right();
      let x = l,
        y = r;
      if (
        (typeof l === 'bigint' && typeof r === 'number') ||
        (typeof l === 'number' && typeof r === 'bigint')
      ) {
        x = Number(l);
        y = Number(r);
      }
      if (['&', '|', '^', '<<', '>>'].includes(op) && typeof r !== 'bigint')
        return fail(
          `type '${type(r)}' is not a subtype of type 'int' of 'other'`,
        );
      switch (op) {
        case '==':
          return same(l, r);
        case '!=':
          return !same(l, r);
        case '<':
          return x < y;
        case '<=':
          return x <= y;
        case '>':
          return x > y;
        case '>=':
          return x >= y;
        case '+':
          return wrap(x + y);
        case '-':
          return wrap(x - y);
        case '*':
          return wrap(x * y);
        case '/':
          return Number(l) / Number(r);
        case '~/':
          return typeof l === 'bigint' && typeof r === 'bigint'
            ? l / r
            : BigInt(Math.trunc(Number(l) / Number(r)));
        case '%': {
          const modulus = y < 0 ? -y : y;
          return ((x % modulus) + modulus) % modulus;
        }
        case '&':
          return l & r;
        case '|':
          return l | r;
        case '^':
          return l ^ r;
        case '<<':
          return l << r;
        case '>>':
          return l >> r;
        default:
          return null;
      }
    };
  }
  function argumentsList(end: string): Eval[] {
    space();
    if (source[at] === end) {
      at++;
      return [];
    }
    const values = [expression()];
    space();
    while (source[at] === ',') {
      at++;
      values.push(expression());
      space();
    }
    if (source[at] !== end) return syntax(`'${end}' expected`);
    at++;
    return values;
  }
  function primary(): Eval {
    space();
    const start = at,
      char = source[at];
    let value: Eval;
    if (char === '(') {
      at++;
      value = expression();
      space();
      if (source[at] !== ')') return syntax("')' expected");
      at++;
    } else if (char === '!' || char === '-' || char === '+' || char === '~') {
      at++;
      const right = primary();
      return () =>
        char === '!'
          ? !bool(right())
          : char === '-'
            ? wrap(-right())
            : char === '~'
              ? ~right()
              : right();
    } else if (char === '[') {
      at++;
      const values = argumentsList(']');
      return () => values.map(v => v());
    } else if (char === '{') {
      at++;
      const pairs: [Eval, Eval][] = [];
      space();
      if (source[at] !== '}')
        for (;;) {
          const key = expression();
          space();
          if (source[at] !== ':') return syntax("':' expected");
          at++;
          const val = expression();
          pairs.push([key, val]);
          space();
          if (source[at] !== ',') break;
          at++;
        }
      if (source[at] !== '}') return syntax("'}' expected");
      at++;
      return () => new Map(pairs.map(([k, v]) => [k(), v()]));
    } else if (char === '"' || char === "'") {
      at++;
      let raw = '',
        closed = false;
      for (; at < source.length; at++) {
        const c = source[at];
        if (c === char) {
          at++;
          closed = true;
          break;
        }
        if (c === '\\') {
          const escaped = source[++at];
          if (
            !escaped ||
            !['n', 'r', 't', 'b', 'f', 'v', "'", '"', '\\'].includes(escaped)
          )
            return syntax();
          raw += '\\' + escaped;
        } else raw += c;
      }
      if (!closed) return syntax();
      // Original expressions0.2.5+3 validates escapes while flattening the
      // raw substring,then replaces only this subset. In particular v and
      // escaped backslashes remain raw;decoding character-by-character changes
      // compound-rule conditions such as double-backslash followed by n.
      const escapes: Record<string, string> = {
        n: '\n',
        r: '\r',
        t: '\t',
        b: '\b',
        f: '\f',
        "'": "'",
        '"': '"',
      };
      const decoded = raw.replace(/\\[nrtbf"']/g, value => escapes[value[1]]);
      return () => decoded;
    } else {
      const number =
        /^(?:[0-9]+(?:\.[0-9]+|x[0-9]+|[eE][+-]?[0-9]+)?|\.[0-9]+)/.exec(
          source.slice(at),
        );
      if (number) {
        at += number[0].length;
        const raw = number[0],
          n = /^[0-9]+$|^0x[0-9]+$/.test(raw)
            ? (int(raw) ?? Number(raw))
            : Number(raw);
        return () => n;
      }
      for (const literal of ['true', 'false', 'null'])
        if (source.startsWith(literal, at)) {
          at += literal.length;
          return () =>
            literal === 'true' ? true : literal === 'false' ? false : null;
        }
      const word = /^[A-Za-z_$][A-Za-z0-9_$]*/.exec(source.slice(at));
      if (!word) {
        at = start;
        return syntax();
      }
      if (word[0].startsWith('this')) at += 4;
      else at += word[0].length;
      value = () => null;
    }
    for (;;) {
      const saved = at,
        previous = value;
      try {
        if (source[at] === '.') {
          at++;
          const member = /^[A-Za-z_$][A-Za-z0-9_$]*/.exec(source.slice(at));
          if (!member) return syntax();
          at += member[0].length;
          value = () =>
            fail(
              `ExpressionEvaluatorException: Access of member \`${member[0]}\` not supported for objects of type \`${type(previous())}\`: have you defined a member accessor in the ExpressionEvaluator?`,
            );
        } else if (source[at] === '[') {
          at++;
          const index = expression();
          space();
          if (source[at] !== ']') return syntax();
          at++;
          value = () => {
            const object = previous(),
              key = index();
            if (object === null)
              return fail(
                `NoSuchMethodError: The method '[]' was called on null.\nReceiver: null\nTried calling: [](${String(key)})`,
              );
            return object instanceof Map ? object.get(key) : object[key];
          };
        } else if (source[at] === '(') {
          at++;
          const args = argumentsList(')');
          value = () => {
            args.forEach(v => v());
            return fail("type 'Null' is not a subtype of type 'Function'");
          };
        } else break;
      } catch (error) {
        if (!(error instanceof SourceXPathError)) throw error;
        at = saved;
        break;
      }
    }
    return value;
  }
  function binary(): Eval {
    const values: Eval[] = [primary()],
      ops: string[] = [];
    for (;;) {
      const saved = at;
      space();
      const op = Object.keys(priorities).find(k => source.startsWith(k, at));
      if (!op) {
        at = saved;
        break;
      }
      at += op.length;
      let right: Eval;
      try {
        right = primary();
      } catch (error) {
        if (!(error instanceof SourceXPathError)) throw error;
        at = saved;
        break;
      }
      while (ops.length && priorities[ops[ops.length - 1]] >= priorities[op]) {
        const r = values.pop()!,
          l = values.pop()!;
        values.push(apply(ops.pop()!, l, r));
      }
      ops.push(op);
      values.push(right);
    }
    while (ops.length) {
      const r = values.pop()!,
        l = values.pop()!;
      values.push(apply(ops.pop()!, l, r));
    }
    return values[0];
  }
  function expression(): Eval {
    const left = binary(),
      saved = at;
    space();
    if (source[at] !== '?') {
      at = saved;
      return left;
    }
    try {
      at++;
      const yes = expression();
      space();
      if (source[at] !== ':') return syntax();
      at++;
      const no = expression();
      return () => (bool(left()) ? yes() : no());
    } catch (error) {
      if (!(error instanceof SourceXPathError)) throw error;
      at = saved;
      return left;
    }
  }
  const value = expression();
  space();
  if (at !== source.length) return syntax();
  return value();
}

/** Query with original nodes and eager attribute/function extraction. A document
 * supplied by the strategy is already its HTML root;explicit document contexts
 * returned by a selector must remain documents. */
export function querySourceXPath(
  context: Node,
  expression: string,
): { nodes: Node[]; attrs: (string | null)[] } {
  const root = context;
  const result: Node[] = [],
    attrs: (string | null)[] = [];
  const groups = expression
    .split('|')
    .map(path =>
      matches(tokenPattern, sourceTrim(path)).map(m =>
        parseToken(sourceTrim(m[0])),
      ),
    );
  for (const selectors of groups) {
    let current: Node[] = [root];
    for (const selector of selectors) {
      const next: Node[] = [];
      for (const node of current) {
        const paths = selector.descendant
            ? [node, ...descendants(node)]
            : [node],
          selected: Node[] = [];
        for (const path of paths) {
          let found = axisNodes(path, selector.axis).filter(
            n =>
              selector.attr != null ||
              selector.axis === 'attribute' ||
              ((selector.nodeTest === 'node()' || n.nodeType === 1) &&
                (selector.nodeTest === '*' ||
                  selector.nodeTest === 'node()' ||
                  name(n) === selector.nodeTest)),
          );
          for (const predicate of selector.predicates) {
            const length = found.length;
            found = found.filter((n, i) =>
              matchPredicate(n, i, length, predicate),
            );
          }
          selected.push(...found);
        }
        next.push(...unique(selected));
      }
      current = unique(next);
    }
    const fresh = current.filter(n => !result.includes(n));
    result.push(...fresh);
    const last = selectors[selectors.length - 1];
    if (last)
      for (const node of fresh) {
        if (last.attr != null) {
          if (last.attr === '*') attrs.push(...Object.values(attributes(node)));
          else attrs.push(attributes(node)[last.attr] ?? null);
        } else if (last.fn != null) attrs.push(elementFunction(node, last.fn));
        else if (last.axis === 'attribute') {
          if (last.nodeTest === '*')
            attrs.push(...Object.values(attributes(node)));
          else attrs.push(attributes(node)[last.nodeTest] ?? null);
        }
      }
  }
  return { nodes: result, attrs };
}
