/** Locate literal drpy3 module specifiers without replacing matching text in
 * comments, strings, template literals or regular-expression literals. */
type Token = { text: string; start: number; end: number; kind: 'word' | 'string' | 'punct' | 'opaque'; expressions?: [number, number][] };
// Treat non-ASCII characters conservatively as identifier characters. This
// prevents matching an ASCII keyword embedded in a Unicode identifier.
const wordStart = (c: string) => /[A-Za-z_$]/.test(c) || c.charCodeAt(0) >= 0x80;
const wordPart = (c: string) => /[A-Za-z0-9_$]/.test(c) || c.charCodeAt(0) >= 0x80;
const regexPrefix = new Set(['(', '[', '{', '=', ':', ',', ';', '!', '?', '&', '|', '+', '-', '*', '%', '^', '~', '<', '>']);
const regexWords = new Set(['return', 'throw', 'case', 'delete', 'void', 'typeof', 'new', 'in', 'of', 'yield', 'await', 'else', 'do']);

/** Module names are JavaScript string literals, not their raw source text.
 * Decode without evaluating rule code; malformed strict-mode escapes remain
 * for the JavaScript engine to reject when it parses the source. */
function moduleString(token:Token):string | undefined {
  const text = token.text, quote = text[0];
  if ((quote !== "'" && quote !== '"') || text.length < 2 || text.at(-1) !== quote) return undefined;
  let value = '';
  const simple:Record<string,string> = {b:'\b', f:'\f', n:'\n', r:'\r', t:'\t', v:'\v', '0':'\0'};
  for (let i=1; i<text.length-1; i++) {
    const c = text[i];
    if (c !== '\\') { value += c; continue; }
    const escaped = text[++i];
    if (escaped === undefined || i >= text.length-1) return undefined;
    if (escaped === '\n' || escaped === '\u2028' || escaped === '\u2029') continue;
    if (escaped === '\r') { if (text[i+1] === '\n') i++; continue; }
    if (escaped === '0' && /[0-9]/.test(text[i+1] ?? '')) return undefined;
    if (/[1-9]/.test(escaped)) return undefined;
    if (Object.prototype.hasOwnProperty.call(simple,escaped)) { value += simple[escaped]; continue; }
    if (escaped === 'x' || escaped === 'u') {
      if (escaped === 'u' && text[i+1] === '{') {
        const end = text.indexOf('}',i+2);
        if (end < 0 || end >= text.length-1) return undefined;
        const digits = text.slice(i+2,end);
        if (!/^[0-9a-fA-F]+$/.test(digits)) return undefined;
        const point = Number.parseInt(digits,16);
        if (point > 0x10ffff) return undefined;
        value += String.fromCodePoint(point); i = end; continue;
      }
      const length = escaped === 'x' ? 2 : 4, digits = text.slice(i+1,i+1+length);
      if (digits.length !== length || !/^[0-9a-fA-F]+$/.test(digits)) return undefined;
      value += String.fromCharCode(Number.parseInt(digits,16)); i += length; continue;
    }
    value += escaped;
  }
  return value;
}

