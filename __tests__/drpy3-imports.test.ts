import { drpy3ImportRanges, isDrpy2Declaration } from '@/collector/script/drpy3-imports';

function selected(code:string) { return drpy3ImportRanges(code).map(([start,end]) => code.slice(start,end)); }

it('recognizes top-level legacy rule declarations without misclassifying ESM or quoted examples', () => {
  expect(isDrpy2Declaration("/* @header({lang:'dr2'}) */\nvar /* c */ rule = {title:'example'};")).toBe(true);
  expect(isDrpy2Declaration('const rule = {title:"example"};')).toBe(true);
  expect(isDrpy2Declaration("var rule={}; export default rule;")).toBe(false);
  expect(isDrpy2Declaration("/*\nvar rule = {}\n*/ export default {};")).toBe(false);
  expect(isDrpy2Declaration('const sample = `var rule = {}`; export default {};')).toBe(false);
  expect(isDrpy2Declaration('function f() { var rule = {}; } export default {};')).toBe(false);
  expect(isDrpy2Declaration('var 规则rule = {};')).toBe(false);
});

it('finds drpy3 module specifiers in static, re-export and dynamic imports', () => {
  const code = `import {defineSource as define} from 'drpy3';
import * as engine from "drpy3";
import 'drpy3';
export {Runtime} from 'drpy3';
const lazy = () => import('drpy3');
import {other} from 'another';`;
  expect(selected(code)).toEqual(["'drpy3'", '"drpy3"', "'drpy3'", "'drpy3'", "'drpy3'"]);
});

it('leaves comments, literals, templates, regexes and unrelated module names untouched', () => {
  const code = `// import {x} from 'drpy3';
/* import 'drpy3'; */
const s = "import {x} from 'drpy3'";
const template = \`import {x} from 'drpy3'\`;
const re = /import\\s+.*from ['"]drpy3['"]/;
const object = {import: 'drpy3', from:'drpy3'};
import { x as from } from './drpy3';
import /* comment */ { defineSource } /* x */ from /* y */ 'drpy3';`;
  expect(selected(code)).toEqual(["'drpy3'"]);
});

it('does not rewrite import-like text inside template-expression comments or regex after a block', () => {
  const code = "const text = `${/* } ` import('drpy3') */ 1}`;\nif (true) {} /import('drpy3')/;\nimport {defineSource} from 'drpy3';";
  expect(selected(code)).toEqual(["'drpy3'"]);
});

it('does not rewrite nested template text after regex braces in substitutions', () => {
  const code = "const text = `${ /}/.test('}') ? `import('drpy3')` : '' }`;\nimport {defineSource} from 'drpy3';";
  expect(selected(code)).toEqual(["'drpy3'"]);
});

it('does not treat an import suffix of a Unicode identifier as the import keyword', () => {
  const code = "const 用户import = value => value; 用户import('drpy3');\nimport {defineSource} from 'drpy3';";
  expect(selected(code)).toEqual(["'drpy3'"]);
});

it('recognizes a later import after an object with an import property and no semicolon', () => {
  const code = "const obj = {import:'drpy3'}\nimport {defineSource} from 'drpy3';";
  expect(selected(code)).toEqual(["'drpy3'"]);
});

it('recognizes an import after a division expression on the same line', () => {
  const code = "const n = {} / 2; import {defineSource} from 'drpy3';";
  expect(selected(code)).toEqual(["'drpy3'"]);
});

it('enumerates literal static and dynamic specifiers with exact ranges', () => {
  const { scanDrpy3Imports } = require('@/collector/script/drpy3-imports');
  const code = `import {a} from './lib/a.js';\nexport * from '../other.js';\nimport './side.js';\nconst later=import('./later.js');\nimport {defineSource} from 'drpy3';`;
  const items = scanDrpy3Imports(code);
  expect(items.map((item:{specifier:string;dynamic:boolean}) => [item.specifier,item.dynamic])).toEqual([
    ['./lib/a.js',false], ['../other.js',false], ['./side.js',false], ['./later.js',true], ['drpy3',false],
  ]);
  expect(items.map((item:{start:number;end:number}) => code.slice(item.start,item.end))).toEqual([
    "'./lib/a.js'", "'../other.js'", "'./side.js'", "'./later.js'", "'drpy3'",
  ]);
});

