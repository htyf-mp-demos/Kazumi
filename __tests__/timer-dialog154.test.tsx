import React from 'react';
import Renderer from 'react-test-renderer';
import { ScrollView } from 'react-native';
import { SourceTimerWheel } from '@/components/SourceTimerWheel';
import {
  SourceCustomTimerDialog,
  SourceTimerExpiryDialog,
} from '@/components/SourceTimedShutdownDialogs';
import { SourceRuleDialog } from '@/components/SourceRuleDialog';
import { SourceTimedShutdownService } from '@/services/source-timed-shutdown';
jest.mock('@/components/SourceRuleDialog', () => ({
  SourceRuleDialog: (p: { children: React.ReactNode }) => <>{p.children}</>,
}));
jest.mock('@/components/FlutterText', () => ({
  FlutterText: require('react-native').Text,
}));
let tree: Renderer.ReactTestRenderer;
beforeEach(() => jest.useFakeTimers());
afterEach(async () => {
  await Renderer.act(async () => tree?.unmount());
  jest.useRealTimers();
});
test('wheel selection echo does not interrupt the user drag with scrollTo', async () => {
  function Host() {
    const [value, setValue] = React.useState(0);
    return (
      <SourceTimerWheel
        label="分"
        count={60}
        value={value}
        onChange={setValue}
      />
    );
  }
  await Renderer.act(async () => {
    tree = Renderer.create(<Host />);
  });
  const scroll = tree.root.findByType(ScrollView),
    move = jest.spyOn(scroll.instance, 'scrollTo');
  move.mockClear();
  await Renderer.act(async () =>
    scroll.props.onScroll({ nativeEvent: { contentOffset: { y: 80 } } }),
  );
  expect(tree.root.findByType(SourceTimerWheel).props.value).toBe(2);
  expect(move).not.toHaveBeenCalled();
});
test('custom zero is invalid, valid hours/minutes close before restarting timer', async () => {
  const toast = jest.fn(),
    close = jest.fn(),
    service = new SourceTimedShutdownService({
      toast,
      error: () => {},
      showExpiry: () => {},
    });
  service.start(30);
  await Renderer.act(async () => {
    tree = Renderer.create(
      <SourceCustomTimerDialog
        service={service}
        onExpired={() => {}}
        onClose={close}
      />,
    );
  });
  const confirm = () =>
    tree.root
      .findByType(SourceRuleDialog)
      .props.actions.find((a: { label: string }) => a.label === '确定')
      .onPress();
  await Renderer.act(async () => confirm());
  expect(toast).toHaveBeenLastCalledWith('请选择有效的时间');
  expect(close).not.toHaveBeenCalled();
  expect(service.getSnapshot().minutes).toBe(30);
  await Renderer.act(async () => {
    const wheels = tree.root.findAllByType(SourceTimerWheel);
    wheels[0].props.onChange(1);
    wheels[1].props.onChange(24);
  });
  expect(
    tree.root.findAllByType(SourceTimerWheel).map(n => n.props.count),
  ).toEqual([25, 60]);
  close.mockImplementation(() =>
    expect(service.getSnapshot().minutes).toBe(30),
  );
  await Renderer.act(async () => confirm());
  expect(close).toHaveBeenCalledTimes(1);
  expect(service.getSnapshot().minutes).toBe(84);
  expect(toast).toHaveBeenLastCalledWith('已设置 1 小时 24 分钟 后定时关闭');
  service.cancel();
});
test('cancel retains an existing timer and a disposed owner cannot confirm a late custom action', async () => {
  const close = jest.fn(),
    service = new SourceTimedShutdownService({
      toast: () => {},
      error: () => {},
      showExpiry: () => {},
    });
  service.start(15);
  let current = true;
  await Renderer.act(async () => {
    tree = Renderer.create(
      <SourceCustomTimerDialog
        service={service}
        onExpired={() => {}}
        onClose={close}
        isCurrent={() => current}
      />,
    );
  });
  await Renderer.act(async () =>
    tree.root.findAllByType(SourceTimerWheel)[1].props.onChange(5),
  );
  const actions = tree.root.findByType(SourceRuleDialog).props.actions;
  await Renderer.act(async () =>
    actions.find((a: { label: string }) => a.label === '取消').onPress(),
  );
  expect(close).toHaveBeenCalledTimes(1);
  expect(service.getSnapshot().minutes).toBe(15);
  current = false;
  await Renderer.act(async () =>
    actions.find((a: { label: string }) => a.label === '确定').onPress(),
  );
  expect(service.getSnapshot().minutes).toBe(15);
  service.cancel();
});
test('expiry dialog exposes repeat/close and prevents barrier dismissal', async () => {
  const repeat = jest.fn(),
    close = jest.fn();
  await Renderer.act(async () => {
    tree = Renderer.create(
      <SourceTimerExpiryDialog repeat={repeat} onClose={close} />,
    );
  });
  const dialog = tree.root.findByType(SourceRuleDialog).props;
  expect(dialog.maskDismiss).toBe(false);
  expect(dialog.actions.map((a: { label: string }) => a.label)).toEqual([
    '重复',
    '关闭',
  ]);
  dialog.actions[0].onPress();
  expect(repeat).toHaveBeenCalledTimes(1);
  dialog.actions[1].onPress();
  expect(close).toHaveBeenCalledTimes(1);
});

test('wheel accessibility actions advance from the latest value and clamp to bounds', async () => {
  const changed: number[] = [];
  await Renderer.act(async () => {
    tree = Renderer.create(
      <SourceTimerWheel
        label="分"
        count={60}
        value={58}
        onChange={v => changed.push(v)}
      />,
    );
  });
  const scroll = tree.root.findByType(ScrollView),
    action = scroll.props.onAccessibilityAction;
  await Renderer.act(async () => {
    action({ nativeEvent: { actionName: 'increment' } });
    action({ nativeEvent: { actionName: 'increment' } });
  });
  expect(changed).toEqual([59]);
  await Renderer.act(async () =>
    action({ nativeEvent: { actionName: 'decrement' } }),
  );
  expect(changed).toEqual([59, 58]);
});
