import { buildDrpy3Bootstrap, type Drpy3Distribution } from '@/collector/script/drpy3-bootstrap';
import { createDrpyRuleFromFile } from '@/services/script-rule-import';
const { spawnSync } = require('node:child_process');
const { execPath } = require('node:process');

const distribution: Drpy3Distribution = {
  globals: 'export const guard = "globals";',
  core: 'export const coreValue = "core";',
  peer: 'import {guard} from "./drpy3-globals-capture.js"; export {coreValue} from "./drpy-core-lite.min.js"; export {guard};',
  engine: `import {guard, coreValue} from './drpy3-peer.js';
    export function exposeRuntimeGlobals() {}
    export class Runtime {
      constructor(host) { this.host = host; }
      async load(code, options) {
        const mod = await this.host.evalModule(code), host = this.host;
        return {
          init: async () => {},
          search: async (word, quick, page) => mod.default.search(word, quick, page, await host.req('https://fixture.test/', {}), options.key, guard, coreValue),
          detail: async () => ({
            text: host.pdfh('<x/>', 'a&&Text', 'https://fixture.test'),
            items: host.pdfa('<x/>', 'a'),
            url: host.pd('<x/>', 'a&&href', 'https://fixture.test'),
            links: host.pdfl('<x/>', 'a', 'Text', 'href', 'https://fixture.test')
          }),
          play: async (flag, id) => ({flag, id, proxy:host.getProxy()})
        };
      }
    }`,
};

it('selects the legacy loader for a legacy declaration without changing module-source loading', () => {
  const engine = `import './drpy3-peer.js';
    export function exposeRuntimeGlobals() {}
    export class Runtime {
      constructor(host) { this.host = host; }
      async load2x(code,options) {return {init:async()=>{},search:async()=>({list:[{vod_name:'legacy:'+options.key}]})};}
      async load(code,options) {return {init:async()=>{},search:async()=>({list:[{vod_name:'module:'+options.key}]})};}
    }`;
  const legacy = buildDrpy3Bootstrap({...distribution,engine}, "var rule = {title:'legacy'};", 'legacy');
  const moduleSource = buildDrpy3Bootstrap({...distribution,engine}, "var rule = {}; export default rule;", 'modern');
  const asNode = (code:string) => code.replace(
    "const url = URL.createObjectURL(new Blob([code], {type:'text/javascript'}));",
    "const url = 'data:text/javascript;base64,' + Buffer.from(code).toString('base64');",
  );
  const load = (code:string) => {
    const script = `globalThis.KazumiHost={request:async()=>({})};
      const mod=await import('data:text/javascript;base64,'+Buffer.from(${JSON.stringify(asNode(code))}).toString('base64'));
      console.log(JSON.stringify(await mod.default.search('x')));`;
    const run = spawnSync(execPath,['--input-type=module','--eval',script],{encoding:'utf8',timeout:15000});
    expect(run.status).toBe(0);
    return JSON.parse(run.stdout);
  };
  expect(load(legacy)).toEqual({list:[{vod_name:'legacy:legacy'}]});
  expect(load(moduleSource)).toEqual({list:[{vod_name:'module:modern'}]});
});

it('rejects absent assets and incompatible distribution module links', () => {
  expect(() => buildDrpy3Bootstrap({ ...distribution, core: '' }, 'source', 'key')).toThrow(/为空/);
  expect(() => buildDrpy3Bootstrap({ ...distribution, peer: 'unknown' }, 'source', 'key')).toThrow(/结构/);
  expect(() => buildDrpy3Bootstrap(distribution, 'x'.repeat(2 * 1024 * 1024 + 1), 'key')).toThrow(/过大/);
});

it('can build a runtime for every source size accepted by rule import', () => {
  const source = 'x'.repeat(2 * 1024 * 1024);
  const rule = createDrpyRuleFromFile('large.js', source);
  expect(() => buildDrpy3Bootstrap(distribution, rule.scriptSource!.code, 'large')).not.toThrow();
  expect(() => buildDrpy3Bootstrap({ ...distribution, core:'x'.repeat(2 * 1024 * 1024) }, 'source', 'key')).toThrow(/过大/);
});

it('passes each synchronous parser function its inputs and base URL', () => {
  const parser = `export class jsoup {
    constructor(base) { this.base = base; }
    pdfh(...args) { return ['pdfh', this.base, ...args]; }
    pdfa(...args) { return ['pdfa', this.base, ...args]; }
    pd(...args) { return ['pd', this.base, ...args]; }
    pdfl(...args) { return ['pdfl', this.base, ...args]; }
  }`;
  const bootstrap = buildDrpy3Bootstrap({ ...distribution, parser }, 'export default {}', 'fixture');
  const nodeBootstrap = bootstrap.replace(
    "const url = URL.createObjectURL(new Blob([code], {type:'text/javascript'}));",
    "const url = 'data:text/javascript;base64,' + Buffer.from(code).toString('base64');",
  );
  const script = `
    globalThis.KazumiHost = {request: async () => ({content:''})};
    const moduleUrl = 'data:text/javascript;base64,' + Buffer.from(${JSON.stringify(nodeBootstrap)}).toString('base64');
    const mod = await import(moduleUrl);
    console.log(JSON.stringify(await mod.default.detail('x')));
  `;
  const run = spawnSync(execPath, ['--input-type=module', '--eval', script], { encoding:'utf8', timeout:15000 });
  expect(run.status).toBe(0);
  expect(run.stderr).toBe('');
  expect(JSON.parse(run.stdout)).toEqual({
    text:['pdfh', 'https://fixture.test', '<x/>', 'a&&Text', 'https://fixture.test'],
    items:['pdfa', '', '<x/>', 'a'],
    url:['pd', 'https://fixture.test', '<x/>', 'a&&href', 'https://fixture.test'],
    links:['pdfl', 'https://fixture.test', '<x/>', 'a', 'Text', 'href', 'https://fixture.test'],
  });
});