it('reports the complete expression for literal dynamic imports without options', () => {
  const {scanDrpy3Imports} = require('@/collector/script/drpy3-imports');
  const code = "const x = import /* comment */ ( './lazy.js' ); const y = import('./a.js', {with:{type:'json'}});";
  const items = scanDrpy3Imports(code);
  expect(code.slice(items[0].expressionStart,items[0].expressionEnd)).toBe("import /* comment */ ( './lazy.js' )");
  expect(items[1].expressionStart).toBeUndefined();
});

it('identifies dynamic import expressions with computed names while leaving import options intact', () => {
  const {scanDrpy3Imports} = require('@/collector/script/drpy3-imports');
  const code = "const a=import(path); const b=import(`./lib/${name}.js`); const c=import(makePath({x:(1+2)})); const d=import(path,{with:{type:'json'}});";
  const items = scanDrpy3Imports(code);
  expect(items.map((item:{argumentStart:number;argumentEnd:number}) => code.slice(item.argumentStart,item.argumentEnd))).toEqual([
    'path', '`./lib/${name}.js`', 'makePath({x:(1+2)})', 'path',
  ]);
  expect(items[3].expressionStart).toBeUndefined();
});

it('finds dynamic imports inside nested template expressions without matching template text', () => {
  const {scanDrpy3Imports} = require('@/collector/script/drpy3-imports');
  const code = "const x = `import('./fake.js') ${ /}/.test('}') ? `${(await import('./nested.js')).value}` : import('./other.js') }`;";
  const imports = scanDrpy3Imports(code);
  expect(imports.map((item:{specifier:string}) => item.specifier)).toEqual(['./nested.js', './other.js']);
  expect(imports.map((item:{expressionStart:number;expressionEnd:number}) => code.slice(item.expressionStart,item.expressionEnd)))
    .toEqual(["import('./nested.js')", "import('./other.js')"]);
});

it('finds imports nested inside another dynamic import argument and its options', () => {
  const {scanDrpy3Imports} = require('@/collector/script/drpy3-imports');
  const code = "import(`./${(await import('./name.js')).value}.js`); import('./other.js', {with:import('./options.js')});";
  const imports = scanDrpy3Imports(code);
  expect(imports.map((item:{specifier?:string}) => item.specifier)).toEqual([undefined, './name.js', './other.js', './options.js']);
});

it('decodes JavaScript escapes in module names while preserving original source ranges', () => {
  const {scanDrpy3Imports} = require('@/collector/script/drpy3-imports');
  const code = String.raw`import {x} from 'dr\x70y\u0033';
import './sub\u002flib.js';
const lazy = () => import('./\u{1f4fa}.js');
const nested = import('./line\
break.js');`;
  const items = scanDrpy3Imports(code);
  expect(items.map((item:{specifier:string}) => item.specifier)).toEqual(['drpy3','./sub/lib.js','./📺.js','./linebreak.js']);
  expect(items.map((item:{start:number;end:number}) => code.slice(item.start,item.end))).toEqual([
    String.raw`'dr\x70y\u0033'`, String.raw`'./sub\u002flib.js'`, String.raw`'./\u{1f4fa}.js'`, "'./line\\\nbreak.js'",
  ]);
});

it('does not treat malformed escapes as valid module names', () => {
  const {scanDrpy3Imports} = require('@/collector/script/drpy3-imports');
  const code = String.raw`import 'dr\x7zy3'; import './\u{110000}.js';`;
  expect(scanDrpy3Imports(code).every((item:{specifier?:string}) => item.specifier === undefined)).toBe(true);
});
