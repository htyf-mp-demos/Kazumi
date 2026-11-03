/* Run the actual TS rule engine against public rules. Only MMKV is replaced for this Node diagnostic. */
const fs = require('fs'),
  path = require('path'),
  Module = require('module'),
  ts = require('typescript');
const root = path.resolve(__dirname, '..'),
  originalResolve = Module._resolveFilename;
Module._resolveFilename = function (request, ...args) {
  if (request.startsWith('@/'))
    request = path.join(root, 'src', request.slice(2));
  return originalResolve.call(this, request, ...args);
};
Module._extensions['.ts'] = function (mod, file) {
  if (file === path.join(root, 'src/services/storage.ts')) {
    const map = new Map();
    mod.exports = {
      storage: {
        getString: k => map.get(k),
        set: (k, v) => map.set(k, v),
        remove: k => map.delete(k),
      },
    };
    return;
  }
  const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
    },
  }).outputText;
  mod._compile(code, file);
};
const { RuleEngine } = require('../src/collector/engine/rule-engine.ts');
const { parsePluginRule } = require('../src/collector/models/plugin-rule.ts');
const folder = path.join(root, '.htyf-migration/live-rules'),
  responses = path.join(folder, 'responses');
fs.mkdirSync(responses, { recursive: true });
const keyword = process.env.KAZUMI_CRAWL_KEYWORD ?? '海贼王';
const all = JSON.parse(fs.readFileSync(path.join(folder, 'index.json')));
let next = 0;
const report = [];
async function one(name) {
  const rule = parsePluginRule(
    JSON.parse(fs.readFileSync(path.join(folder, `${name}.json`))),
  );
  const row = {
    name,
    keyword,
    mode: rule.searchMode,
    startedAt: new Date().toISOString(),
  };
  try {
    const engine = new RuleEngine();
    const search = await engine.traceSearch(rule, keyword);
    row.search = {
      count: search.response.data.length,
      diagnostics: search.diagnostics,
    };
    if (search.raw)
      fs.writeFileSync(
        path.join(
          responses,
          `${name}-search.${rule.searchMode === 'api' ? 'json' : 'html'}`,
        ),
        search.raw,
      );
    if (search.response.data.length) {
      const detail = await engine.traceRoads(rule, search.response.data[0].src);
      row.chapters = {
        roads: detail.roads.length,
        episodes: detail.roads.reduce((n, r) => n + r.data.length, 0),
        diagnostics: detail.diagnostics,
        firstPage: detail.roads[0]?.data[0],
      };
      if (detail.raw)
        fs.writeFileSync(
          path.join(
            responses,
            `${name}-chapter.${rule.chapterMode === 'api' ? 'json' : 'html'}`,
          ),
          detail.raw,
        );
    }
  } catch (e) {
    row.error = String(e);
  }
  row.finishedAt = new Date().toISOString();
  report.push(row);
  console.log(JSON.stringify(row));
  fs.writeFileSync(
    path.join(folder, 'live-report.json'),
    JSON.stringify(
      {
        environment:
          'Node actual fetch/HTML5/XPath/API engine; native WebView pending',
        generatedAt: new Date().toISOString(),
        rules: report,
      },
      null,
      2,
    ),
  );
}
(async () => {
  await Promise.all(
    Array.from({ length: 3 }, async () => {
      while (next < all.length) await one(all[next++].name);
    }),
  );
})();