function* tokens(code: string): Generator<Token> {
  let i = 0, previous = '', regexAllowed = true;
  const controls: boolean[] = [];
  const regexEnd = (start: number): number | undefined => {
    let pos = start + 1, inside = false;
    while (pos < code.length && !/[\r\n]/.test(code[pos])) {
      if (code[pos] === '\\') { pos += 2; continue; }
      if (code[pos] === '[') inside = true;
      else if (code[pos] === ']') inside = false;
      else if (code[pos] === '/' && !inside) {
        pos++; while (pos < code.length && wordPart(code[pos])) pos++;
        return pos;
      }
      pos++;
    }
    return undefined;
  };
  const quoted = (quote: string) => {
    i++;
    while (i < code.length) {
      if (code[i] === '\\') { i += 2; continue; }
      if (code[i++] === quote) break;
    }
  };
  const template = (): [number, number][] => {
    // The template remains opaque to the outer lexer, but its substitutions
    // are JavaScript and must be scanned separately for dynamic imports.
    i++;
    let depth = 0, allowRegex = true;
    let expressionStart = 0;
    const expressions: [number, number][] = [];
    while (i < code.length) {
      const c = code[i];
      if (c === '\\') { i += 2; continue; }
      if (!depth && c === '`') { i++; return expressions; }
      if (!depth && c === '$' && code[i + 1] === '{') { depth++; allowRegex = true; i += 2; expressionStart = i; continue; }
      if (!depth) { i++; continue; }
      if (c === '/' && code[i + 1] === '/') {
        i += 2; while (i < code.length && !/[\r\n]/.test(code[i])) i++; continue;
      }
      if (c === '/' && code[i + 1] === '*') {
        i += 2; while (i < code.length && !(code[i] === '*' && code[i + 1] === '/')) i++;
        i += 2; continue;
      }
      if (c === "'" || c === '"') { quoted(c); allowRegex = false; continue; }
      if (c === '`') { template(); allowRegex = false; continue; }
      const patternEnd = c === '/' && allowRegex ? regexEnd(i) : undefined;
      if (patternEnd !== undefined) { i = patternEnd; allowRegex = false; continue; }
      if (wordStart(c)) {
        const start = i++; while (i < code.length && wordPart(code[i])) i++;
        allowRegex = regexWords.has(code.slice(start, i)); continue;
      }
      if (c === '{') { depth++; allowRegex = true; }
      else if (c === '}') { depth--; if (!depth) expressions.push([expressionStart, i]); allowRegex = false; }
      else if (!/\s/.test(c)) allowRegex = regexPrefix.has(c) || c === '/';
      i++;
    }
    return expressions;
  };
  while (i < code.length) {
    const c = code[i], next = code[i + 1];
    if (/\s/.test(c)) { i++; continue; }
    if (c === '/' && next === '/') { i += 2; while (i < code.length && !/[\r\n]/.test(code[i])) i++; continue; }
    if (c === '/' && next === '*') { i += 2; while (i < code.length && !(code[i] === '*' && code[i + 1] === '/')) i++; i += 2; continue; }
    const start = i;
    let kind: Token['kind'] = 'punct', expressions: Token['expressions'];
    if (c === "'" || c === '"') { quoted(c); kind = 'string'; regexAllowed = false; }
    else if (c === '`') { expressions = template(); kind = 'opaque'; regexAllowed = false; }
    else if (c === '/' && regexAllowed && regexEnd(i) !== undefined) {
      i = regexEnd(i)!; kind = 'opaque';
      regexAllowed = false;
    } else if (wordStart(c)) {
      i++; while (i < code.length && wordPart(code[i])) i++;
      kind = 'word'; regexAllowed = regexWords.has(code.slice(start, i));
    } else {
      i++;
      if (c === '(') controls.push(['if','while','for','with','switch','catch'].includes(previous));
      if (c === ')') regexAllowed = controls.pop() ?? false;
      else regexAllowed = regexPrefix.has(c) || c === '/' || c === '}';
    }
    const text = code.slice(start, i);
    yield {text, start, end:i, kind, expressions};
    previous = text;
  }
}

export type Drpy3Import = {start:number; end:number; specifier?:string; dynamic:boolean;
  expressionStart?:number; expressionEnd?:number; argumentStart?:number; argumentEnd?:number};