it('exposes the loaded source proxy callback to the Worker session', () => {
  const engine = `import './drpy3-peer.js';
    export function exposeRuntimeGlobals() {}
    export class Runtime { async load() { return {init:async()=>{}, proxy:async params => [302, 'text/plain', '', {Location:params.url}]}; } }`;
  const bootstrap = buildDrpy3Bootstrap({ ...distribution, engine }, 'export default {}', 'fixture');
  const nodeBootstrap = bootstrap.replace(
    "const url = URL.createObjectURL(new Blob([code], {type:'text/javascript'}));",
    "const url = 'data:text/javascript;base64,' + Buffer.from(code).toString('base64');",
  );
  const script = `
    globalThis.KazumiHost = {request:async()=>({content:''})};
    const url = 'data:text/javascript;base64,' + Buffer.from(${JSON.stringify(nodeBootstrap)}).toString('base64');
    const mod = await import(url);
    console.log(JSON.stringify(await mod.default.proxy({url:'https://cdn.test/video'})));
  `;
  const run = spawnSync(execPath, ['--input-type=module', '--eval', script], { encoding:'utf8', timeout:15000 });
  expect(run.status).toBe(0);
  expect(JSON.parse(run.stdout)).toEqual([302,'text/plain','',{Location:'https://cdn.test/video'}]);
});

it('loads a relative rule asset through same-origin checked redirects', () => {
  const engine = `import './drpy3-peer.js';
    export function exposeRuntimeGlobals() {}
    export class Runtime { constructor(host) { this.host=host; }
      async load() { const host=this.host; return {init:async()=>{}, search:async()=>({list:await host.loadAsset('./lib.js')})}; } }`;
  const bootstrap = buildDrpy3Bootstrap({ ...distribution, engine }, 'export default {}', 'fixture', 'https://rules.test/dir/source.js');
  const nodeBootstrap = bootstrap.replace(
    "const url = URL.createObjectURL(new Blob([code], {type:'text/javascript'}));",
    "const url = 'data:text/javascript;base64,' + Buffer.from(code).toString('base64');",
  );
  const script = `
    const calls=[];
    globalThis.KazumiHost = {request:async args=>{calls.push(args);
      return calls.length===1 ? {content:'',headers:{status:'HTTP 302',location:'../assets/lib.js'}}
        : {content:'asset text',headers:{status:'HTTP 200'}};
    }};
    const url = 'data:text/javascript;base64,' + Buffer.from(${JSON.stringify(nodeBootstrap)}).toString('base64');
    const mod=await import(url); const result=await mod.default.search('x');
    console.log(JSON.stringify({result,calls}));
  `;
  const run = spawnSync(execPath, ['--input-type=module', '--eval', script], {encoding:'utf8',timeout:15000});
  expect(run.status).toBe(0);
  const result = JSON.parse(run.stdout);
  expect(result.result).toEqual({list:'asset text'});
  expect(result.calls.map((entry:{url:string}) => entry.url)).toEqual(['https://rules.test/dir/lib.js','https://rules.test/assets/lib.js']);
  expect(result.calls[0].options).toEqual({redirect:0,timeout:30000});
});

it('rejects cross-origin assets and redirects before requesting the foreign URL', () => {
  const engine = `import './drpy3-peer.js'; export function exposeRuntimeGlobals() {}
    export class Runtime { constructor(host){this.host=host;} async load(){ const host=this.host;
      return {init:async()=>{},search:async path=>({list:await host.loadAsset(path)})}; } }`;
  const bootstrap = buildDrpy3Bootstrap({ ...distribution, engine }, 'export default {}', 'fixture', 'https://rules.test/source.js');
  const nodeBootstrap = bootstrap.replace(
    "const url = URL.createObjectURL(new Blob([code], {type:'text/javascript'}));",
    "const url = 'data:text/javascript;base64,' + Buffer.from(code).toString('base64');",
  );
  const script = `
    const calls=[]; globalThis.KazumiHost={request:async args=>{calls.push(args.url);
      return {content:'',headers:{status:'HTTP 302',location:'https://foreign.test/payload.js'}};
    }};
    const url='data:text/javascript;base64,'+Buffer.from(${JSON.stringify(nodeBootstrap)}).toString('base64');
    const mod=await import(url);
    async function run(path){try{return await mod.default.search(path);}catch(e){return String(e);}}
    console.log(JSON.stringify({direct:await run('https://foreign.test/x.js'),redirect:await run('./local.js'),calls}));
  `;
  const run = spawnSync(execPath,['--input-type=module','--eval',script],{encoding:'utf8',timeout:15000});
  expect(run.status).toBe(0);
  expect(JSON.parse(run.stdout)).toEqual({
    direct:'Error: 规则资源必须来自相同来源',redirect:'Error: 规则资源必须来自相同来源',calls:['https://rules.test/local.js'],
  });
});

it('loads the module graph, routes requests and fails explicitly for missing HTML parsing', () => {
  const source = `export default {search:(word,quick,page,response,key,guard,core) => ({word,quick,page,response,key,guard,core})}`;
  const bootstrap = buildDrpy3Bootstrap(distribution, source, 'fixture');
  // Node cannot import blob: modules. Substitute equivalent data: module URLs;
  // the iOS probe exercises actual Blob imports in WebKit Worker.
  const nodeBootstrap = bootstrap.replace(
    "const url = URL.createObjectURL(new Blob([code], {type:'text/javascript'}));",
    "const url = 'data:text/javascript;base64,' + Buffer.from(code).toString('base64');",
  );
  const script = `
    globalThis.KazumiHost = {request: async args => ({content:'fixture', args})};
    const moduleUrl = 'data:text/javascript;base64,' + Buffer.from(${JSON.stringify(nodeBootstrap)}).toString('base64');
    const mod = await import(moduleUrl);
    const result = await mod.default.search('测试', false, 2);
    let parserError = '';
    try { await mod.default.detail('x'); } catch (error) { parserError = String(error); }
    console.log(JSON.stringify({result, parserError, play: await mod.default.play('line', 'episode')}));
  `;
  const run = spawnSync(execPath, ['--input-type=module', '--eval', script], { encoding: 'utf8', timeout: 15000 });
  expect(run.status).toBe(0);
  expect(run.stderr).toBe('');
  expect(JSON.parse(run.stdout)).toEqual({
    result: { word:'测试', quick:false, page:2, response:{content:'fixture', args:{url:'https://fixture.test/', options:{}}}, key:'fixture', guard:'globals', core:'core' },
    parserError: 'Error: drpy3 HTML parser unavailable', play:{ flag:'line', id:'episode', proxy:'http://127.0.0.1:9978/proxy?do=js' },
  });
});

