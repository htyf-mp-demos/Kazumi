import { createScriptRuleStore } from '@/collector/script/script-rule-store';

function fixture() {
  const values = new Map<string, string>();
  return {
    values,
    storage: {
      getString: (key:string) => values.get(key),
      set: (key:string, value:string) => { values.set(key, value); },
    },
  };
}

it('persists updates across sessions and isolates rules with overlapping names and keys', () => {
  const {storage} = fixture();
  const one = createScriptRuleStore(storage, 'a|b');
  const two = createScriptRuleStore(storage, 'a');
  expect(one.load()).toEqual([]);
  one.commit([{key:'token', value:'"secret"'}, {key:'undefined', value:null}]);
  two.commit([{key:'b|token', value:'{"n":1}'}]);
  expect(createScriptRuleStore(storage, 'a|b').load()).toEqual([['token','"secret"'],['undefined',null]]);
  expect(createScriptRuleStore(storage, 'a').load()).toEqual([['b|token','{"n":1}']]);
  one.commit([{key:'token', remove:true}]);
  expect(one.load()).toEqual([['undefined',null]]);
  expect(two.load()).toEqual([['b|token','{"n":1}']]);
});

it('merges changes made by overlapping sessions and rejects invalid or oversized data without overwriting', () => {
  const {storage, values} = fixture();
  const first = createScriptRuleStore(storage, 'name');
  const second = createScriptRuleStore(storage, 'name');
  first.commit([{key:'a',value:'1'}]);
  second.commit([{key:'b',value:'2'}]);
  expect(first.load()).toEqual([['a','1'],['b','2']]);
  const before = [...values.entries()];
  expect(() => first.commit([{key:'bad',value:'not json'}])).toThrow();
  expect(() => first.commit([{key:'big',value:JSON.stringify('x'.repeat(1024 * 1024))}])).toThrow();
  expect([...values.entries()]).toEqual(before);
});

it('does not silently overwrite damaged stored data', () => {
  const {storage, values} = fixture();
  const rule = createScriptRuleStore(storage, 'name');
  rule.commit([{key:'safe',value:'1'}]);
  const key = [...values.keys()][0];
  values.set(key, '{broken');
  expect(() => rule.load()).toThrow();
  expect(() => rule.commit([{key:'other',value:'2'}])).toThrow();
  expect(values.get(key)).toBe('{broken');
});