type Candidate = {
  kind:'import' | 'export'; phase:'start' | 'bindings' | 'specifier' | 'dynamic';
  braces:number; dynamicOnly:boolean; importStart:number;
  parens:number; squares:number; objects:number; argumentStart:number; argumentEnd?:number;
  tokenCount:number; literal?:Token; hasOptions:boolean;
};
/** Locate static module specifiers and dynamic import expressions. */
export function scanDrpy3Imports(code: string): Drpy3Import[] {
  const result: Drpy3Import[] = [];
  const nested = (start:number, end:number) => {
    for (const item of scanDrpy3Imports(code.slice(start,end))) {
      result.push({...item, start:item.start+start, end:item.end+start,
        ...(item.expressionStart === undefined ? {} : {expressionStart:item.expressionStart+start}),
        ...(item.expressionEnd === undefined ? {} : {expressionEnd:item.expressionEnd+start}),
        ...(item.argumentStart === undefined ? {} : {argumentStart:item.argumentStart+start}),
        ...(item.argumentEnd === undefined ? {} : {argumentEnd:item.argumentEnd+start})});
    }
  };
  const addStatic = (token:Token) => result.push({start:token.start,end:token.end,specifier:moduleString(token),dynamic:false});
  let depth = 0, previous = '';
  let candidate: Candidate | undefined;
  for (const token of tokens(code)) {
    const {text, kind} = token;
    // Dynamic arguments are rescanned as a whole when their closing paren is
    // reached, so nested templates there must not be scanned twice.
    if (candidate?.phase !== 'dynamic')
      for (const [start,end] of token.expressions ?? []) nested(start,end);
    if (candidate) {
      if (candidate.phase === 'start') {
        if (candidate.kind === 'import' && text === '(') {
          candidate.phase = 'dynamic'; candidate.parens = 1; candidate.argumentStart = token.end;
        } else if (candidate.dynamicOnly) candidate = undefined;
        else if (candidate.kind === 'import' && kind === 'string') { addStatic(token); candidate = undefined; }
        else if (candidate.kind === 'export' && text !== '{' && text !== '*') candidate = undefined;
        else { candidate.phase = 'bindings'; if (text === '{') candidate.braces++; }
      } else if (candidate.phase === 'dynamic') {
        if (kind === 'punct' && text === '(') candidate.parens++;
        else if (kind === 'punct' && text === ')') candidate.parens--;
        else if (kind === 'punct' && text === '[') candidate.squares++;
        else if (kind === 'punct' && text === ']') candidate.squares--;
        else if (kind === 'punct' && text === '{') candidate.objects++;
        else if (kind === 'punct' && text === '}') candidate.objects--;
        if (kind === 'punct' && text === ',' && candidate.parens === 1 && candidate.squares === 0 && candidate.objects === 0 && !candidate.hasOptions) {
          candidate.hasOptions = true; candidate.argumentEnd = token.start;
        } else if (candidate.parens === 0) {
          const end = candidate.argumentEnd ?? token.start;
          if (candidate.tokenCount) {
            const literal = candidate.tokenCount === 1 ? candidate.literal : undefined;
            result.push({start:literal?.start ?? candidate.argumentStart,end:literal?.end ?? end,
              ...(literal ? {specifier:moduleString(literal)} : {}), dynamic:true,
              argumentStart:candidate.argumentStart,argumentEnd:end,
              ...(candidate.hasOptions ? {} : {expressionStart:candidate.importStart,expressionEnd:token.end})});
          }
          nested(candidate.argumentStart, token.start);
          candidate = undefined;
        } else if (!candidate.hasOptions) {
          candidate.tokenCount++;
          if (candidate.tokenCount === 1 && kind === 'string') candidate.literal = token;
        }
      } else if (candidate.phase === 'specifier') {
        if (kind === 'string') addStatic(token);
        candidate = undefined;
      } else if (text === '{') candidate.braces++;
      else if (text === '}') candidate.braces--;
      else if (text === 'from' && candidate.braces === 0) candidate.phase = 'specifier';
      else if (text === ';') candidate = undefined;
    } else if (kind === 'word' && (text === 'import' || (text === 'export' && depth === 0)) && previous !== '.') {
      candidate = {kind:text as 'import' | 'export',phase:'start',braces:0,dynamicOnly:depth > 0,importStart:token.start,
        parens:0,squares:0,objects:0,argumentStart:0,tokenCount:0,hasOptions:false};
    }
    if (kind === 'punct' && text === '{') depth++;
    else if (kind === 'punct' && text === '}') depth = Math.max(0, depth - 1);
    previous = text;
  }
  return result.sort((a,b) => (a.expressionStart ?? a.start) - (b.expressionStart ?? b.start));
}

/** Ranges include quotes and can be replaced with a JSON-quoted absolute URL. */
export function drpy3ImportRanges(code: string): [number, number][] {
  return scanDrpy3Imports(code).filter(item => item.specifier === 'drpy3').map(item => [item.start,item.end]);
}

/** Legacy rules declare a top-level rule object. ESM export takes precedence;
 * the lexer ignores examples inside comments, strings, templates and regexes. */
export function isDrpy2Declaration(code:string):boolean {
  let braces = 0, parens = 0, squares = 0, previous = '', beforePrevious = '', found = false;
  for (const token of tokens(code)) {
    const top = braces === 0 && parens === 0 && squares === 0;
    if (top && token.kind === 'word' && token.text === 'export' && previous !== '.') return false;
    if (top && token.text === '=' && previous === 'rule' && ['var','let','const'].includes(beforePrevious)) found = true;
    if (token.kind === 'punct') {
      if (token.text === '{') braces++;
      else if (token.text === '}') braces = Math.max(0, braces - 1);
      else if (token.text === '(') parens++;
      else if (token.text === ')') parens = Math.max(0, parens - 1);
      else if (token.text === '[') squares++;
      else if (token.text === ']') squares = Math.max(0, squares - 1);
    }
    beforePrevious = previous; previous = token.text;
  }
  return found;
}
