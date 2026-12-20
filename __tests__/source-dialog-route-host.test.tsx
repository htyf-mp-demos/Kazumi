import React, { useEffect, useState } from 'react';
import Renderer from 'react-test-renderer';
import { StyleSheet, Text as MockText } from 'react-native';
import { withTiming } from 'react-native-reanimated';
import { SourceDialogRouteHost } from '@/components/SourceDialogRouteHost';
import { SourceRuleDialog } from '@/components/SourceRuleDialog';
import {
  SourceDialogHandle,
  sourceDialogRoutes,
} from '@/services/source-dialog-routes';
import {
  sourceDialogContentOpacity,
  sourceDialogBarrierAlpha,
} from '@/utils/source-dialog-transition';
import {
  showRuleAddDialog,
  showRuleImportDialog,
  showRuleShareDialog,
  confirmRuleDeletion,
} from '@/components/SourceRuleDialogs';
import { sourcePluginController } from '@/stores/plugin-catalog-store';
import { parsePluginRule } from '@/collector/models/plugin-rule';
import { showSourceMessage } from '@/services/source-toast';
import Clipboard from '@react-native-clipboard/clipboard';
jest.mock('react-native-reanimated', () => ({
  ...require('../test-support/image-field-native-mock.cjs'),
  runOnJS: (f: Function) => f,
}));
jest.mock('@/hooks/useReducedMotion', () => ({
  useReducedMotion: () => false,
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, left: 0, right: 0, bottom: 0 }),
}));
jest.mock('@/components/AppIcon', () => ({ AppIcon: () => null }));
jest.mock('@/components/FlutterLoadingIndicator', () => ({
  FlutterLoadingIndicator: () => null,
}));
jest.mock('@/components/FlutterText', () => ({ FlutterText: MockText }));
jest.mock('@/services/source-rule-dialog-text', () => ({
  measureRuleDialogText: () => undefined,
}));
jest.mock('@/services/source-rule-field-text', () => ({
  measureRuleFieldText: () => undefined,
}));
jest.mock('@/services/source-toast', () => ({ showSourceMessage: jest.fn() }));
jest.mock('@htyf-mp/js-sdk', () => ({
  __esModule: true,
  default: { setClipboardString: jest.fn() },
}));
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => {
    throw new Error(
      'Root route must not depend on the initiating page navigation context',
    );
  },
}));
jest.mock('@/components/SourceRuleInputField', () => ({
  SourceRuleInputField: ({ value, onChange, enabled, errorText }: any) => {
    const { TextInput, View, Text } = require('react-native');
    return (
      <View>
        <TextInput
          testID="root-rule-input"
          value={value}
          onChangeText={onChange}
          editable={enabled}
        />
        {errorText ? <Text>{errorText}</Text> : null}
      </View>
    );
  },
}));
let view: Renderer.ReactTestRenderer | undefined;
const disposed = jest.fn();
const pending: ((done?: boolean) => void)[] = [];
function Content() {
  const [count, setCount] = useState(0);
  useEffect(() => () => disposed(), []);
  return (
    <MockText testID="route-content" onPress={() => setCount(n => n + 1)}>
      {count}
    </MockText>
  );
}
const get = (id: string) => view!.root.findAllByProps({ testID: id })[0];
function sample(id: string) {
  return view!.root
    .findAllByProps({ testID: id })
    .map(n => StyleSheet.flatten(n.props.style))
    .find(s => s?.sample)!
    .sample();
}
beforeEach(() => {
  jest.clearAllMocks();
  pending.length = 0;
  jest.mocked(withTiming).mockImplementation((target, _config, done) => {
    if (done) {
      pending.push(done);
      return target === 1 ? 0.4 : 0;
    }
    return target;
  });
});
afterEach(async () => {
  await Renderer.act(async () => view?.unmount());
  view = undefined;
  while (sourceDialogRoutes.current) sourceDialogRoutes.back();
  for (const entry of sourceDialogRoutes.getSnapshot())
    sourceDialogRoutes.complete(entry.id, entry.revision);
  jest.restoreAllMocks();
});
it('retains mounted local state after the initiating page unmounts, resolves before exit, and disposes on animation completion', async () => {
  const handle = new SourceDialogHandle<string>();
  let result!: Promise<string | undefined>;
  function Initiator() {
    useEffect(() => {
      result = sourceDialogRoutes.show(() => <Content />, handle);
    }, []);
    return null;
  }
  function Scene({ page }: { page: boolean }) {
    return (
      <>
        {page ? <Initiator /> : null}
        <SourceDialogRouteHost />
      </>
    );
  }
  await Renderer.act(async () => {
    view = Renderer.create(<Scene page />);
  });
  await Renderer.act(async () => get('route-content').props.onPress());
  await Renderer.act(async () => view!.update(<Scene page={false} />));
  expect(get('route-content').props.children).toBe(1);
  expect(disposed).not.toHaveBeenCalled();
  await Renderer.act(async () => handle.dismiss('next page'));
  expect(await result).toBe('next page');
  expect(sourceDialogRoutes.getSnapshot()[0].phase).toBe('reverse');
  const entry = sourceDialogRoutes.getSnapshot()[0];
  expect(get(`source-dialog-route-${entry.id}`).props.pointerEvents).toBe(
    'none',
  );
  expect(get('route-content')).toBeTruthy();
  expect(get('route-content').props.children).toBe(1);
  await Renderer.act(async () =>
    sourceDialogRoutes.complete(entry.id, entry.revision),
  );
  expect(view!.root.findAllByProps({ testID: 'route-content' })).toHaveLength(
    0,
  );
});
it('runs proportional150ms reverse and ignores a cancelled forward callback', async () => {
  const handle = new SourceDialogHandle();
  await Renderer.act(async () => {
    view = Renderer.create(<SourceDialogRouteHost />);
    void sourceDialogRoutes.show(() => <Content />, handle);
  });
  expect(jest.mocked(withTiming).mock.calls[0][1]?.duration).toBe(150);
  await Renderer.act(async () => handle.dismiss());
  expect(jest.mocked(withTiming).mock.calls.at(-1)?.[1]?.duration).toBe(60);
  await Renderer.act(async () => pending[0](true));
  expect(sourceDialogRoutes.getSnapshot()[0].phase).toBe('reverse');
  expect(disposed).not.toHaveBeenCalled();
  await Renderer.act(async () => pending[1](true));
  expect(sourceDialogRoutes.getSnapshot()).toEqual([]);
  expect(disposed).toHaveBeenCalledTimes(1);
});