it('reports blocked and failed searches without hiding valid or intentionally empty results', () => {
  const engine = `import './drpy3-peer.js';
    export function exposeRuntimeGlobals() {}
    export class Runtime {
      constructor(host) { this.host = host; }
      async load() {
        const host = this.host;
        return { init: async () => {}, search: async mode => {
          let response = await host.req('https://fixture.test/', {});
          if (mode === 'mixed') response = await host.req('https://fixture.test/second', {});
          return JSON.parse(response.content);
        }};
      }
    }`;
  const bootstrap = buildDrpy3Bootstrap({ ...distribution, engine }, 'export default {}', 'fixture');
  const nodeBootstrap = bootstrap.replace(
    "const url = URL.createObjectURL(new Blob([code], {type:'text/javascript'}));",
    "const url = 'data:text/javascript;base64,' + Buffer.from(code).toString('base64');",
  );
  const script = `
    let queue = [];
    globalThis.KazumiHost = {request: async () => queue.shift()};
    const moduleUrl = 'data:text/javascript;base64,' + Buffer.from(${JSON.stringify(nodeBootstrap)}).toString('base64');
    const mod = await import(moduleUrl);
    async function run(mode, entries) {
      queue = entries;
      try { return await mod.default.search(mode); } catch (e) { return String(e); }
    }
    const empty = JSON.stringify({list:[]}), found = JSON.stringify({list:[{vod_name:'ok'}]});
    const status = (code, content = empty) => ({headers:{status:'HTTP ' + code},content});
    const result = [
      await run('single',[status(403)]),
      await run('single',[status(200)]),
      await run('single',[status(403,found)]),
      await run('single',[status(404)]),
      await run('mixed',[status(403),status(200)]),
      await run('single',[{headers:{error:'timeout'},content:empty}]),
      await run('single',[status(429)]),
      await run('single',[status(503)])
    ];
    console.log(JSON.stringify(result));
  `;
  const run = spawnSync(execPath, ['--input-type=module', '--eval', script], { encoding:'utf8', timeout:15000 });
  expect(run.status).toBe(0);
  expect(run.stderr).toBe('');
  expect(JSON.parse(run.stdout)).toEqual([
    'Error: 规则请求失败：HTTP 403',
    {list:[]},
    {list:[{vod_name:'ok'}]},
    {list:[]},
    {list:[]},
    'Error: 规则请求失败：网络请求失败',
    'Error: 规则请求失败：HTTP 429',
    'Error: 规则请求失败：HTTP 503',
  ]);
});

it('reports swallowed transport failures for empty search and detail results', () => {
  const engine = `import './drpy3-peer.js';
    export function exposeRuntimeGlobals() {}
    export class Runtime {
      constructor(host) { this.host = host; }
      async load() {
        const host = this.host;
        async function fetch(mode) {
          try { await host.req('https://fixture.test/', {}); } catch (_) {}
          if (mode === 'mixed') await host.req('https://fixture.test/second', {});
          return {list: mode === 'found' ? [{vod_name:'ok'}] : []};
        }
        return { init: async () => {}, search: fetch, detail: fetch };
      }
    }`;
  const bootstrap = buildDrpy3Bootstrap({ ...distribution, engine }, 'export default {}', 'fixture');
  const nodeBootstrap = bootstrap.replace(
    "const url = URL.createObjectURL(new Blob([code], {type:'text/javascript'}));",
    "const url = 'data:text/javascript;base64,' + Buffer.from(code).toString('base64');",
  );
  const script = `
    let queue = [];
    globalThis.KazumiHost = {request: async () => {
      const value = queue.shift();
      if (value === 'reject') throw Error('private transport details');
      return value;
    }};
    const moduleUrl = 'data:text/javascript;base64,' + Buffer.from(${JSON.stringify(nodeBootstrap)}).toString('base64');
    const mod = await import(moduleUrl);
    async function run(method, mode, entries) {
      queue = entries;
      try { return await mod.default[method](mode); } catch (e) { return String(e); }
    }
    const ok = {headers:{status:'HTTP 200'}}, forbidden = {headers:{status:'HTTP 403'}};
    console.log(JSON.stringify([
      await run('search','empty',['reject']),
      await run('detail','empty',['reject']),
      await run('detail','empty',[forbidden]),
      await run('search','found',['reject']),
      await run('search','mixed',['reject',ok]),
      await run('detail','empty',[ok])
    ]));
  `;
  const run = spawnSync(execPath, ['--input-type=module', '--eval', script], { encoding:'utf8', timeout:15000 });
  expect(run.status).toBe(0);
  expect(run.stderr).toBe('');
  expect(JSON.parse(run.stdout)).toEqual([
    'Error: 规则请求失败：网络请求失败',
    'Error: 规则请求失败：网络请求失败',
    'Error: 规则请求失败：HTTP 403',
    {list:[{vod_name:'ok'}]},
    {list:[]},
    {list:[]},
  ]);
});

it('reports the failed request when a rule throws while parsing its response', () => {
  const engine = `import './drpy3-peer.js';
    export function exposeRuntimeGlobals() {}
    export class Runtime {
      constructor(host) { this.host = host; }
      async load() {
        const host = this.host;
        const fetch = async mode => {
          if (mode === 'mixed') await host.req('https://fixture.test/ok', {});
          const response = await host.req('https://fixture.test/fail', {});
          return JSON.parse(response.content);
        };
        return {init:async()=>{},search:fetch,detail:fetch};
      }
    }`;
  const bootstrap = buildDrpy3Bootstrap({...distribution,engine},'export default {}','fixture');
  const nodeBootstrap = bootstrap.replace(
    "const url = URL.createObjectURL(new Blob([code], {type:'text/javascript'}));",
    "const url = 'data:text/javascript;base64,' + Buffer.from(code).toString('base64');",
  );
  const script = `
    let fail = 'status';
    globalThis.KazumiHost={request:async ({url}) => {
      if (url.endsWith('/ok')) return {headers:{status:'HTTP 200'},content:'{}'};
      if (fail==='network') throw Error('private network detail');
      return {headers:{status:'HTTP 403'},content:'<html>blocked</html>'};
    }};
    const mod=await import('data:text/javascript;base64,'+Buffer.from(${JSON.stringify(nodeBootstrap)}).toString('base64'));
    async function run(method, mode) {try {await mod.default[method](mode);return 'unexpected';}catch(e){return String(e);}}
    const out=[await run('search','single'),await run('detail','single'),await run('search','mixed')];
    fail='network'; out.push(await run('search','single'));
    console.log(JSON.stringify(out));
  `;
  const run = spawnSync(execPath,['--input-type=module','--eval',script],{encoding:'utf8',timeout:15000});
  expect(run.status).toBe(0);
  const out = JSON.parse(run.stdout);
  expect(out[0]).toContain('规则请求失败：HTTP 403');
  expect(out[1]).toContain('规则请求失败：HTTP 403');
  expect(out[2]).toContain('SyntaxError');
  expect(out[2]).not.toContain('规则请求失败');
  expect(out[3]).toContain('规则请求失败：网络请求失败');
  expect(out[3]).not.toContain('private network detail');
});

