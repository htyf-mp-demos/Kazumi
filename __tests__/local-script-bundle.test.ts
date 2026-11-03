import { snapshotScriptDirectory } from '@/services/local-script-directory';
import { updateScriptSourceCode, validateScriptSource } from '@/collector/script/script-source';
import { createLocalScriptRequest, localScriptUrl } from '@/collector/script/local-script-bundle';
import { resolveDrpy3DynamicModule, resolveDrpy3Modules } from '@/collector/script/drpy3-module-graph';
import { base64, decodeBase64Bytes, encodeBase64Bytes } from '@/utils/base64';
import { createEmptyPluginRule } from '@/collector/models/plugin-rule';
import { encodeSourcePluginState, decodeSourcePluginState } from '@/services/source-plugin-persistence';
import { sourceRuleShareJson, serializeRuleShare, parseSourceRuleInput } from '@/services/source-rule-import';
import { ScriptWorkerSession } from '@/collector/script/script-worker-session';
const { TextDecoder: NodeTextDecoder } = require('node:util');

const code = "import './lib/a.js'; export default {}";
const bundle = {entry:'main.js', files:[{path:'main.js',base64:base64(code)}, {path:'lib/a.js',base64:base64('export const a = 1;')}, {path:'asset.wasm',base64:'AID/'}]};
const signal = () => new AbortController().signal;

it('loads static, dynamic and binary local dependencies without network access', async () => {
  const source = validateScriptSource({format:'drpy3',code,localBundle:bundle});
  const network = jest.fn(async () => {throw Error('unexpected network');});
  const request = createLocalScriptRequest(source.localBundle!, network);
  const spec = {name:'test',code,baseUrl:'',sourceUrl:localScriptUrl(bundle.entry)};
  const graph = await resolveDrpy3Modules(spec, request, signal());
  expect(graph.modules[0].code).toBe('export const a = 1;');
  const dynamic = await resolveDrpy3DynamicModule(spec, spec.sourceUrl, './asset.wasm?bytes', request, signal());
  expect(dynamic.modules[0].code).toContain('AID/');
  await expect(resolveDrpy3DynamicModule(spec, spec.sourceUrl, './missing.js', request, signal())).rejects.toThrow(/404/);
  expect(network).not.toHaveBeenCalled();
});

it('preserves the complete bundle in local storage and shared rule links', () => {
  const rule = {...createEmptyPluginRule(),name:'local',scriptSource:validateScriptSource({format:'drpy3',code,localBundle:bundle})};
  const state = {state:{installedRules:[rule],activeRule:null},version:0};
  expect(decodeSourcePluginState(encodeSourcePluginState(state)).state.installedRules[0].scriptSource).toEqual(rule.scriptSource);
  expect(parseSourceRuleInput(serializeRuleShare(sourceRuleShareJson(rule))).rules[0].scriptSource).toEqual(rule.scriptSource);
});
it('keeps dependencies when the entry is edited and persists the edited source', () => {
  const source = updateScriptSourceCode(validateScriptSource({format:'drpy3',code,localBundle:bundle}), 'export default {title:"新"};');
  expect(source.localBundle?.files[0].base64).toBe(base64('export default {title:"新"};'));
  expect(source.localBundle?.files.slice(1)).toEqual(bundle.files.slice(1));
  expect(validateScriptSource(source)).toEqual(source);
});

it('rejects malformed paths, conflicting origins, duplicate files and mismatched entry code', () => {
  for (const bad of [
    {...bundle,files:[...bundle.files,{path:'../secret',base64:''}]},
    {...bundle,files:[...bundle.files,bundle.files[0]]},
    {...bundle,entry:'lib/a.js'},
  ]) expect(() => validateScriptSource({format:'drpy3',code,localBundle:bad})).toThrow();
  expect(() => validateScriptSource({format:'drpy3',code,sourceUrl:'https://example.com/a.js',localBundle:bundle})).toThrow();
});