it('retirement retains local state and the same forward clock until replacement scene disposal', async () => {
  const handle = new SourceDialogHandle();
  let result!: Promise<void | undefined>;
  await Renderer.act(async () => {
    view = Renderer.create(<SourceDialogRouteHost />);
    result = sourceDialogRoutes.show(() => <Content />, handle);
  });
  const entry = sourceDialogRoutes.getSnapshot()[0];
  const dispose = sourceDialogRoutes.navigationMounted(entry.id);
  await Renderer.act(async () => get('route-content').props.onPress());
  const clocks = jest.mocked(withTiming).mock.calls.length;
  await Renderer.act(async () =>
    sourceDialogRoutes.navigationRetired(entry.id, 'new-page'),
  );
  await result;
  expect(get('route-content').props.children).toBe(1);
  expect(disposed).not.toHaveBeenCalled();
  expect(get(`source-dialog-route-${entry.id}`).props.pointerEvents).toBe(
    'none',
  );
  expect(jest.mocked(withTiming).mock.calls).toHaveLength(clocks);
  await Renderer.act(async () => pending[0](true));
  expect(sourceDialogRoutes.getSnapshot()[0]).toMatchObject({
    phase: 'completed',
    revision: 0,
    retiringTo: 'new-page',
  });
  expect(get('route-content').props.children).toBe(1);
  expect(jest.mocked(withTiming).mock.calls).toHaveLength(clocks);
  await Renderer.act(async () => dispose());
  expect(disposed).toHaveBeenCalledTimes(1);
  expect(sourceDialogRoutes.getSnapshot()).toEqual([]);
});
it('paints content easeOut and barrier ease separately inside the root route and stacks a new route above the exiting one', async () => {
  const first = new SourceDialogHandle(),
    second = new SourceDialogHandle();
  await Renderer.act(async () => {
    view = Renderer.create(<SourceDialogRouteHost />);
    void sourceDialogRoutes.show(
      () => (
        <SourceRuleDialog
          title="first"
          icon="share"
          actions={[]}
          onClose={() => first.dismiss()}
        />
      ),
      first,
    );
  });
  expect(sample('source-rule-dialog-surface').opacity).toBe(
    sourceDialogContentOpacity(0.4),
  );
  expect(sample('source-rule-dialog-barrier-paint').backgroundColor).toBe(
    `#000000${sourceDialogBarrierAlpha(0.4).toString(16).padStart(2, '0')}`,
  );
  await Renderer.act(async () => {
    first.dismiss();
    void sourceDialogRoutes.show(() => <Content />, second);
  });
  const entries = sourceDialogRoutes.getSnapshot();
  expect(entries).toHaveLength(2);
  expect(get(`source-dialog-route-${entries[0].id}`).props.pointerEvents).toBe(
    'none',
  );
  expect(get(`source-dialog-route-${entries[1].id}`).props.pointerEvents).toBe(
    'auto',
  );
  expect(sourceDialogRoutes.current?.id).toBe(entries[1].id);
});

