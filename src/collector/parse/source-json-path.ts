import parse from 'jsonpath-rfc9535/parser';
import type { AstNode } from './json-path-runtime';
import { retainSourcePathNumbers } from './source-json-path-numbers';
import { SourceRuleNumber } from './source-rule-values';
import { sourceIRegexpMatches } from './source-iregexp';

const nothing = Symbol('Source JSONPath Nothing');
const nodeList = Symbol('Source JSONPath nodes');
type Nodes = { [nodeList]: unknown[] };
const nodes = (values: unknown[]): Nodes => ({ [nodeList]: values });
const isNodes = (value: unknown): value is Nodes =>
  Boolean(value && typeof value === 'object' && nodeList in value);
const scalar = (value: unknown): unknown =>
  isNodes(value)
    ? value[nodeList].length === 1
      ? value[nodeList][0]
      : nothing
    : value;
const logical = (value: unknown): boolean =>
  isNodes(value) ? value[nodeList].length > 0 : value === true;
const object = (value: unknown): value is Record<string, unknown> =>
  value !== null &&
  typeof value === 'object' &&
  !Array.isArray(value) &&
  !(value instanceof SourceRuleNumber);
const children = (value: unknown): unknown[] =>
  Array.isArray(value) ? value : object(value) ? Object.values(value) : [];

function numeric(value: unknown): number | bigint | undefined {
  return value instanceof SourceRuleNumber
    ? (value.integer ?? value.value)
    : typeof value === 'number'
      ? Number.isInteger(value) && Number.isFinite(value)
        ? BigInt(value)
        : value
      : typeof value === 'bigint'
        ? value
        : undefined;
}
function equal(a: unknown, b: unknown): boolean {
  const x = numeric(a),
    y = numeric(b);
  if (x !== undefined && y !== undefined) {
    if (typeof x === typeof y) return x === y;
    // The pinned Dart VM promotes int/double pairs to double, even when the
    // int64 has a distinct exact value. Keep that Source comparison behavior.
    return Number(x) === Number(y);
  }
  if (a === b) return true;
  if (Array.isArray(a) && Array.isArray(b))
    return a.length === b.length && a.every((v, i) => equal(v, b[i]));
  if (object(a) && object(b)) {
    const keys = Object.keys(a);
    return (
      keys.length === Object.keys(b).length &&
      keys.every(
        key =>
          Object.prototype.hasOwnProperty.call(b, key) && equal(a[key], b[key]),
      )
    );
  }
  return false;
}
function slice(value: unknown[], node: AstNode): unknown[] {
  const length = value.length,
    step = node.step ?? 1;
  if (!step) return [];
  const limit = (n: number, lo: number, hi: number) =>
    Math.max(lo, Math.min(hi, n));
  const normalize = (n: number) => (n < 0 ? n + length : n);
  let start =
    node.start == null
      ? step > 0
        ? 0
        : length - 1
      : limit(
          normalize(node.start),
          step > 0 ? 0 : -1,
          step > 0 ? length : length - 1,
        );
  const end =
    node.end == null
      ? step > 0
        ? length
        : -1
      : limit(
          normalize(node.end),
          step > 0 ? 0 : -1,
          step > 0 ? length : length - 1,
        );
  const found: unknown[] = [];
  for (; step > 0 ? start < end : start > end; start += step)
    found.push(value[start]);
  return found;
}

/** Evaluate a parsed query with the actual Dart json_path0.9.0 value semantics.
 * In particular length(String) is UTF-16 length, existence includes false/null,
 * Maps retain insertion order and invalid IRegexp patterns are non-matches.
 * Callers apply Source validation/read-stage guards before entering here. */