it('snapshots only validated files and rejects unsupported entries and excess size', async () => {
  const entries:{[path:string]:{name:string;path:string;type:'file'|'directory'|'other';size:number}[]} = {root:[{name:'main.js',path:'entry',type:'file',size:code.length},{name:'lib',path:'dir',type:'directory',size:0}],dir:[{name:'a.js',path:'a',type:'file',size:19}]};
  const adapter = {list:jest.fn(async (path:string) => entries[path as keyof typeof entries]), read:jest.fn(async (path:string) => path === 'entry' ? base64(code) : base64('export const a = 1;'))};
  expect(await snapshotScriptDirectory('root', adapter)).toEqual({entries:['main.js'], files:[bundle.files[0],bundle.files[1]]});
  const unsafe = {list:async () => [{name:'link',path:'link',type:'other' as const,size:0}],read:adapter.read};
  await expect(snapshotScriptDirectory('root', unsafe)).rejects.toThrow(/文件/);
  const huge = {list:async () => [{name:'main.js',path:'entry',type:'file' as const,size:4 * 1024 * 1024 + 1}],read:adapter.read};
  await expect(snapshotScriptDirectory('root', huge)).rejects.toThrow(/过大/);
});

it('imports and validates an entry with a three-megabyte companion asset', async () => {
  const encoded = encodeBase64Bytes(new Uint8Array(2_993_334));
  const adapter = {
    list:async () => [
      {name:'main.js',path:'main',type:'file' as const,size:code.length},
      {name:'asset.js',path:'asset',type:'file' as const,size:2_993_334},
    ],
    read:async (path:string) => path === 'main' ? base64(code) : encoded,
  };
  const snapshot = await snapshotScriptDirectory('root', adapter);
  const localBundle = {entry:'main.js',files:snapshot.files};
  expect(validateScriptSource({format:'drpy3',code,localBundle}).localBundle).toEqual(localBundle);
});

it('rejects oversized individual assets, dishonest sizes and bundles over the total limit', async () => {
  const tooLarge = encodeBase64Bytes(new Uint8Array(3_000_001));
  const falseSize = {list:async () => [{name:'main.js',path:'entry',type:'file' as const,size:1}],read:async () => tooLarge};
  await expect(snapshotScriptDirectory('root', falseSize)).rejects.toThrow(/过大/);
  expect(() => validateScriptSource({format:'drpy3',code,localBundle:{entry:'main.js',files:[bundle.files[0],{path:'large.bin',base64:tooLarge}]}})).toThrow(/过大/);
  const big = encodeBase64Bytes(new Uint8Array(2_200_000));
  const assets = [bundle.files[0],{path:'a.bin',base64:big},{path:'b.bin',base64:big}];
  expect(() => validateScriptSource({format:'drpy3',code,localBundle:{entry:'main.js',files:assets}})).toThrow(/过大/);
});

it('passes large local text through the Worker bridge without escape expansion', async () => {
  const text = '<'.repeat(700_000), encoded = base64(text);
  const local = {entry:'main.js',files:[{path:'main.js',base64:encoded}]};
  const request = createLocalScriptRequest(local, jest.fn(), true);
  const value = await request('request',{url:localScriptUrl('main.js')},signal());
  expect(value).toMatchObject({__kazumiEncoding:'utf-8',headers:{status:'HTTP 200'}});
  expect((value as {content:string}).content.length).toBe(encoded.length);
  const sent:string[] = [];
  const session = new ScriptWorkerSession({send:message => sent.push(message),terminate:() => {}},1000,request);
  session.receive('{"type":"ready"}');
  const pending = session.call('search',[]); pending.catch(() => {});
  session.receive(JSON.stringify({type:'hostCall',requestId:1,callId:1,op:'request',args:{url:localScriptUrl('main.js')}}));
  for (let i=0;i<8;i++) await Promise.resolve();
  expect(sent[1]).toContain('__kazumiEncoding');
  expect(sent[1]).not.toContain('宿主响应无法传递');
  session.dispose();
});

it('decodes local UTF-8 consistently before static linking and inside the Worker', async () => {
  const bytes = Uint8Array.from([0xef,0xbb,0xbf,0xe4,0xb8,0xad,0xf0,0x9f,0x8e,0xac,0xff,0x61]);
  const local = {entry:'main.js',files:[{path:'main.js',base64:encodeBase64Bytes(bytes)}]};
  const args = {url:localScriptUrl('main.js')};
  const text = await createLocalScriptRequest(local, jest.fn())('request',args,signal()) as {content:string};
  const bridged = await createLocalScriptRequest(local, jest.fn(), true)('request',args,signal()) as {content:string;__kazumiEncoding:string};
  expect(bridged.__kazumiEncoding).toBe('utf-8');
  expect(new NodeTextDecoder(bridged.__kazumiEncoding).decode(decodeBase64Bytes(bridged.content))).toBe(text.content);
});