it('does not turn a swallowed missing HTML parser into an empty successful result', () => {
  const engine = `import './drpy3-peer.js';
    export function exposeRuntimeGlobals() {}
    export class Runtime {
      constructor(host) { this.host = host; }
      async load() {
        const host = this.host;
        async function fetch(mode) {
          await host.req('https://fixture.test/', {});
          try { host.pdfa('<div>one</div>', 'div'); } catch (_) {}
          return {list: mode === 'found' ? [{vod_name:'ok'}] : []};
        }
        return { init: async () => {}, search: fetch, detail: fetch };
      }
    }`;
  const bootstrap = buildDrpy3Bootstrap({ ...distribution, engine }, 'export default {}', 'fixture');
  const nodeBootstrap = bootstrap.replace(
    "const url = URL.createObjectURL(new Blob([code], {type:'text/javascript'}));",
    "const url = 'data:text/javascript;base64,' + Buffer.from(code).toString('base64');",
  );
  const script = `
    globalThis.KazumiHost = {request: async () => ({headers:{status:'HTTP 200'},content:'<div>one</div>'})};
    const url = 'data:text/javascript;base64,' + Buffer.from(${JSON.stringify(nodeBootstrap)}).toString('base64');
    const mod = await import(url);
    async function run(method, mode) {
      try { return await mod.default[method](mode); } catch (e) { return String(e); }
    }
    console.log(JSON.stringify([await run('search','empty'), await run('detail','empty'), await run('search','found')]));
  `;
  const run = spawnSync(execPath, ['--input-type=module', '--eval', script], { encoding:'utf8', timeout:15000 });
  expect(run.status).toBe(0);
  expect(JSON.parse(run.stdout)).toEqual([
    'Error: 规则需要 HTML 解析器，当前环境尚不支持',
    'Error: 规则需要 HTML 解析器，当前环境尚不支持',
    {list:[{vod_name:'ok'}]},
  ]);
});

it('reports a missing parser or failed request even when a source returns JSON text', () => {
  const engine = `import './drpy3-peer.js';
    export function exposeRuntimeGlobals() {}
    export class Runtime {
      constructor(host) { this.host = host; }
      async load() { const host = this.host;
        async function run(mode) {
          await host.req('https://fixture.test/', {});
          if (mode === 'parser') try { host.pdfa('<p>test</p>', 'p'); } catch (_) {}
          return JSON.stringify({list:mode === 'found' ? [{vod_name:'ok'}] : []});
        }
        return {init:async()=>{},search:run,detail:run};
      }
    }`;
  const bootstrap = buildDrpy3Bootstrap({...distribution,engine}, 'export default {}', 'fixture');
  const nodeBootstrap = bootstrap.replace(
    "const url = URL.createObjectURL(new Blob([code], {type:'text/javascript'}));",
    "const url = 'data:text/javascript;base64,' + Buffer.from(code).toString('base64');",
  );
  const script = `
    globalThis.KazumiHost={request:async()=>({headers:{status:'HTTP 403'},content:''})};
    const mod=await import('data:text/javascript;base64,'+Buffer.from(${JSON.stringify(nodeBootstrap)}).toString('base64'));
    const call=async mode=>{try{return await mod.default.search(mode)}catch(e){return String(e)}};
    console.log(JSON.stringify([await call('parser'),await call('error'),await call('found')]));
  `;
  const run = spawnSync(execPath, ['--input-type=module','--eval',script], {encoding:'utf8',timeout:15000});
  expect(run.status).toBe(0);
  expect(JSON.parse(run.stdout)).toEqual(['Error: 规则需要 HTML 解析器，当前环境尚不支持','Error: 规则请求失败：HTTP 403',JSON.stringify({list:[{vod_name:'ok'}]})]);
});

it('returns a failed network request to a rule so it can try a fallback source', () => {
  const engine = `import './drpy3-peer.js';
    export function exposeRuntimeGlobals() {}
    export class Runtime {
      constructor(host) { this.host = host; }
      async load() {
        const host = this.host;
        async function search() {
          const first = await host.req('https://first.test/', {});
          if (!first.headers.error) return {list:[{vod_name:'first'}]};
          if (first.content !== '' || first.headers.error !== 'timeout') throw Error('wrong error response');
          const second = await host.req('https://second.test/', {});
          return {list:second.headers.error ? [] : [{vod_name:second.content}]};
        }
        return {init:async()=>{}, search};
      }
    }`;
  const bootstrap = buildDrpy3Bootstrap({ ...distribution, engine }, 'export default {}', 'fixture');
  const nodeBootstrap = bootstrap.replace(
    "const url = URL.createObjectURL(new Blob([code], {type:'text/javascript'}));",
    "const url = 'data:text/javascript;base64,' + Buffer.from(code).toString('base64');",
  );
  const script = `
    let calls = [];
    globalThis.KazumiHost = {request:async ({url}) => {
      calls.push(url);
      if (url.includes('first')) throw Error('timeout');
      return {content:'fallback', headers:{status:'HTTP 200'}};
    }};
    const url = 'data:text/javascript;base64,' + Buffer.from(${JSON.stringify(nodeBootstrap)}).toString('base64');
    const mod = await import(url);
    try { console.log(JSON.stringify({value:await mod.default.search('x'), calls})); }
    catch (error) { console.log(JSON.stringify({error:String(error), calls})); }
  `;
  const run = spawnSync(execPath, ['--input-type=module', '--eval', script], {encoding:'utf8', timeout:15000});
  expect(run.status).toBe(0);
  expect(JSON.parse(run.stdout)).toEqual({value:{list:[{vod_name:'fallback'}]}, calls:['https://first.test/', 'https://second.test/']});
});

