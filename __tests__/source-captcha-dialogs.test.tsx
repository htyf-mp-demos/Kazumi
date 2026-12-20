import React from 'react';
import Renderer from 'react-test-renderer';
import {
  BackHandler,
  Dimensions,
  StyleSheet,
  View as MockView,
} from 'react-native';
import {
  SourceCaptchaDialog,
  SourceAutomatedVerifyDialog,
  SourceVerificationCompleteDialog,
} from '@/components/SourceCaptchaDialogs';
import { SourceRuleDialog } from '@/components/SourceRuleDialog';
import { SourceOutlinedField } from '@/components/SourceOutlinedField';
import { SourceCaptchaVerificationService } from '@/collector/captcha/source-captcha-service';
import { decodeSourceCaptchaImage } from '@/services/source-captcha-image-decoder';
jest.mock('react-native-reanimated', () => ({
  ...require('../test-support/image-field-native-mock.cjs'),
  runOnJS: (fn: Function) => fn,
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('@/hooks/useReducedMotion', () => ({
  useReducedMotion: () => false,
}));
jest.mock('@/components/FlutterText', () => ({
  FlutterText: require('react-native').Text,
}));
jest.mock('@/components/FlutterLabel', () => ({
  FlutterLabel: require('react-native').Text,
}));
jest.mock('@/components/FlutterLoadingIndicator', () => ({
  FlutterLoadingIndicator: (p: any) => (
    <MockView testID="mock-captcha-spinner" {...p} />
  ),
}));
jest.mock('@/components/SourceOutlinedField', () => ({
  SourceOutlinedField: (p: any) => <MockView {...p} />,
}));
jest.mock('@/components/PageOverlay', () => ({
  PageOverlay: (p: any) => p.children,
}));
jest.mock('@/services/source-rule-dialog-text', () => ({
  measureRuleDialogText: (
    text: string,
    _w: number,
    size: number,
    height: number,
  ) => ({ width: (text.length * size) / 2, height }),
}));
jest.mock('@/services/source-captcha-image-decoder', () => ({
  decodeSourceCaptchaImage: jest.fn(),
}));
let tree: Renderer.ReactTestRenderer | undefined;
beforeEach(() => {
  jest.useFakeTimers();
  Dimensions.set({
    window: { width: 1000, height: 900, fontScale: 1, scale: 2 },
  });
});
afterEach(async () => {
  await Renderer.act(async () => tree?.unmount());
  tree = undefined;
  jest.useRealTimers();
  jest.restoreAllMocks();
});
const get = (id: string) => tree!.root.findAllByProps({ testID: id })[0];
it('uses the Source420maximum verification frame with left title/provider row,72spinner and16x16action padding', async () => {
  await Renderer.act(async () => {
    tree = Renderer.create(
      <SourceAutomatedVerifyDialog name="fixture" onClose={jest.fn()} />,
    );
  });
  expect(
    StyleSheet.flatten(get('source-rule-dialog-surface').props.style),
  ).toMatchObject({ width: 420, borderRadius: 28 });
  expect(
    StyleSheet.flatten(get('source-rule-dialog-actions').props.style),
  ).toMatchObject({ paddingTop: 16, paddingBottom: 16, height: 80 });
  expect(
    tree!.root.findAllByProps({ testID: 'source-rule-dialog-icon' }),
  ).toHaveLength(0);
  expect(get('mock-captcha-spinner').props.size).toBe(72);
  expect(tree!.root.findByType(SourceRuleDialog).props).toMatchObject({
    variant: 'verify',
    pluginName: 'fixture',
    maskDismiss: true,
  });
});
it('blocks completion Back/mask and runs the Source3second completion timer exactly once', async () => {
  const back = jest.spyOn(BackHandler, 'addEventListener'),
    complete = jest.fn();
  await Renderer.act(async () => {
    tree = Renderer.create(
      <SourceVerificationCompleteDialog name="fixture" onComplete={complete} />,
    );
  });
  expect(tree!.root.findByType(SourceRuleDialog).props.maskDismiss).toBe(false);
  const listener = back.mock.calls.find(
    ([name]) => name === 'hardwareBackPress',
  )![1];
  expect(listener({ type: 'hardwareBackPress', timeStamp: 0 })).toBe(true);
  expect(complete).not.toHaveBeenCalled();
  await Renderer.act(async () => {
    await jest.advanceTimersByTimeAsync(2999);
  });
  expect(complete).not.toHaveBeenCalled();
  await Renderer.act(async () => {
    await jest.advanceTimersByTimeAsync(1);
  });
  expect(complete).toHaveBeenCalledTimes(1);
});
it('binds image readiness, always-floating unfilled input, validation error, accepted busy state and disabled reload', async () => {
  let image!: (value: string) => void;
  const service = new SourceCaptchaVerificationService({
    controller: () => {
      throw Error('not used');
    },
    saveCookies: () => {},
  });
  jest.spyOn(service, 'subscribeImage').mockImplementation(fn => {
    image = fn;
    return () => {};
  });
  jest
    .mocked(decodeSourceCaptchaImage)
    .mockResolvedValue({
      uri: 'data:image/png;base64,x',
      width: 100,
      height: 40,
    });
  const reload = jest.fn(async () => {}),
    submit = jest.fn(async (_value: string) => {});
  await Renderer.act(async () => {
    tree = Renderer.create(
      <SourceCaptchaDialog
        name="fixture"
        service={service}
        reload={reload}
        submit={submit}
        onClose={jest.fn()}
      />,
    );
  });
  expect(tree!.root.findByType(SourceRuleDialog).props.actions[1].disabled).toBe(
    true,
  );
  expect(
    StyleSheet.flatten(get('source-rule-dialog-content').props.style).paddingTop,
  ).toBe(20);
  await Renderer.act(async () => image('image'));
  expect(tree!.root.findByType(SourceOutlinedField).props).toMatchObject({
    floatingAlways: true,
    filled: false,
    radius: 12,
    errorMaxLines: 2,
    enabled: true,
  });
  await Renderer.act(async () =>
    tree!.root.findByType(SourceRuleDialog).props.actions[1].onPress(),
  );
  expect(tree!.root.findByType(SourceOutlinedField).props.errorText).toBe(
    '请输入图片中的字符',
  );
  await Renderer.act(async () =>
    tree!.root.findByType(SourceOutlinedField).props.onChange(' code '),
  );
  await Renderer.act(async () =>
    tree!.root.findByType(SourceRuleDialog).props.actions[1].onPress(),
  );
  expect(submit).toHaveBeenCalledWith('code');
  expect(
    tree!.root.findByType(SourceRuleDialog).props.actions[1],
  ).toMatchObject({ label: '验证中…', disabled: true });
  expect(tree!.root.findByType(SourceOutlinedField).props.enabled).toBe(false);
  service.dispose();
});
it('joins the initial image load during StrictMode effect replay without creating a second platform initialization', async () => {
  const service = new SourceCaptchaVerificationService({
      controller: () => {
        throw Error('not used');
      },
      saveCookies: () => {},
    }),
    reload = jest.fn(async () => {});
  await Renderer.act(async () => {
    tree = Renderer.create(
      <React.StrictMode>
        <SourceCaptchaDialog
          name="fixture"
          service={service}
          reload={reload}
          submit={async () => {}}
          onClose={jest.fn()}
        />
      </React.StrictMode>,
    );
  });
  expect(reload).toHaveBeenCalledTimes(1);
  service.dispose();
});
