import { resolveDrpy3Modules } from '@/collector/script/drpy3-module-graph';

const signal = () => new AbortController().signal;
const source = (code:string, sourceUrl = 'https://rules.test/dir/main.js') => ({name:'rule',code,baseUrl:'',sourceUrl});

it('loads a same-origin static dependency graph once, including binary bytes and engine imports', async () => {
  const replies: Record<string, unknown> = {
    'https://rules.test/dir/lib/a.js': {content:"import {b} from '../shared.js'; import bytes from '../asset.wasm?bytes'; export const result = b + bytes[0];",headers:{status:'HTTP 200'}},
    'https://rules.test/dir/shared.js': {content:"import {defineSource} from 'drpy3'; export const b = defineSource(1);",headers:{status:'HTTP 200'}},
    'https://rules.test/dir/asset.wasm': {content:'AID/',__kazumiBytes:true,headers:{status:'HTTP 200'}},
  };
  const request = jest.fn(async (_op:string, input:unknown) => replies[(input as {url:string}).url]);
  const graph = await resolveDrpy3Modules(source("import {result} from './lib/a.js'; import './shared.js'; export default {result};"), request, signal());
  expect(request.mock.calls.map(call => (call[1] as {url:string}).url)).toEqual([
    'https://rules.test/dir/lib/a.js','https://rules.test/dir/shared.js','https://rules.test/dir/asset.wasm',
  ]);
  expect(graph.modules).toHaveLength(3);
  expect(graph.root).toHaveLength(2);
  expect(graph.modules.find(module => module.code.includes('defineSource'))?.imports[0]).toMatchObject({target:'engine'});
  expect(graph.modules.find(module => module.code.includes('Uint8Array'))?.code).toContain('AID/');
});

it('follows same-origin redirects and resolves child imports from the final module URL', async () => {
  const request = jest.fn(async (_op:string, input:unknown) => {
    const url = (input as {url:string}).url;
    if (url.endsWith('/alias.js')) return {content:'',headers:{status:'HTTP 302',location:'./sub/real.js'}};
    if (url.endsWith('/sub/real.js')) return {content:"import './child.js';",headers:{status:'HTTP 200'}};
    if (url.endsWith('/sub/child.js')) return {content:'export const ok = 1;',headers:{status:'HTTP 200'}};
    throw Error('unexpected');
  });
  await resolveDrpy3Modules(source("import './alias.js';"), request, signal());
  expect(request.mock.calls.map(call => (call[1] as {url:string}).url)).toEqual([
    'https://rules.test/dir/alias.js','https://rules.test/dir/sub/real.js','https://rules.test/dir/sub/child.js',
  ]);
});

it('rejects cross-origin hops, cycles, absent origins and invalid bytes without requesting further URLs', async () => {
  const request = jest.fn(async (_op:string, input:unknown) => {
    const url = (input as {url:string}).url;
    if (url.endsWith('/alias.js')) return {content:'',headers:{status:'HTTP 302',location:'https://other.test/x.js'}};
    if (url.endsWith('/cycle.js')) return {content:"import './main.js';",headers:{status:'HTTP 200'}};
    return {content:'bad=',__kazumiBytes:true,headers:{status:'HTTP 200'}};
  });
  await expect(resolveDrpy3Modules(source("import './alias.js';"), request, signal())).rejects.toThrow(/同源/);
  await expect(resolveDrpy3Modules(source("import './cycle.js';"), request, signal())).rejects.toThrow(/循环/);
  await expect(resolveDrpy3Modules(source("import './file.wasm?bytes';"), request, signal())).rejects.toThrow(/二进制/);
  await expect(resolveDrpy3Modules({...source("import './missing.js';"),sourceUrl:undefined}, request, signal())).rejects.toThrow(/来源/);
  expect(request).toHaveBeenCalledTimes(3);
});

it('does not prefetch dynamic imports and respects cancellation', async () => {
  const request = jest.fn(async () => new Promise(() => {}));
  const simple = await resolveDrpy3Modules(source("export default async () => import('./optional.js');"), request, signal());
  expect(simple.modules).toEqual([]);
  const controller = new AbortController();
  const pending = resolveDrpy3Modules(source("import './slow.js';"), request, controller.signal);
  controller.abort();
  await expect(pending).rejects.toThrow();
});

it('records lazy imports without requesting them, including in nested static modules', async () => {
  const request = jest.fn(async () => ({content:"export const lazy = () => import('./later.js');",headers:{status:'HTTP 200'}}));
  const graph = await resolveDrpy3Modules(source("import {lazy} from './parent.js'; export default () => import('./optional.js');"), request, signal());
  expect(request).toHaveBeenCalledTimes(1);
  expect(graph.root).toEqual(expect.arrayContaining([expect.objectContaining({dynamic:{specifier:'./optional.js',parent:'https://rules.test/dir/main.js'}})]));
  expect(graph.modules[0].imports).toEqual([expect.objectContaining({dynamic:{specifier:'./later.js',parent:'https://rules.test/dir/parent.js'}})]);
});

it('resolves a dynamic module only against the original rule origin', async () => {
  const {resolveDrpy3DynamicModule} = require('@/collector/script/drpy3-module-graph');
  const request = jest.fn(async (_op:string, input:unknown) => ({content:'export const value = 3;',headers:{status:'HTTP 200'},url:(input as {url:string}).url}));
  const rule = source('');
  const graph = await resolveDrpy3DynamicModule(rule, 'https://rules.test/dir/sub/parent.js', './child.js', request, signal());
  expect((request.mock.calls[0][1] as {url:string}).url).toBe('https://rules.test/dir/sub/child.js');
  expect(graph.modules).toHaveLength(1);
  await expect(resolveDrpy3DynamicModule(rule, 'https://other.test/parent.js', './child.js', request, signal())).rejects.toThrow(/同源/);
  await expect(resolveDrpy3DynamicModule(rule, 'https://rules.test/parent.js', 'https://other.test/child.js', request, signal())).rejects.toThrow(/同源/);
  expect(request).toHaveBeenCalledTimes(1);
});

it('records computed imports without evaluating or fetching their expressions', async () => {
  const request = jest.fn(async () => {throw Error('unexpected fetch');});
  const code = 'export default () => import(`./lib/${getName()}.js`);';
  const graph = await resolveDrpy3Modules(source(code), request, signal());
  expect(request).not.toHaveBeenCalled();
  expect(graph.root).toEqual([expect.objectContaining({dynamic:{expression:'`./lib/${getName()}.js`',parent:'https://rules.test/dir/main.js'}})]);
});

it('applies the same-origin policy after decoding escaped module URLs', async () => {
  const request = jest.fn(async () => ({content:'export default 1;',headers:{status:'HTTP 200'}}));
  const code = String.raw`import 'https:\u002f\u002fother.test/secret.js';`;
  await expect(resolveDrpy3Modules(source(code),request,signal())).rejects.toThrow(/同源/);
  expect(request).not.toHaveBeenCalled();
});