it('loads and flushes rule storage while preserving synchronous store access', () => {
  const engine = `import './drpy3-peer.js';
    export function exposeRuntimeGlobals() {}
    export class Runtime {
      constructor(host) { this.host = host; }
      async load() { const store = this.host.store;
        return {init: async()=>{ if (store.get('ns','existing') !== 'saved') throw Error('snapshot missing'); store.set('ns','init',7); },
          search: async mode=>{ if (mode === 'remove') {store.delete('ns','existing'); return {list:[{vod_name:String(store.get('ns','existing','gone'))}]};}
            const before=store.get('ns','counter',0); store.set('ns','counter',before+1);
            if (mode === 'throw') throw Error('rule failure'); return {list:[{vod_name:String(before)}]}; }};
      }
    }`;
  const bootstrap = buildDrpy3Bootstrap({ ...distribution, engine }, 'export default {}', 'fixture', undefined, true);
  const nodeBootstrap = bootstrap.replace(
    "const url = URL.createObjectURL(new Blob([code], {type:'text/javascript'}));",
    "const url = 'data:text/javascript;base64,' + Buffer.from(code).toString('base64');",
  );
  const script = `
    const commits=[];
    globalThis.KazumiHost={storage:async args=>args.action==='load' ? [['existing','"saved"']] : (commits.push(args.changes),null)};
    const url='data:text/javascript;base64,' + Buffer.from(${JSON.stringify(nodeBootstrap)}).toString('base64');
    const mod=await import(url); const first=await mod.default.search('ok');
    try { await mod.default.search('throw'); } catch (_) {}
    const removed = await mod.default.search('remove');
    console.log(JSON.stringify({first,removed,commits}));
  `;
  const run = spawnSync(execPath,['--input-type=module','--eval',script],{encoding:'utf8',timeout:15000});
  expect(run.status).toBe(0);
  expect(JSON.parse(run.stdout)).toEqual({first:{list:[{vod_name:'0'}]},removed:{list:[{vod_name:'gone'}]},commits:[
    [{key:'init',value:'7'}], [{key:'counter',value:'1'}], [{key:'counter',value:'2'}], [{key:'existing',remove:true}],
  ]});
});

it('resolves static and later dynamic drpy3 imports to the pinned engine', () => {
  const engine = `import './drpy3-peer.js';
    export const defineSource = value => value;
    export function exposeRuntimeGlobals() {}
    export class Runtime {
      constructor(host) { this.host=host; }
      async load(code) { const mod=await this.host.evalModule(code); return {init:async()=>{}, search:mod.default.search}; }
    }`;
  const source = `import {defineSource} from 'drpy3';
    const text = "import('drpy3')";
    export default defineSource({async search() { const m=await import('drpy3'); return {list:[{vod_name:typeof m.defineSource + '|' + text}]}; }});`;
  const bootstrap = buildDrpy3Bootstrap({...distribution,engine}, source, 'fixture');
  const nodeBootstrap = bootstrap.replace(
    "const url = URL.createObjectURL(new Blob([code], {type:'text/javascript'}));",
    "const url = 'data:text/javascript;base64,' + Buffer.from(code).toString('base64');",
  );
  const script = `globalThis.KazumiHost={}; const url='data:text/javascript;base64,'+Buffer.from(${JSON.stringify(nodeBootstrap)}).toString('base64');
    const mod=await import(url); console.log(JSON.stringify(await mod.default.search('x')));`;
  const run = spawnSync(execPath,['--input-type=module','--eval',script],{encoding:'utf8',timeout:15000});
  expect(run.status).toBe(0);
  expect(JSON.parse(run.stdout)).toEqual({list:[{vod_name:"function|import('drpy3')"}]});
});

it('links a preloaded same-origin module graph before evaluating a rule', () => {
  const engine = `import './drpy3-peer.js'; export const defineSource = x => x;
    export function exposeRuntimeGlobals() {} export class Runtime {
      constructor(host){this.host=host;} async load(code){const m=await this.host.evalModule(code);return {init:async()=>{},search:m.default.search};}
    }`;
  const source = "import {value} from './a.js'; export default {async search(){return {list:[{vod_name:String(value)}]};}};";
  const moduleCode = "import {defineSource} from 'drpy3'; import bytes from './a.wasm?bytes'; export const value=defineSource(bytes[1]);";
  const graph = {
    root:[{start:source.indexOf("'./a.js'"),end:source.indexOf("'./a.js'")+8,target:'a'}],
    modules:[{id:'bytes',code:'export default new Uint8Array([0, 128, 255]);',imports:[]},
      {id:'a',code:moduleCode,imports:[
        {start:moduleCode.indexOf("'drpy3'"),end:moduleCode.indexOf("'drpy3'")+7,target:'engine'},
        {start:moduleCode.indexOf("'./a.wasm?bytes'"),end:moduleCode.indexOf("'./a.wasm?bytes'")+16,target:'bytes'},
      ]}],
  };
  const bootstrap = buildDrpy3Bootstrap({...distribution,engine}, source, 'fixture', undefined, false, graph);
  const nodeBootstrap = bootstrap.replace(
    "const url = URL.createObjectURL(new Blob([code], {type:'text/javascript'}));",
    "const url = 'data:text/javascript;base64,' + Buffer.from(code).toString('base64');",
  );
  const script = `globalThis.KazumiHost={}; const url='data:text/javascript;base64,'+Buffer.from(${JSON.stringify(nodeBootstrap)}).toString('base64');
    const mod=await import(url); console.log(JSON.stringify(await mod.default.search('x')));`;
  const run = spawnSync(execPath,['--input-type=module','--eval',script],{encoding:'utf8',timeout:15000});
  expect(run.status).toBe(0);
  expect(JSON.parse(run.stdout)).toEqual({list:[{vod_name:'128'}]});
});

