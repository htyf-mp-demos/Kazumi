import React from 'react';
import Renderer from 'react-test-renderer';
import { TextInput } from 'react-native';
import jssdk from '@htyf-mp/js-sdk';
import Clipboard from '@react-native-clipboard/clipboard';
import { RuleImportDialog } from '@/components/RuleImportDialog';
import { RuleShareDialog } from '@/components/RuleShareDialog';
import { importRuleDirectoryWithFeedback, importRuleFileWithFeedback } from '@/services/source-plugin-import-actions';
import { pickRuleDocument, pickScriptDirectory } from '@/services/document-picker';
import { showSourceMessage } from '@/services/source-toast';
import { sourcePluginController } from '@/stores/plugin-catalog-store';
import { usePluginStore } from '@/stores/plugin-store';
import { storage } from '@/services/storage';
import { log } from '@/services/logger';
import { parsePluginRule } from '@/collector/models/plugin-rule';
import { kazumiRuleLinkToJson } from '@/services/source-rule-import';
import { parseRuleInput } from '@/services/rules';
import { requestSourceRulesRepoResource } from '@/collector/http/source-rules-repo-client';

let mockBeforeRemove:
  | ((event: { preventDefault: () => void }) => void)
  | undefined;
const mockNav = {
  addListener: jest.fn((_event, listener) => {
    mockBeforeRemove = listener;
    return () => {
      mockBeforeRemove = undefined;
    };
  }),
};
jest.mock('@react-navigation/native', () => ({ useNavigation: () => mockNav }));
jest.mock('@/components/SourceRuleInputField', () => ({
  SourceRuleInputField: ({ value, onChange, errorText, enabled }: any) => {
    const { View, TextInput, Text } = require('react-native');
    return (
      <View>
        <TextInput
          accessibilityLabel="规则内容"
          value={value}
          onChangeText={onChange}
          editable={enabled}
        />
        {errorText ? <Text>{errorText}</Text> : null}
      </View>
    );
  },
}));
jest.mock('@/components/SourceRuleDialog', () => ({
  SourceRuleDialog: ({ visible = true, children, actions, onClose }: any) => {
    const { View, Pressable } = require('react-native');
    if (!visible) return null;
    return (
      <View>
        {children}
        {actions.map((a: any, i: number) => (
          <Pressable
            key={i}
            accessibilityLabel={a.label}
            onPress={a.onPress}
            disabled={a.disabled || a.busy}
          />
        ))}
        <Pressable accessibilityLabel="system-back" onPress={onClose} />
      </View>
    );
  },
}));
jest.mock('@/components/FlutterText', () => ({
  FlutterText: require('react-native').Text,
}));
jest.mock('@/components/MaterialUi', () => ({
  TreeDialog: ({ children, actions, onClose }: any) => {
    const { View, Pressable } = require('react-native');
    return (
      <View>
        {children}
        {actions}
        <Pressable accessibilityLabel="system-back" onPress={onClose} />
      </View>
    );
  },
  MaterialButton: ({ label, onPress, disabled, busy }: any) => {
    const { Pressable } = require('react-native');
    return (
      <Pressable
        accessibilityLabel={label}
        onPress={onPress}
        disabled={disabled || busy}
      />
    );
  },
}));
jest.mock('@htyf-mp/js-sdk', () => ({
  __esModule: true,
  default: { setClipboardString: jest.fn() },
}));
jest.mock('@/services/document-picker', () => ({
  pickRuleDocument: jest.fn(),
  pickScriptDirectory: jest.fn(),
}));
jest.mock('@/collector/http/source-rules-repo-client', () => ({ requestSourceRulesRepoResource: jest.fn() }));
jest.mock('@/services/source-toast', () => ({ showSourceMessage: jest.fn() }));
jest.mock('@/services/logger', () => ({ log: jest.fn() }));
const input = '[{"name":"A"},{"name":"a","version":"2"},false,{"name":"B"}]';
const mockDismiss = jest.fn();
let view: Renderer.ReactTestRenderer | undefined;
const flush = async () => {
  for (let i = 0; i < 12; i++) await Promise.resolve();
};
const node = (label: string) =>
  view!.root.findAll(
    n =>
      n.props.accessibilityLabel === label &&
      typeof n.props.onPress === 'function',
  )[0];
