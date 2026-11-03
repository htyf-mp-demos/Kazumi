import {
  SourcePluginController,
  remoteRuleIsNewer,
  ruleNameKey,
} from '@/services/source-plugin-controller';
import { pluginBatchUpdateMessage } from '@/services/source-plugin-actions';
import {
  createEmptyPluginRule,
  type PluginRule,
} from '@/collector/models/plugin-rule';
import type { KazumiPluginListItem } from '@/collector/plugins/fetch-plugin-rule';

type Row = Pick<PluginRule, 'name' | 'version' | 'api' | 'baseUrl'>;
type Op =
  | { kind: 'startup'; enabled: boolean }
  | { kind: 'status'; rule: Row }
  | { kind: 'single'; name: string }
  | { kind: 'batch'; ensure?: boolean }
  | { kind: 'import'; rules: Row[] }
  | { kind: 'remove'; names: string[] }
  | { kind: 'reorder'; from: number; to: number };
type Scenario = {
  kind: 'scenario';
  rules: Row[];
  catalog: KazumiPluginListItem[];
  payloads: Record<string, Row | 'error'>;
  refresh?: boolean;
  failWrites?: number[];
  catalogFailure?: boolean;
  operations: Op[];
};
type Case =
  | Scenario
  | { kind: 'version'; local: string; remote: string }
  | { kind: 'name'; value: string }
  | { kind: 'message'; value: Parameters<typeof pluginBatchUpdateMessage>[0] };