it('binds add and delete result futures to retained root dialogs with their original choices and minimum button size', async () => {
  let add!: ReturnType<typeof showRuleAddDialog>;
  await Renderer.act(async () => {
    view = Renderer.create(<SourceDialogRouteHost />);
    add = showRuleAddDialog();
  });
  await Renderer.act(async () => get('rule-option-file').props.onPress());
  expect(await add).toBe('file');
  expect(sourceDialogRoutes.getSnapshot()[0].phase).toBe('reverse');
  let deletion!: ReturnType<typeof confirmRuleDeletion>;
  await Renderer.act(async () => {
    deletion = confirmRuleDeletion(new Set(['A', 'B', 'C', 'D', 'E', 'F']));
  });
  expect(
    view!.root.findAll(n => n.props.children === 'A、B、C、D、E 等').length,
  ).toBeGreaterThan(0);
  const button = get('rule-dialog-button-删除');
  expect(StyleSheet.flatten(button.props.style)).toMatchObject({
    width: 88,
    height: 48,
  });
  await Renderer.act(async () => button.props.onPress());
  expect(await deletion).toBe(true);
  expect(sourceDialogRoutes.getSnapshot()).toHaveLength(2);
  expect(
    sourceDialogRoutes.getSnapshot().every(e => e.phase === 'reverse'),
  ).toBe(true);
});

it('keeps import state and saving Back guard in the root until exit, without a page navigation context', async () => {
  let saved!: () => void;
  const save = jest
    .spyOn(sourcePluginController, 'updatePlugins')
    .mockImplementation(
      () =>
        new Promise<void>(resolve => {
          saved = resolve;
        }),
    );
  let result!: ReturnType<typeof showRuleImportDialog>;
  await Renderer.act(async () => {
    view = Renderer.create(<SourceDialogRouteHost />);
    result = showRuleImportDialog('[{"name":"A"}]');
  });
  await Renderer.act(async () =>
    get('rule-dialog-button-导入规则').props.onPress(),
  );
  expect(save).toHaveBeenCalledTimes(1);
  expect(get('root-rule-input').props.editable).toBe(false);
  await Renderer.act(async () => {
    expect(sourceDialogRoutes.back()).toBe(true);
  });
  expect(sourceDialogRoutes.current).toBeDefined();
  await Renderer.act(async () => saved());
  await result;
  expect(sourceDialogRoutes.current).toBeUndefined();
  expect(get('root-rule-input').props.value).toBe('[{"name":"A"}]');
  expect(sourceDialogRoutes.getSnapshot()[0].phase).toBe('reverse');
  expect(showSourceMessage).toHaveBeenCalledWith(
    '已导入 1 条规则，跳过重复 0 条，失败 0 条',
  );
  const entry = sourceDialogRoutes.getSnapshot()[0];
  await Renderer.act(async () =>
    sourceDialogRoutes.complete(entry.id, entry.revision),
  );
  expect(view!.root.findAllByProps({ testID: 'root-rule-input' })).toHaveLength(
    0,
  );
});