it('loads relative dynamic imports only on demand and reuses the module', async () => {
  const {resolveDrpy3Modules} = require('@/collector/script/drpy3-module-graph');
  const engine = `import './drpy3-peer.js'; export function exposeRuntimeGlobals() {} export class Runtime {
    constructor(host){this.host=host;} async load(code){const m=await this.host.evalModule(code);return {init:async()=>{},search:m.default.search};}
  }`;
  const source = `export default {async search(word) {
    if (word === 'skip') return {list:[{vod_name:'skipped'}]};
    const [mod, second]=await Promise.all([import('./lazy.js'),import('./lazy.js')]);
    if (mod !== second) throw Error('module identity not preserved');
    return {list:[{vod_name:mod.value}]};
  }};`;
  const graph = await resolveDrpy3Modules({name:'fixture',baseUrl:'',code:source,sourceUrl:'https://rules.test/main.js'}, jest.fn(), new AbortController().signal);
  const bootstrap = buildDrpy3Bootstrap({...distribution,engine},source,'fixture','https://rules.test/main.js',false,graph);
  const nodeBootstrap = bootstrap.replace(
    "const url = URL.createObjectURL(new Blob([code], {type:'text/javascript'}));",
    "const url = 'data:text/javascript;base64,' + Buffer.from(code).toString('base64');",
  );
  const script = `let calls=0; globalThis.KazumiHost={module:async args=>{calls++; return {
    root:[{start:0,end:0,target:'https://rules.test/lazy.js'}],
    modules:[{id:'https://rules.test/lazy.js',code:"export const value='loaded';",imports:[]}],
    aliases:[['https://rules.test/lazy.js','https://rules.test/lazy.js']],
  }}};
  const url='data:text/javascript;base64,'+Buffer.from(${JSON.stringify(nodeBootstrap)}).toString('base64');
  const mod=await import(url); const skip=await mod.default.search('skip'), a=await mod.default.search('a'), b=await mod.default.search('b');
  console.log(JSON.stringify({skip,a,b,calls}));`;
  const run = spawnSync(execPath,['--input-type=module','--eval',script],{encoding:'utf8',timeout:15000});
  expect(run.status).toBe(0);
  expect(JSON.parse(run.stdout)).toEqual({skip:{list:[{vod_name:'skipped'}]},a:{list:[{vod_name:'loaded'}]},b:{list:[{vod_name:'loaded'}]},calls:1});
});

it('keeps the entry module identity when it dynamically imports itself', async () => {
  const {resolveDrpy3Modules} = require('@/collector/script/drpy3-module-graph');
  const engine = `import './drpy3-peer.js'; export function exposeRuntimeGlobals() {} export class Runtime {
    constructor(host){this.host=host;} async load(code){const m=await this.host.evalModule(code);return {init:async()=>{},search:m.default.search};}
  }`;
  const source = `export const token={}; export default {async search(){const self=await import('./入口.js');return {list:[{vod_name:String(self.token===token)}]};}};`;
  const graph = await resolveDrpy3Modules({name:'fixture',baseUrl:'',code:source,sourceUrl:'https://rules.test/入口.js'}, jest.fn(), new AbortController().signal);
  const bootstrap = buildDrpy3Bootstrap({...distribution,engine},source,'fixture','https://rules.test/入口.js',false,graph);
  const nodeBootstrap = bootstrap.replace(
    "const url = URL.createObjectURL(new Blob([code], {type:'text/javascript'}));",
    "const url = 'data:text/javascript;base64,' + Buffer.from(code).toString('base64');",
  );
  const script = `let calls=0; globalThis.KazumiHost={module:async ()=>{calls++;throw Error('unexpected fetch');}};
    const url='data:text/javascript;base64,'+Buffer.from(${JSON.stringify(nodeBootstrap)}).toString('base64');
    const mod=await import(url); const result=await mod.default.search('x'); console.log(JSON.stringify({result,calls}));`;
  const run=spawnSync(execPath,['--input-type=module','--eval',script],{encoding:'utf8',timeout:15000});
  expect(run.status).toBe(0);
  expect(JSON.parse(run.stdout)).toEqual({result:{list:[{vod_name:'true'}]},calls:0});
});

it('reuses a statically imported module when a dynamic import names its redirect alias', async () => {
  const {resolveDrpy3Modules} = require('@/collector/script/drpy3-module-graph');
  const engine = `import './drpy3-peer.js'; export function exposeRuntimeGlobals() {} export class Runtime {
    constructor(host){this.host=host;} async load(code){const m=await this.host.evalModule(code);return {init:async()=>{},search:m.default.search};}
  }`;
  const source = `import * as initial from './别 名.js'; export default {async search(){const later=await import('./别 名.js');return {list:[{vod_name:String(initial===later)}]};}};`;
  const req = jest.fn(async (_op:string, input:unknown) => (input as {url:string}).url.endsWith('/别 名.js')
    ? {content:'',headers:{status:'HTTP 302',location:'/real.js'}}
    : {content:'export const value=1;',headers:{status:'HTTP 200'}});
  const graph = await resolveDrpy3Modules({name:'fixture',baseUrl:'',code:source,sourceUrl:'https://rules.test/main.js'},req,new AbortController().signal);
  const bootstrap = buildDrpy3Bootstrap({...distribution,engine},source,'fixture','https://rules.test/main.js',false,graph);
  const nodeBootstrap = bootstrap.replace(
    "const url = URL.createObjectURL(new Blob([code], {type:'text/javascript'}));",
    "const url = 'data:text/javascript;base64,' + Buffer.from(code).toString('base64');",
  );
  const script = `let calls=0; globalThis.KazumiHost={module:async ()=>{calls++;throw Error('unexpected fetch');}};
    const url='data:text/javascript;base64,'+Buffer.from(${JSON.stringify(nodeBootstrap)}).toString('base64');
    const mod=await import(url); const result=await mod.default.search('x'); console.log(JSON.stringify({result,calls}));`;
  const run=spawnSync(execPath,['--input-type=module','--eval',script],{encoding:'utf8',timeout:15000});
  expect(run.status).toBe(0);
  expect(JSON.parse(run.stdout)).toEqual({result:{list:[{vod_name:'true'}]},calls:0});
});

