import { SourceRuleNumber } from './source-rule-values';
import type { AstNode } from './json-path-runtime';
/** The pinned JS parser discards numeric lexemes. Recover only filter literal
 * tokens after its syntax check; selector indices/slices and quoted text remain
 * parser-owned. This retains the Source int64/double operands before VM comparison rules. */
export function retainSourcePathNumbers(
  tree: AstNode,
  expression: string,
): void {
  const raw: string[] = [];
  const brackets: { filter: boolean; paren: number }[] = [];
  let paren = 0;
  for (let i = 0; i < expression.length; ) {
    const c = expression[i];
    if (c === '"' || c === "'") {
      const q = c;
      i++;
      while (i < expression.length) {
        const n = expression[i++];
        if (n === '\\') i++;
        else if (n === q) break;
      }
      continue;
    }
    if (c === '[') {
      brackets.push({ filter: false, paren });
      i++;
      continue;
    }
    if (c === ']') {
      brackets.pop();
      i++;
      continue;
    }
    if (c === '(') {
      paren++;
      i++;
      continue;
    }
    if (c === ')') {
      paren--;
      i++;
      continue;
    }
    const current = brackets.at(-1);
    if (c === '?' && current) current.filter = true;
    if (c === ',' && current && paren === current.paren) current.filter = false;
    if (c === '.' && /[A-Za-z0-9_$-]/.test(expression[i + 1] ?? '')) {
      i++;
      while (i < expression.length && /[A-Za-z0-9_$-]/.test(expression[i])) i++;
      continue;
    }
    if (/[A-Za-z_$]/.test(c)) {
      i++;
      while (i < expression.length && /[A-Za-z0-9_$-]/.test(expression[i])) i++;
      continue;
    }
    const number = /^-?(?:0|[1-9][0-9]*)(?:\.[0-9]+)?(?:[eE][+-]?[0-9]+)?/.exec(
      expression.slice(i),
    );
    if (number) {
      if (current?.filter) raw.push(number[0]);
      i += number[0].length;
      continue;
    }
    i++;
  }
  const literals: AstNode[] = [];
  const visit = (node: unknown) => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) {
      node.forEach(visit);
      return;
    }
    const n = node as AstNode;
    if (n.type === 'Literal' && typeof n.value === 'number') literals.push(n);
    else Object.values(node).forEach(visit);
  };
  visit(tree);
  if (
    literals.length !== raw.length ||
    literals.some((node, i) => !Object.is(node.value, Number(raw[i])))
  )
    throw Error('Source JSONPath numeric literal mapping failed');
  literals.forEach((node, i) => {
    node.value = new SourceRuleNumber(raw[i]);
  });
}