export function readSourceJsonPath(
  document: unknown,
  expression: string,
): unknown[] {
  const tree = parse(expression) as AstNode;
  retainSourcePathNumbers(tree, expression);
  const query = (tree: AstNode, current: unknown): unknown[] => {
    let found: unknown[] = [
      tree.type === 'RelQuery' || tree.type === 'RelSingularQuery'
        ? current
        : document,
    ];
    for (const segment of tree.segments ?? []) {
      const next: unknown[] = [];
      for (const value of found) {
        if (segment.type === 'DescendantSegment') {
          const stack = [value];
          while (stack.length) {
            const item = stack.pop();
            next.push(...select(item, segment.node!, current));
            const nested = children(item);
            for (let i = nested.length - 1; i >= 0; i--) stack.push(nested[i]);
          }
        } else next.push(...select(value, segment.node!, current));
      }
      found = next;
    }
    return found;
  };
  const select = (
    value: unknown,
    node: AstNode,
    current: unknown,
  ): unknown[] => {
    if (node.type === 'MemberNameShorthand' || node.type === 'NameSelector') {
      const key = node.value as string;
      return object(value) && Object.prototype.hasOwnProperty.call(value, key)
        ? [value[key]]
        : [];
    }
    if (node.type === 'IndexSelector') {
      if (!Array.isArray(value)) return [];
      const index =
        (node.value as number) < 0
          ? value.length + (node.value as number)
          : (node.value as number);
      return index >= 0 && index < value.length ? [value[index]] : [];
    }
    if (node.type === 'WildcardSelector') return children(value);
    if (node.type === 'SliceSelector')
      return Array.isArray(value) ? slice(value, node) : [];
    if (node.type === 'BracketedSelection')
      return (node.selectors ?? []).flatMap(selector =>
        select(value, selector, current),
      );
    if (node.type === 'FilterSelector')
      return children(value).filter(item =>
        logical(evaluate(node.value as AstNode, item)),
      );
    return [];
  };
  const evaluate = (node: AstNode, current: unknown): unknown => {
    if (node.type === 'Literal') return node.value;
    if (node.type === 'FilterQuery')
      return evaluate(node.value as AstNode, current);
    if (
      [
        'RelQuery',
        'RelSingularQuery',
        'AbsSingularQuery',
        'JsonPathQuery',
      ].includes(node.type)
    )
      return nodes(query(node, current));
    if (node.type === 'TestExpr')
      return logical(evaluate(node.expression!, current));
    if (node.type === 'LogicalNotExpr')
      return !logical(evaluate(node.expression!, current));
    if (node.type === 'LogicalAndExpr')
      return (
        logical(evaluate(node.left!, current)) &&
        logical(evaluate(node.right!, current))
      );
    if (node.type === 'LogicalOrExpr')
      return (
        logical(evaluate(node.left!, current)) ||
        logical(evaluate(node.right!, current))
      );
    if (node.type === 'ComparisonExpr') {
      const left = scalar(evaluate(node.left!, current)),
        right = scalar(evaluate(node.right!, current)),
        same = equal(left, right);
      const a = numeric(left),
        b = numeric(right);
      const mixed = a !== undefined && b !== undefined && typeof a !== typeof b,
        x = mixed ? Number(a) : a,
        y = mixed ? Number(b) : b;
      const less =
          x !== undefined && y !== undefined
            ? x < y
            : typeof left === 'string' &&
              typeof right === 'string' &&
              left < right,
        greater =
          x !== undefined && y !== undefined
            ? x > y
            : typeof left === 'string' &&
              typeof right === 'string' &&
              left > right;
      return node.op === '=='
        ? same
        : node.op === '!='
          ? !same
          : node.op === '<'
            ? less
            : node.op === '>'
              ? greater
              : node.op === '<='
                ? same || less
                : same || greater;
    }
    if (node.type === 'FunctionExpr') {
      const args = (node.arguments ?? []).map(arg => evaluate(arg, current));
      if (node.name === 'count')
        return isNodes(args[0]) ? args[0][nodeList].length : nothing;
      if (node.name === 'value') return scalar(args[0]);
      const first = scalar(args[0]);
      if (node.name === 'length')
        return typeof first === 'string' || Array.isArray(first)
          ? first.length
          : object(first)
            ? Object.keys(first).length
            : nothing;
      const pattern = scalar(args[1]);
      if (
        (node.name === 'match' || node.name === 'search') &&
        typeof first === 'string' &&
        typeof pattern === 'string'
      )
        return sourceIRegexpMatches(first, pattern, node.name === 'search');
      return false;
    }
    return nothing;
  };
  return query(tree, document);
}