async function press(label: string) {
  await Renderer.act(async () => {
    node(label).props.onPress();
    await flush();
  });
}
async function mount(text: string) {
  await Renderer.act(async () => {
    view = Renderer.create(
      <RuleImportDialog initialValue={text} onDismiss={mockDismiss} />,
    );
  });
}
beforeEach(() => {
  jest.clearAllMocks();
  usePluginStore.setState({ installedRules: [], activeRule: null });
});
afterEach(() => {
  Renderer.act(() => view?.unmount());
  view = undefined;
  jest.restoreAllMocks();
});

it('file cancellation is silent and empty file arrays have the Source file-specific message', async () => {
  jest
    .mocked(pickRuleDocument)
    .mockResolvedValueOnce(null)
    .mockResolvedValueOnce({ name:'rules.json', text:'[]' });
  await importRuleFileWithFeedback();
  expect(showSourceMessage).not.toHaveBeenCalled();
  await importRuleFileWithFeedback();
  expect(showSourceMessage).toHaveBeenCalledWith('文件中没有可导入的规则');
  expect(usePluginStore.getState().installedRules).toEqual([]);
});
it('lets the user select an entry from a rule folder and does not save on cancellation', async () => {
  const snapshot = {entries:['a.js','b.js'],files:[{path:'a.js',base64:'e30='},{path:'b.js',base64:'ZXhwb3J0IGRlZmF1bHQge307'}]};
  jest.mocked(pickScriptDirectory).mockResolvedValue(snapshot);
  const choose = jest.fn().mockResolvedValueOnce(undefined).mockResolvedValueOnce('b.js');
  await importRuleDirectoryWithFeedback(choose);
  expect(usePluginStore.getState().installedRules).toEqual([]);
  await importRuleDirectoryWithFeedback(choose);
  expect(choose).toHaveBeenCalledWith(['a.js','b.js']);
  expect(usePluginStore.getState().installedRules[0]).toMatchObject({name:'b',scriptSource:{localBundle:{entry:'b.js',files:snapshot.files}}});
});
it('file import uses actual parser and queued persistence, reporting duplicate/failure counts', async () => {
  jest.mocked(pickRuleDocument).mockResolvedValueOnce({ name:'rules.json', text:input });
  await importRuleFileWithFeedback();
  expect(usePluginStore.getState().installedRules.map(r => r.name)).toEqual([
    'a',
    'B',
  ]);
  expect(showSourceMessage).toHaveBeenCalledTimes(1);
  expect(showSourceMessage).toHaveBeenCalledWith(
    '已导入 2 条规则，跳过重复 1 条，失败 1 条',
  );
});
it('file picker and durable write failures log and show the dedicated prefix while retaining installed rules', async () => {
  jest
    .mocked(pickRuleDocument)
    .mockRejectedValueOnce(new Error('read'))
    .mockResolvedValueOnce({ name:'rules.json', text:input });
  await importRuleFileWithFeedback();
  expect(showSourceMessage).toHaveBeenLastCalledWith(
    '导入规则文件失败：Error: read',
  );
  const set = jest.spyOn(storage, 'set').mockImplementationOnce(() => {
    throw Error('disk');
  });
  await importRuleFileWithFeedback();
  expect(showSourceMessage).toHaveBeenLastCalledWith(
    '导入规则文件失败：Error: disk',
  );
  expect(log).toHaveBeenLastCalledWith(
    'Plugin: failed to import rules from file: Error: disk',
    'error',
  );
  expect(usePluginStore.getState().installedRules).toEqual([]);
  set.mockRestore();
});
it('imports a named JavaScript rule through the ordinary file entry and retains its code', async () => {
  jest.mocked(pickRuleDocument).mockResolvedValueOnce({ name:'央视-dr3.js', text:'export default {search(){}};\n' });
  await importRuleFileWithFeedback();
  expect(usePluginStore.getState().installedRules[0]).toMatchObject({
    name:'央视-dr3', scriptSource:{ format:'drpy3', code:'export default {search(){}};\n' },
  });
  expect(showSourceMessage).toHaveBeenCalledWith('已导入 1 条规则，跳过重复 0 条，失败 0 条');
});
it('imports a JavaScript rule from a pasted URL including query parameters', async () => {
  const url = 'https://rules.example/%E5%A4%AE%E8%A7%86.js?rev=1';
  const finalUrl = 'https://cdn.example/dir/source.js';
  jest.mocked(requestSourceRulesRepoResource).mockResolvedValueOnce({text:'export default {search(){}};', url:finalUrl});
  await mount(url);
  await press('导入规则');
  expect(requestSourceRulesRepoResource).toHaveBeenCalledWith(url, expect.any(AbortSignal));
  expect(usePluginStore.getState().installedRules[0]).toMatchObject({
    name:'央视', scriptSource:{ format:'drpy3', code:'export default {search(){}};', sourceUrl:finalUrl },
  });
  expect(mockDismiss).toHaveBeenCalledTimes(1);
});
it('keeps a JavaScript URL draft and allows retry after a download failure', async () => {
  const url = 'https://rules.example/test.js';
  jest.mocked(requestSourceRulesRepoResource).mockRejectedValueOnce(Error('network')).mockResolvedValueOnce({text:'export default {};', url});
  await mount(url);
  await press('导入规则');
  expect(view!.root.findByType(TextInput).props.value).toBe(url);
  expect(JSON.stringify(view!.toJSON())).toContain('规则下载失败');
  expect(usePluginStore.getState().installedRules).toEqual([]);
  await press('导入规则');
  expect(usePluginStore.getState().installedRules[0].name).toBe('test');
});
it('explains an HTML response and retains the pasted link for retry', async () => {
  const url='https://rules.example/test.js';
  jest.mocked(requestSourceRulesRepoResource).mockResolvedValueOnce({text:'<!DOCTYPE html><html></html>',url});
  await mount(url);
  await press('导入规则');
  expect(view!.root.findByType(TextInput).props.value).toBe(url);
  expect(JSON.stringify(view!.toJSON())).toContain('HTML');
  expect(usePluginStore.getState().installedRules).toEqual([]);
  expect(mockDismiss).not.toHaveBeenCalled();
});
it('blocks duplicate imports while downloading and aborts without saving if the dialog unmounts', async () => {
  let resolve!: (value:{text:string;url:string}) => void;
  jest.mocked(requestSourceRulesRepoResource).mockImplementationOnce(() => new Promise(r => { resolve = r; }));
  await mount('https://rules.example/test.mjs');
  const click = node('导入规则').props.onPress;
  await Renderer.act(async () => { click(); click(); await flush(); });
  expect(requestSourceRulesRepoResource).toHaveBeenCalledTimes(1);
  expect(view!.root.findByType(TextInput).props.editable).toBe(false);
  const signal = jest.mocked(requestSourceRulesRepoResource).mock.calls[0][1]!;
  Renderer.act(() => { view!.unmount(); view = undefined; });
  expect(signal.aborted).toBe(true);
  await Renderer.act(async () => { resolve({text:'export default {};',url:'https://rules.example/test.mjs'}); await flush(); });
  expect(usePluginStore.getState().installedRules).toEqual([]);
  expect(mockDismiss).not.toHaveBeenCalled();
  expect(showSourceMessage).not.toHaveBeenCalled();
});
it('clipboard parse rejection stays inline and never starts saving or global feedback', async () => {
  await mount('[]');
  await press('导入规则');
  expect(JSON.stringify(view!.toJSON())).toContain(
    '没有识别到规则，请粘贴规则链接或 JSON。',
  );
  expect(view!.root.findByType(TextInput).props.editable).toBe(true);
  expect(showSourceMessage).not.toHaveBeenCalled();
  expect(mockDismiss).not.toHaveBeenCalled();
});
it('clipboard save blocks duplicate requests, text editing, dialog Back and route Back until durable success', async () => {
  let resolve!: () => void;
  const save = jest
    .spyOn(sourcePluginController, 'updatePlugins')
    .mockImplementation(
      () =>
        new Promise(r => {
          resolve = r;
        }),
    );
  await mount(input);
  const oldPress = node('导入规则').props.onPress;
  await Renderer.act(async () => {
    oldPress();
    oldPress();
    await flush();
  });
  expect(save).toHaveBeenCalledTimes(1);
  expect(view!.root.findByType(TextInput).props.editable).toBe(false);
  expect(node('取消').props.disabled).toBe(true);
  await press('system-back');
  expect(mockDismiss).not.toHaveBeenCalled();
  const preventDefault = jest.fn();
  mockBeforeRemove?.({ preventDefault });
  expect(preventDefault).toHaveBeenCalledTimes(1);
  await Renderer.act(async () => {
    resolve();
    await flush();
  });
  expect(mockDismiss).toHaveBeenCalledTimes(1);
  expect(showSourceMessage).toHaveBeenCalledWith(
    '已导入 2 条规则，跳过重复 1 条，失败 1 条',
  );
});
it('clipboard durable failure retains the draft, has only the fixed inline error, and can retry the actual repository', async () => {
  await mount(input);
  const set = jest.spyOn(storage, 'set').mockImplementationOnce(() => {
    throw Error('disk');
  });
  await press('导入规则');
  set.mockRestore();
  expect(view!.root.findByType(TextInput).props.value).toBe(input);
  expect(JSON.stringify(view!.toJSON())).toContain(
    '保存失败，内容已保留，请重试。',
  );
  expect(showSourceMessage).not.toHaveBeenCalled();
  expect(mockDismiss).not.toHaveBeenCalled();
  expect(usePluginStore.getState().installedRules).toEqual([]);
  await press('导入规则');
  expect(usePluginStore.getState().installedRules.map(r => r.name)).toEqual([
    'a',
    'B',
  ]);
  expect(mockDismiss).toHaveBeenCalledTimes(1);
  expect(showSourceMessage).toHaveBeenCalledTimes(1);
});
it('clipboard outcome is suppressed if its dialog is unmounted while the controller finishes', async () => {
  let resolve!: () => void;
  jest.spyOn(sourcePluginController, 'updatePlugins').mockImplementation(
    () =>
      new Promise(r => {
        resolve = r;
      }),
  );
  await mount(input);
  await press('导入规则');
  Renderer.act(() => {
    view!.unmount();
    view = undefined;
  });
  await Renderer.act(async () => {
    resolve();
    await flush();
  });
  expect(mockDismiss).not.toHaveBeenCalled();
  expect(showSourceMessage).not.toHaveBeenCalled();
});
it('share copies the canonical Source link, dismissing only after success, with exact retry feedback on failure', async () => {
  const copy = jest
    .spyOn(Clipboard, 'setString')
    .mockImplementationOnce(() => { throw Error('clipboard'); })
    .mockImplementationOnce(() => undefined);
  await Renderer.act(async () => {
    view = Renderer.create(
      <RuleShareDialog
        rule={parsePluginRule({ name: 'share' })}
        onDismiss={mockDismiss}
      />,
    );
  });
  await press('复制链接');
  expect(mockDismiss).not.toHaveBeenCalled();
  expect(showSourceMessage).toHaveBeenLastCalledWith('复制失败，请重试');
  await press('复制链接');
  expect(mockDismiss).toHaveBeenCalledTimes(1);
  expect(showSourceMessage).toHaveBeenLastCalledWith('规则链接已复制');
  expect(JSON.parse(kazumiRuleLinkToJson(copy.mock.calls[1][0])).name).toBe(
    'share',
  );
});
it('shares an importable rule through the native clipboard without the host SDK', async () => {
  await Renderer.act(async () => {
    view = Renderer.create(<RuleShareDialog rule={parsePluginRule({ name: 'native-share' })} onDismiss={mockDismiss} />);
  });
  await press('复制链接');
  expect(Clipboard.setString).toHaveBeenCalledTimes(1);
  expect(JSON.parse(kazumiRuleLinkToJson(jest.mocked(Clipboard.setString).mock.calls[0][0])).name).toBe('native-share');
  expect(jssdk.setClipboardString).not.toHaveBeenCalled();
});
it('shares script source without converting it into an unusable JSON rule', async () => {
  const rule = { ...parsePluginRule({ name:'脚本源' }), scriptSource:{ format:'drpy3' as const, code:'// 测试\nexport default {};' } };
  await Renderer.act(async () => { view = Renderer.create(<RuleShareDialog rule={rule} onDismiss={mockDismiss} />); });
  await press('复制链接');
  const link = jest.mocked(Clipboard.setString).mock.calls[0][0];
  expect(parseRuleInput(link).rules[0]).toMatchObject({ name:'脚本源', scriptSource:rule.scriptSource });
});
it('share completion after its dialog is removed has no feedback or dismiss callback', async () => {
  let resolve!: (value: void) => void;
  jest.spyOn(Clipboard, 'setString').mockImplementation(
    () =>
      new Promise(r => {
        resolve = r;
      }),
  );
  await Renderer.act(async () => {
    view = Renderer.create(
      <RuleShareDialog
        rule={parsePluginRule({ name: 'share' })}
        onDismiss={mockDismiss}
      />,
    );
  });
  await press('复制链接');
  Renderer.act(() => {
    view!.unmount();
    view = undefined;
  });
  await Renderer.act(async () => {
    resolve();
    await flush();
  });
  expect(showSourceMessage).not.toHaveBeenCalled();
  expect(mockDismiss).not.toHaveBeenCalled();
});
