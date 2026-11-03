import { createEmptyPluginRule, type PluginRule } from '@/collector/models/plugin-rule';
import { SourcePluginController } from '@/services/source-plugin-controller';

const script = { ...createEmptyPluginRule(), name:'Shared', version:'1', scriptSource:{ format:'drpy3' as const, code:'original' } };
const json = { ...createEmptyPluginRule(), name:'Shared', version:'2' };
function setup(initial: PluginRule[]) {
  let rows = initial;
  const loadRule = jest.fn(async () => json), persist = jest.fn();
  const controller = new SourcePluginController({
    readRules:() => rows, publishRules:next => { rows = next; }, persistRules:persist,
    readCatalog:() => ({ items:[{ name:'Shared', version:'2', author:'x', useNativePlayer:true, antiCrawlerEnabled:false, lastUpdate:0 }], updatedAt:1 }),
    publishCatalog:() => {}, loadCatalog:async () => [], loadRule, reportError:() => {},
  });
  return { controller, loadRule, persist, rows:() => rows };
}

it('does not update a JavaScript rule from an unrelated JSON catalog entry with the same name', async () => {
  const s = setup([script]);
  expect(s.controller.updateStatus(script)).toBe('notInCatalog');
  expect(await s.controller.tryUpdate('Shared')).toBe('failed');
  expect(s.loadRule).not.toHaveBeenCalled();
  expect(s.rows()).toEqual([script]);
  expect(s.persist).not.toHaveBeenCalled();
});

it('rejects cross-format import collisions without modifying any rules', async () => {
  const s = setup([script]);
  const other = { ...json, name:'Other' };
  await expect(s.controller.updatePlugins([other, json])).rejects.toThrow(/重名/);
  expect(s.rows()).toEqual([script]);
  expect(s.persist).not.toHaveBeenCalled();
  const replacement = { ...script, scriptSource:{ ...script.scriptSource, code:'new code' } };
  await s.controller.updatePlugins([replacement]);
  expect(s.rows()).toEqual([replacement]);
});

it('also protects existing JSON from a same-name JavaScript import', async () => {
  const s = setup([json]);
  await expect(s.controller.updatePlugins([script])).rejects.toThrow(/重名/);
  expect(s.rows()).toEqual([json]);
});