it('keeps canonical share copy and feedback attached to its root route through pop completion', async () => {
  jest.mocked(Clipboard.setString).mockImplementation(() => undefined);
  let result!: ReturnType<typeof showRuleShareDialog>;
  await Renderer.act(async () => {
    view = Renderer.create(<SourceDialogRouteHost />);
    result = showRuleShareDialog(
      parsePluginRule({ name: '分享A', baseURL: 'https://example.test' }),
    );
  });
  await Renderer.act(async () =>
    get('rule-dialog-button-复制链接').props.onPress(),
  );
  await result;
  expect(Clipboard.setString).toHaveBeenCalledWith(
    expect.stringMatching(/^kazumi:\/\//),
  );
  expect(showSourceMessage).toHaveBeenCalledWith('规则链接已复制');
  expect(sourceDialogRoutes.getSnapshot()[0].phase).toBe('reverse');
});

it('ignores a barrier press delivered after another dialog covers its route', async () => {
  const first = new SourceDialogHandle();
  const onClose = jest.fn(() => first.dismiss());
  await Renderer.act(async () => {
    sourceDialogRoutes.show(
      () => <SourceRuleDialog title="First" actions={[]} onClose={onClose} />,
      first,
    );
    view = Renderer.create(<SourceDialogRouteHost />);
  });
  const pendingPress = get('source-rule-dialog-barrier').props.onPress;
  await Renderer.act(async () => {
    sourceDialogRoutes.show(() => <Content />);
    pendingPress();
  });
  expect(onClose).not.toHaveBeenCalled();
  expect(get('source-rule-dialog-root').props.accessibilityViewIsModal).toBe(false);
  expect(get('source-rule-dialog-barrier').props.accessible).toBe(false);
  await Renderer.act(async () => { sourceDialogRoutes.back(); });
  await Renderer.act(async () => get('source-rule-dialog-barrier').props.onPress());
  expect(onClose).toHaveBeenCalledTimes(1);
  await Renderer.act(async () => pendingPress());
  expect(onClose).toHaveBeenCalledTimes(1);
});

it('ignores action presses delivered while a dialog is covered or reversing', async () => {
  const first = new SourceDialogHandle();
  const action = jest.fn();
  await Renderer.act(async () => {
    sourceDialogRoutes.show(() => (
      <SourceRuleDialog title="First" onClose={() => first.dismiss()}
        actions={[{ label: '确认', kind: 'filled', onPress: action }]} />
    ), first);
    view = Renderer.create(<SourceDialogRouteHost />);
  });
  const pending = get('rule-dialog-button-确认').props.onPress;
  await Renderer.act(async () => {
    sourceDialogRoutes.show(() => <Content />);
    pending();
  });
  expect(action).not.toHaveBeenCalled();
  await Renderer.act(async () => { sourceDialogRoutes.back(); });
  await Renderer.act(async () => get('rule-dialog-button-确认').props.onPress());
  expect(action).toHaveBeenCalledTimes(1);
  await Renderer.act(async () => {
    first.dismiss();
    pending();
  });
  expect(action).toHaveBeenCalledTimes(1);
});

it('routes accessibility escape like Back while preserving the dialog close guard', async () => {
  const handle = new SourceDialogHandle();
  let saving = true;
  const onClose = jest.fn(() => {
    if (!saving) handle.dismiss();
  });
  await Renderer.act(async () => {
    sourceDialogRoutes.show(
      () => (
        <SourceRuleDialog
          title="Import"
          actions={[]}
          maskDismiss={false}
          onClose={onClose}
        />
      ),
      handle,
    );
    view = Renderer.create(<SourceDialogRouteHost />);
  });
  expect(get('source-rule-dialog-barrier').props.onPress).toBeUndefined();
  const escape = get('source-rule-dialog-root').props.onAccessibilityEscape;
  await Renderer.act(async () => { escape(); });
  expect(handle.isActive).toBe(true);
  saving = false;
  await Renderer.act(async () => { escape(); });
  expect(handle.isActive).toBe(false);
  await Renderer.act(async () => { escape(); });
  expect(onClose).toHaveBeenCalledTimes(2);
});
