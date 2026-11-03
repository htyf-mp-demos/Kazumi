import React from 'react';
import Renderer from 'react-test-renderer';
import { useTask } from '@/hooks/useTask';
import {
  removeSourceToast,
  showSourceMessage,
  useSourceToast,
} from '@/services/source-toast';

let task: ReturnType<typeof useTask>;
let tree: Renderer.ReactTestRenderer;
function Probe({ afterUnmount = false }: { afterUnmount?: boolean }) {
  task = useTask({
    onFeedback: showSourceMessage,
    feedbackAfterUnmount: afterUnmount,
  });
  return null;
}
beforeEach(() => removeSourceToast());
afterEach(async () => {
  await Renderer.act(async () => tree?.unmount());
  removeSourceToast();
});

test('consecutive same task results publish twice even when React batches status updates', async () => {
  const messages: string[] = [];
  const off = useSourceToast.subscribe(state => {
    if (state.current) messages.push(state.current.message);
  });
  await Renderer.act(async () => {
    tree = Renderer.create(<Probe />);
  });
  await Renderer.act(async () => {
    await task.run(async () => '已导入 1 条规则');
    await task.run(async () => '已导入 1 条规则');
  });
  expect(messages).toEqual(['已导入 1 条规则', '已导入 1 条规则']);
  off();
});

test('controller feedback survives unmount for both resolved and rejected operations', async () => {
  for (const fail of [false, true]) {
    let release!: () => void;
    const gate = new Promise<void>(done => (release = done));
    await Renderer.act(async () => {
      tree = Renderer.create(<Probe afterUnmount />);
    });
    let pending!: Promise<void>;
    await Renderer.act(async () => {
      pending = task.run(async () => {
        await gate;
        if (fail) throw Error('保存规则失败');
        return '更新成功';
      });
    });
    await Renderer.act(async () => tree.unmount());
    await Renderer.act(async () => {
      release();
      await pending;
    });
    expect(useSourceToast.getState().current?.message).toBe(
      fail ? '保存规则失败' : '更新成功',
    );
  }
});

test('ordinary page feedback keeps its mounted guard and concurrent task lock', async () => {
  let release!: () => void;
  const gate = new Promise<void>(done => (release = done)),
    duplicate = jest.fn();
  await Renderer.act(async () => {
    tree = Renderer.create(<Probe />);
  });
  let pending!: Promise<void>;
  await Renderer.act(async () => {
    pending = task.run(async () => {
      await gate;
      return '页面反馈';
    });
  });
  await task.run(duplicate);
  expect(duplicate).not.toHaveBeenCalled();
  await Renderer.act(async () => tree.unmount());
  await Renderer.act(async () => {
    release();
    await pending;
  });
  expect(useSourceToast.getState().current).toBeNull();
});

test('a cancelled file picker returns to idle without fabricating success feedback', async () => {
  await Renderer.act(async () => {
    tree = Renderer.create(<Probe />);
  });
  await Renderer.act(async () => {
    await task.run(async () => null);
  });
  expect(task.busy).toBe(false);
  expect(task.message).toBe('');
  expect(useSourceToast.getState().current).toBeNull();
});