it('evaluates computed dynamic imports once and supports the drpy3 engine name', async () => {
  const {resolveDrpy3Modules} = require('@/collector/script/drpy3-module-graph');
  const engine = `import './drpy3-peer.js'; export const defineSource=x=>x; export function exposeRuntimeGlobals() {} export class Runtime {
    constructor(host){this.host=host;} async load(code){const m=await this.host.evalModule(code);return {init:async()=>{},search:m.default.search};}
  }`;
  const source = `export default {async search(word) { let calls=0; const path=word==='engine'?'drpy3':'./lazy.js';
    const mod=await import((calls++,path)); return {list:[{vod_name:String(calls)+'|'+(word==='engine'?typeof mod.defineSource:mod.value)}]}; }};`;
  const graph=await resolveDrpy3Modules({name:'fixture',baseUrl:'',code:source,sourceUrl:'https://rules.test/main.js'},jest.fn(),new AbortController().signal);
  const bootstrap=buildDrpy3Bootstrap({...distribution,engine},source,'fixture','https://rules.test/main.js',false,graph);
  const nodeBootstrap=bootstrap.replace(
    "const url = URL.createObjectURL(new Blob([code], {type:'text/javascript'}));",
    "const url = 'data:text/javascript;base64,' + Buffer.from(code).toString('base64');",
  );
  const script=`let calls=0; globalThis.KazumiHost={module:async ()=>{calls++;return {root:[{target:'https://rules.test/lazy.js'}],modules:[{id:'https://rules.test/lazy.js',code:"export const value='loaded';",imports:[]}],aliases:[['https://rules.test/lazy.js','https://rules.test/lazy.js']]};}};
    const url='data:text/javascript;base64,'+Buffer.from(${JSON.stringify(nodeBootstrap)}).toString('base64');
    const mod=await import(url); const a=await mod.default.search('engine'), b=await mod.default.search('other'); console.log(JSON.stringify({a,b,calls}));`;
  const run=spawnSync(execPath,['--input-type=module','--eval',script],{encoding:'utf8',timeout:15000});
  expect(run.status).toBe(0);
  expect(JSON.parse(run.stdout)).toEqual({a:{list:[{vod_name:'1|function'}]},b:{list:[{vod_name:'1|loaded'}]},calls:1});
});

it('returns a rejected promise when a computed import expression throws', async () => {
  const {resolveDrpy3Modules} = require('@/collector/script/drpy3-module-graph');
  const engine=`import './drpy3-peer.js'; export function exposeRuntimeGlobals() {} export class Runtime {
    constructor(host){this.host=host;} async load(code){const m=await this.host.evalModule(code);return {init:async()=>{},search:m.default.search};}
  }`;
  const source=`export default {async search(){let count=0; const value=await import((()=>{count++;throw Error('fixture');})()).catch(()=> 'caught');return {list:[{vod_name:value+'|'+count}]};}};`;
  const graph=await resolveDrpy3Modules({name:'fixture',baseUrl:'',code:source,sourceUrl:'https://rules.test/main.js'},jest.fn(),new AbortController().signal);
  const bootstrap=buildDrpy3Bootstrap({...distribution,engine},source,'fixture','https://rules.test/main.js',false,graph);
  const nodeBootstrap=bootstrap.replace(
    "const url = URL.createObjectURL(new Blob([code], {type:'text/javascript'}));",
    "const url = 'data:text/javascript;base64,' + Buffer.from(code).toString('base64');",
  );
  const script=`globalThis.KazumiHost={}; const url='data:text/javascript;base64,'+Buffer.from(${JSON.stringify(nodeBootstrap)}).toString('base64');
    const mod=await import(url); console.log(JSON.stringify(await mod.default.search('x')));`;
  const run=spawnSync(execPath,['--input-type=module','--eval',script],{encoding:'utf8',timeout:15000});
  expect(run.status).toBe(0);
  expect(JSON.parse(run.stdout)).toEqual({list:[{vod_name:'caught|1'}]});
});

it('loads lazy dependencies in templates and nested computed import arguments', async () => {
  const {resolveDrpy3Modules} = require('@/collector/script/drpy3-module-graph');
  const engine = `import './drpy3-peer.js'; export function exposeRuntimeGlobals() {} export class Runtime {
    constructor(host){this.host=host;} async load(code){const m=await this.host.evalModule(code);return {init:async()=>{},search:m.default.search};}
  }`;
  const source = "export default {async search(){ const text=`value:${(await import('./value.js')).value}`; const mod=await import(`./${(await import('./name.js')).name}.js`); return {list:[{vod_name:text+'|'+mod.value}]}; }};";
  const graph = await resolveDrpy3Modules({name:'fixture',baseUrl:'',code:source,sourceUrl:'https://rules.test/main.js'},jest.fn(),new AbortController().signal);
  const bootstrap = buildDrpy3Bootstrap({...distribution,engine},source,'fixture','https://rules.test/main.js',false,graph);
  const nodeBootstrap = bootstrap.replace(
    "const url = URL.createObjectURL(new Blob([code], {type:'text/javascript'}));",
    "const url = 'data:text/javascript;base64,' + Buffer.from(code).toString('base64');",
  );
  const script = `const calls=[]; globalThis.KazumiHost={module:async ({specifier})=>{calls.push(specifier); const id='https://rules.test/'+specifier.slice(2); const code=specifier==='./name.js'?"export const name='result';":specifier==='./value.js'?"export const value='one';":"export const value='two';"; return {root:[{target:id}],modules:[{id,code,imports:[]}],aliases:[[id,id]]};}};
    const url='data:text/javascript;base64,'+Buffer.from(${JSON.stringify(nodeBootstrap)}).toString('base64');
    const mod=await import(url); console.log(JSON.stringify({result:await mod.default.search('x'),calls}));`;
  const run=spawnSync(execPath,['--input-type=module','--eval',script],{encoding:'utf8',timeout:15000});
  expect({status:run.status,stderr:run.stderr}).toEqual({status:0,stderr:''});
  expect(JSON.parse(run.stdout)).toEqual({result:{list:[{vod_name:'value:one|two'}]},calls:['./value.js','./name.js','./result.js']});
});