const cases: Case[] = require('../test-support/source-plugin-controller/cases.json');
const results: unknown[] = require('../test-support/source-plugin-controller/results.json');
const full = (row: Row): PluginRule => ({ ...createEmptyPluginRule(), ...row });
const brief = ({ name, version, api, baseUrl }: PluginRule): Row => ({
  name,
  version,
  api,
  baseUrl,
});
async function scenario(c: Scenario) {
  let rules = c.rules.map(full),
    cache: { items: KazumiPluginListItem[]; updatedAt: number | null } = {
      items: [],
      updatedAt: null,
    };
  const writes: Row[][] = [],
    errors: string[] = [],
    downloads: string[] = [],
    steps: unknown[] = [];
  let catalogCalls = 0,
    writeIndex = 0;
  const controller = new SourcePluginController({
    readRules: () => rules,
    publishRules: next => {
      rules = next;
    },
    persistRules: next => {
      writes.push(next.map(brief));
      writeIndex++;
      if (c.failWrites?.includes(writeIndex)) throw Error('disk');
    },
    readCatalog: () => cache,
    publishCatalog: (items, updatedAt) => {
      cache = { items, updatedAt };
    },
    now: () => 1000,
    loadCatalog: async () => {
      catalogCalls++;
      if (c.catalogFailure) throw Error('catalog');
      return c.catalog;
    },
    loadRule: async name => {
      downloads.push(name);
      const payload = c.payloads[name];
      if (!payload || payload === 'error') throw Error('download');
      return full(payload);
    },
    reportError: message => {
      errors.push(message);
    },
  });
  if (c.refresh) await controller.refreshCatalog().catch(() => {});
  for (const op of c.operations)
    try {
      switch (op.kind) {
        case 'startup':
          steps.push(await controller.checkStartup(op.enabled));
          break;
        case 'status':
          steps.push(controller.updateStatus(full(op.rule)));
          break;
        case 'single':
          steps.push(await controller.tryUpdate(op.name));
          break;
        case 'batch':
          steps.push(await controller.tryUpdateAll(op.ensure ?? true));
          break;
        case 'import':
          await controller.updatePlugins(op.rules.map(full));
          steps.push(null);
          break;
        case 'remove':
          await controller.removePlugins(new Set(op.names));
          steps.push(null);
          break;
        case 'reorder':
          await controller.onReorder(op.from, op.to);
          steps.push(null);
          break;
      }
    } catch {
      steps.push('error');
    }
  return {
    steps,
    rules: rules.map(brief),
    writes,
    errors,
    downloads,
    catalogCalls,
  };
}
it('matches 658 actual Dart version, identity and batch-message outputs', () => {
  for (let i = 0; i < cases.length; i++) {
    const c = cases[i];
    if (c.kind === 'scenario') continue;
    const value =
      c.kind === 'version'
        ? remoteRuleIsNewer(c.local, c.remote)
        : c.kind === 'name'
          ? ruleNameKey(c.value)
          : pluginBatchUpdateMessage(c.value);
    expect({ index: i, input: c, value }).toEqual({
      index: i,
      input: c,
      value: results[i],
    });
  }
});
it('matches 34 complete actual Dart controller scenarios, including failure rollback and subsequent queued mutation', async () => {
  for (let i = 0; i < cases.length; i++) {
    const c = cases[i];
    if (c.kind === 'scenario')
      expect({ index: i, result: await scenario(c) }).toEqual({
        index: i,
        result: results[i],
      });
  }
});
it('uses all 1023 installed Dart lowercase mappings without JS contextual/expanded folding', () => {
  const mappings: [
    number,
    number,
  ][] = require('../test-support/source-plugin-controller/lowercase.json');
  expect(mappings).toHaveLength(1023);
  for (const [from, to] of mappings)
    expect(ruleNameKey('X' + String.fromCodePoint(from) + 'Σ')).toBe(
      'x' + String.fromCodePoint(to) + 'σ',
    );
  expect(ruleNameKey(' A İ ΟΣ ')).toBe(' a i οσ ');
});
it('limits downloads to four and serializes deletion after the prepared batch with one batch write', async () => {
  let rules = Array.from({ length: 6 }, (_, i) =>
    full({ name: 'R' + i, version: '1', api: '9', baseUrl: '' }),
  );
  const cache = {
    items: rules.map(r => ({
      name: r.name,
      version: '2',
      author: '',
      lastUpdate: 0,
      useNativePlayer: true,
      antiCrawlerEnabled: false,
    })),
    updatedAt: 1000,
  };
  const gates: (() => void)[] = [],
    starts: string[] = [],
    writes: string[][] = [];
  let active = 0,
    maximum = 0;
  const controller = new SourcePluginController({
    readRules: () => rules,
    publishRules: r => {
      rules = r;
    },
    readCatalog: () => cache,
    publishCatalog: () => {},
    loadCatalog: async () => cache.items,
    now: () => 1000,
    persistRules: r => {
      writes.push(r.map(p => p.name + ':' + p.version));
    },
    reportError: () => {},
    loadRule: async name => {
      starts.push(name);
      active++;
      maximum = Math.max(maximum, active);
      await new Promise<void>(done => gates.push(done));
      active--;
      return full({ name, version: '2', api: '9', baseUrl: '' });
    },
  });
  const batch = controller.tryUpdateAll(false),
    remove = controller.removePlugins(new Set(['R0']));
  for (let i = 0; i < 5; i++) await Promise.resolve();
  expect(starts).toEqual(['R0', 'R1', 'R2', 'R3']);
  expect(writes).toEqual([]);
  gates.shift()!();
  for (let i = 0; i < 5; i++) await Promise.resolve();
  expect(starts).toHaveLength(5);
  while (gates.length) {
    gates.shift()!();
    for (let i = 0; i < 5; i++) await Promise.resolve();
  }
  expect(await batch).toMatchObject({ candidates: 6, updated: 6 });
  await remove;
  expect(maximum).toBe(4);
  expect(writes).toHaveLength(2);
  expect(writes[0]).toHaveLength(6);
  expect(writes[1]).toHaveLength(5);
  expect(rules.some(r => r.name === 'R0')).toBe(false);
});
it('does not let a failed older optimistic reorder roll back a newer projection', async () => {
  let rules = ['A', 'B', 'C'].map(name =>
    full({ name, version: '1', api: '9', baseUrl: '' }),
  );
  let reject!: (error: Error) => void,
    write = 0;
  const controller = new SourcePluginController({
    readRules: () => rules,
    publishRules: r => {
      rules = r;
    },
    persistRules: () =>
      ++write === 1
        ? new Promise<void>((_, fail) => {
            reject = fail;
          })
        : undefined,
    readCatalog: () => ({ items: [], updatedAt: null }),
    publishCatalog: () => {},
    loadCatalog: async () => [],
    loadRule: async () => {
      throw Error();
    },
    reportError: () => {},
  });
  const first = controller.onReorder(0, 2),
    second = controller.onReorder(0, 1);
  const failure = first.catch(() => undefined);
  expect(rules.map(r => r.name)).toEqual(['C', 'B', 'A']);
  await Promise.resolve();
  reject(Error('disk'));
  await failure;
  await second;
  expect(rules.map(r => r.name)).toEqual(['C', 'B', 'A']);
});

it('keeps a rule installed while a prior reorder is waiting to persist', async () => {
  let rules = ['A', 'B'].map(name =>
    full({ name, version: '1', api: '9', baseUrl: '' }),
  );
  let persisted = [...rules],
    release!: () => void,
    started!: () => void;
  const downloading = new Promise<void>(resolve => {
    started = resolve;
  });
  const gate = new Promise<void>(resolve => {
    release = resolve;
  });
  const controller = new SourcePluginController({
    readRules: () => rules,
    publishRules: next => {
      rules = next;
    },
    persistRules: next => {
      persisted = [...next];
    },
    readCatalog: () => ({ items: [], updatedAt: null }),
    publishCatalog: () => {},
    loadCatalog: async () => [],
    reportError: () => {},
    loadRule: async name => {
      started();
      await gate;
      return full({ name, version: '1', api: '9', baseUrl: '' });
    },
  });
  const install = controller.tryUpdate('C');
  await downloading;
  const reorder = controller.onReorder(0, 1);
  release();
  await Promise.all([install, reorder]);
  expect(rules.map(rule => rule.name)).toEqual(['B', 'A', 'C']);
  expect(persisted.map(rule => rule.name)).toEqual(['B', 'A', 'C']);
});