it('links nested engine imports inside a computed dynamic module name', async () => {
  const {resolveDrpy3Modules} = require('@/collector/script/drpy3-module-graph');
  const engine = `import './drpy3-peer.js'; export const suffix='result'; export function exposeRuntimeGlobals() {} export class Runtime {
    constructor(host){this.host=host;} async load(code){const m=await this.host.evalModule(code);return {init:async()=>{},search:m.default.search};}
  }`;
  const source = "export default {async search(){const mod=await import(`./${(await import('drpy3')).suffix}.js`); return {list:[{vod_name:mod.value}]};}};";
  const graph=await resolveDrpy3Modules({name:'fixture',baseUrl:'',code:source,sourceUrl:'https://rules.test/main.js'},jest.fn(),new AbortController().signal);
  const bootstrap=buildDrpy3Bootstrap({...distribution,engine},source,'fixture','https://rules.test/main.js',false,graph);
  const nodeBootstrap=bootstrap.replace("const url = URL.createObjectURL(new Blob([code], {type:'text/javascript'}));", "const url = 'data:text/javascript;base64,' + Buffer.from(code).toString('base64');");
  const script=`let requested=''; globalThis.KazumiHost={module:async ({specifier})=>{requested=specifier;return {root:[{target:'https://rules.test/result.js'}],modules:[{id:'https://rules.test/result.js',code:"export const value='ok';",imports:[]}],aliases:[]};}};
    const mod=await import('data:text/javascript;base64,'+Buffer.from(${JSON.stringify(nodeBootstrap)}).toString('base64')); console.log(JSON.stringify({result:await mod.default.search('x'),requested}));`;
  const run=spawnSync(execPath,['--input-type=module','--eval',script],{encoding:'utf8',timeout:15000});
  expect({status:run.status,stderr:run.stderr}).toEqual({status:0,stderr:''});
  expect(JSON.parse(run.stdout)).toEqual({result:{list:[{vod_name:'ok'}]},requested:'./result.js'});
});

it('loads dynamic imports inside templates in statically imported modules', async () => {
  const {resolveDrpy3Modules} = require('@/collector/script/drpy3-module-graph');
  const engine = `import './drpy3-peer.js'; export function exposeRuntimeGlobals() {} export class Runtime {
    constructor(host){this.host=host;} async load(code){const m=await this.host.evalModule(code);return {init:async()=>{},search:m.default.search};}
  }`;
  const source="import {lazy} from './sub/parent.js'; export default {async search(){return {list:[{vod_name:await lazy()}]};}};";
  const parent="export async function lazy(){return `got:${(await import('./child.js')).value}`;}";
  const request=jest.fn(async () => ({content:parent,headers:{status:'HTTP 200'}}));
  const graph=await resolveDrpy3Modules({name:'fixture',baseUrl:'',code:source,sourceUrl:'https://rules.test/main.js'},request,new AbortController().signal);
  const bootstrap=buildDrpy3Bootstrap({...distribution,engine},source,'fixture','https://rules.test/main.js',false,graph);
  const nodeBootstrap=bootstrap.replace("const url = URL.createObjectURL(new Blob([code], {type:'text/javascript'}));", "const url = 'data:text/javascript;base64,' + Buffer.from(code).toString('base64');");
  const script=`let args; globalThis.KazumiHost={module:async input=>{args=input;return {root:[{target:'https://rules.test/sub/child.js'}],modules:[{id:'https://rules.test/sub/child.js',code:"export const value='child';",imports:[]}],aliases:[]};}};
    const mod=await import('data:text/javascript;base64,'+Buffer.from(${JSON.stringify(nodeBootstrap)}).toString('base64')); console.log(JSON.stringify({result:await mod.default.search('x'),args}));`;
  const run=spawnSync(execPath,['--input-type=module','--eval',script],{encoding:'utf8',timeout:15000});
  expect({status:run.status,stderr:run.stderr}).toEqual({status:0,stderr:''});
  expect(JSON.parse(run.stdout)).toEqual({result:{list:[{vod_name:'got:child'}]},args:{specifier:'./child.js',parent:'https://rules.test/sub/parent.js'}});
});

it('loads escaped engine and relative module specifiers using their JavaScript string values', async () => {
  const {resolveDrpy3Modules} = require('@/collector/script/drpy3-module-graph');
  const engine=`import './drpy3-peer.js'; export const value='engine'; export function exposeRuntimeGlobals() {} export class Runtime {
    constructor(host){this.host=host;} async load(code){const m=await this.host.evalModule(code);return {init:async()=>{},search:m.default.search};}
  }`;
  const source=String.raw`import {value} from 'dr\x70y3'; import {first} from './\x61.js';
    export default {async search(){const m=await import('./\u0062.js'); const e=await import('drpy\u0033'); return {list:[{vod_name:value+'|'+first+'|'+m.second+'|'+e.value}]};}};`;
  const request=jest.fn(async (_op:string,input:{url:string}) => ({content:"export const first='A';",headers:{status:'HTTP 200'},url:input.url}));
  const graph=await resolveDrpy3Modules({name:'fixture',baseUrl:'',code:source,sourceUrl:'https://rules.test/main.js'},request,new AbortController().signal);
  expect(request.mock.calls.map((call:[string,{url:string}]) => call[1].url)).toEqual(['https://rules.test/a.js']);
  const bootstrap=buildDrpy3Bootstrap({...distribution,engine},source,'fixture','https://rules.test/main.js',false,graph);
  const nodeBootstrap=bootstrap.replace("const url = URL.createObjectURL(new Blob([code], {type:'text/javascript'}));", "const url = 'data:text/javascript;base64,' + Buffer.from(code).toString('base64');");
  const script=`let requested=''; globalThis.KazumiHost={module:async ({specifier})=>{requested=specifier;return {root:[{target:'https://rules.test/b.js'}],modules:[{id:'https://rules.test/b.js',code:"export const second='B';",imports:[]}],aliases:[]};}};
    const mod=await import('data:text/javascript;base64,'+Buffer.from(${JSON.stringify(nodeBootstrap)}).toString('base64')); console.log(JSON.stringify({result:await mod.default.search('x'),requested}));`;
  const run=spawnSync(execPath,['--input-type=module','--eval',script],{encoding:'utf8',timeout:15000});
  expect({status:run.status,stderr:run.stderr}).toEqual({status:0,stderr:''});
  expect(JSON.parse(run.stdout)).toEqual({result:{list:[{vod_name:'engine|A|B|engine'}]},requested:'./b.js'});
});