it('keeps updated rule content while persisting a reorder queued during its download', async () => {
  let rules = ['A', 'B'].map(name =>
    full({ name, version: '1', api: '9', baseUrl: '' }),
  );
  let persisted = [...rules],
    release!: () => void,
    started!: () => void;
  const downloading = new Promise<void>(resolve => {
    started = resolve;
  });
  const gate = new Promise<void>(resolve => {
    release = resolve;
  });
  const controller = new SourcePluginController({
    readRules: () => rules,
    publishRules: next => {
      rules = next;
    },
    persistRules: next => {
      persisted = [...next];
    },
    readCatalog: () => ({ items: [], updatedAt: null }),
    publishCatalog: () => {},
    loadCatalog: async () => [],
    reportError: () => {},
    loadRule: async name => {
      started();
      await gate;
      return full({ name, version: '2', api: '9', baseUrl: '' });
    },
  });
  const update = controller.tryUpdate('A');
  await downloading;
  const reorder = controller.onReorder(0, 1);
  release();
  await Promise.all([update, reorder]);
  expect(persisted.map(rule => `${rule.name}:${rule.version}`)).toEqual([
    'B:1',
    'A:2',
  ]);
  expect(rules.map(rule => `${rule.name}:${rule.version}`)).toEqual([
    'B:1',
    'A:2',
  ]);
});

it('does not resurrect a failed import when a reorder is queued behind it', async () => {
  let rules = ['A', 'B'].map(name =>
    full({ name, version: '1', api: '9', baseUrl: '' }),
  );
  let persisted = [...rules],
    reject!: (error: Error) => void,
    started!: () => void,
    count = 0;
  const writing = new Promise<void>(resolve => {
    started = resolve;
  });
  const controller = new SourcePluginController({
    readRules: () => rules,
    publishRules: next => {
      rules = next;
    },
    persistRules: next => {
      if (++count === 1) {
        started();
        return new Promise<void>((_resolve, fail) => {
          reject = fail;
        });
      }
      persisted = [...next];
    },
    readCatalog: () => ({ items: [], updatedAt: null }),
    publishCatalog: () => {},
    loadCatalog: async () => [],
    loadRule: async () => {
      throw Error('unused');
    },
    reportError: () => {},
  });
  const importing = controller.updatePlugins([
    full({ name: 'C', version: '1', api: '9', baseUrl: '' }),
  ]);
  const failed = importing.catch(() => undefined);
  await writing;
  const reorder = controller.onReorder(1, 0);
  reject(Error('disk'));
  await failed;
  await reorder;
  expect(rules.map(rule => rule.name)).toEqual(['B', 'A']);
  expect(persisted.map(rule => rule.name)).toEqual(['B', 'A']);
});

it('keeps the committed updated rules when the following reordered write fails', async () => {
  let rules = ['A', 'B'].map(name =>
    full({ name, version: '1', api: '9', baseUrl: '' }),
  );
  let persisted = [...rules],
    release!: () => void,
    started!: () => void,
    writes = 0;
  const downloading = new Promise<void>(resolve => {
    started = resolve;
  });
  const gate = new Promise<void>(resolve => {
    release = resolve;
  });
  const controller = new SourcePluginController({
    readRules: () => rules,
    publishRules: next => {
      rules = next;
    },
    persistRules: next => {
      if (++writes === 2) throw Error('disk');
      persisted = [...next];
    },
    readCatalog: () => ({ items: [], updatedAt: null }),
    publishCatalog: () => {},
    loadCatalog: async () => [],
    reportError: () => {},
    loadRule: async name => {
      started();
      await gate;
      return full({ name, version: '2', api: '9', baseUrl: '' });
    },
  });
  const update = controller.tryUpdate('A');
  await downloading;
  const reorder = controller.onReorder(0, 1);
  const failure = reorder.catch(() => undefined);
  release();
  await update;
  await failure;
  expect(rules.map(rule => `${rule.name}:${rule.version}`)).toEqual([
    'B:1',
    'A:2',
  ]);
  expect(persisted.map(rule => `${rule.name}:${rule.version}`)).toEqual([
    'B:1',
    'A:2',
  ]);
});
