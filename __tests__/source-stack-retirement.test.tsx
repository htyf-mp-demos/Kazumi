import React from 'react';
import Renderer from 'react-test-renderer';
import {
  SourceStackView,
  gateSourceDialogClose,
} from '@/navigation/source-stack-adapter';
import {
  SourceDialogHandle,
  sourceDialogRoutes,
} from '@/services/source-dialog-routes';
jest.mock('@react-navigation/stack', () => {
  const React = require('react');
  const { View } = require('react-native');
  const {
    installedStackState,
  } = require('../test-support/source-navigation-stack/installed-method.cjs');
  const {
    installedOpenFor,
    installedCloseFor,
  } = require('../test-support/source-navigation-retirement/callbacks.cjs');
  class StackView extends React.Component {
    state = {
      routes: [],
      previousState: undefined,
      openingRouteKeys: [],
      closingRouteKeys: [],
      replacingRouteKeys: [],
      descriptors: {},
    };
    static getDerivedStateFromProps = installedStackState;
    open = installedOpenFor.call(this);
    close = installedCloseFor.call(this);
    render() {
      // Native CardStack renderer seam only; actual derived state, complete
      // open/close callbacks, production subclass and React setState all run.
      return React.createElement(View, {
        testID: 'retained-card-stack',
        routes: this.state.routes,
        descriptors: this.state.descriptors,
        onOpenRoute: this.open,
        onCloseRoute: this.close,
      });
    }
  }
  return {
    StackView,
    TransitionPresets: {
      DefaultTransition: { cardStyleInterpolator: () => ({}) },
    },
  };
});
const cases = require('../test-support/source-navigation-retirement/cases.json');
const {
  installedOpenFor,
  installedCloseFor,
} = require('../test-support/source-navigation-retirement/callbacks.cjs');
const page = { key: 'page', name: 'MainTabs' };
const descriptor = (route: any) => ({
  route,
  options: { animation: route.name === 'KazumiDialog' ? 'fade' : 'default' },
});
function props(routes: any[]): any {
  return {
    state: {
      key: 'root',
      type: 'stack',
      stale: false,
      routes,
      index: routes.length - 1,
      routeNames: ['MainTabs', 'Info', 'KazumiDialog'],
      preloadedRoutes: [],
    },
    descriptors: Object.fromEntries(routes.map(r => [r.key, descriptor(r)])),
    navigation: { dispatch: jest.fn() },
  };
}
let view: Renderer.ReactTestRenderer | undefined;
const results: Promise<unknown>[] = [];
function seed(completed = true) {
  const handle = new SourceDialogHandle();
  results.push(sourceDialogRoutes.show(() => 'owned subtree', handle));
  const id = sourceDialogRoutes.current!.id;
  const dispose = sourceDialogRoutes.navigationMounted(id);
  if (completed) sourceDialogRoutes.complete(id, 0);
  const route = {
    key: 'modal',
    name: 'KazumiDialog',
    params: { dialogId: id },
  };
  return { id, handle, dispose, route };
}
const card = () =>
  view!.root.findAllByProps({ testID: 'retained-card-stack' })[0];
const keys = () => card().props.routes.map((r: any) => r.key);
afterEach(async () => {
  await Renderer.act(async () => view?.unmount());
  view = undefined;
  for (const entry of sourceDialogRoutes.getSnapshot())
    sourceDialogRoutes.navigationDisposed(entry.id);
  await Promise.all(results.splice(0));
});
it('preserves replacing layers without reverse against five complete installed-method replacement/reset/interruption outputs', () => {
  for (const original of cases) {
    const old = seed();
    sourceDialogRoutes.navigationRetired(old.id, 'next');
    if (
      original.id === 'pop-replacement-before-presentation' ||
      original.id === 'reset-removes-modal-to-existing-page'
    )
      sourceDialogRoutes.navigationRetarget(old.id);
    const c = JSON.parse(
      JSON.stringify(original, (key, value) =>
        key === 'dialogId' ? old.id : value,
      ),
    );
    const actual = SourceStackView.getDerivedStateFromProps(
      c.props,
      c.previous,
    )!;
    expect(actual.routes!.map((r: any) => r.key)).toEqual(c.expectedRoutes);
    expect(actual.replacingRouteKeys ?? c.previous.replacingRouteKeys).toEqual(
      c.expectedReplacing,
    );
    expect(actual.closingRouteKeys ?? c.previous.closingRouteKeys).toEqual(
      c.expectedClosing,
    );
    old.dispose();
  }
  expect(
    cases
      .find((c: any) => c.id === 'push-above-unfinished-replacement')
      .installed.routes.map((r: any) => r.key),
  ).toEqual(['page', 'next', 'newer']);
});
it('reconciles silent disposal through the production subscription even when root navigation props do not change', async () => {
  const old = seed(),
    next = { key: 'next', name: 'Info' };
  await Renderer.act(async () => {
    view = Renderer.create(<SourceStackView {...props([page, old.route])} />);
  });
  await Renderer.act(async () => {
    sourceDialogRoutes.navigationRetired(old.id, 'next');
    view!.update(<SourceStackView {...props([page, next])} />);
  });
  expect(keys()).toEqual(['page', 'modal', 'next']);
  await Renderer.act(async () => sourceDialogRoutes.navigationRetarget(old.id));
  expect(keys()).toEqual(['page', 'next']);
  await Renderer.act(async () => old.dispose());
});
it('waits for Source popup presentation before the real installed open callback cleans replacement layers', async () => {
  const old = seed();
  await Renderer.act(async () => {
    view = Renderer.create(<SourceStackView {...props([page, old.route])} />);
  });
  let newer!: ReturnType<typeof seed>;
  await Renderer.act(async () => {
    newer = seed(false);
    newer.route.key = 'new-dialog';
    sourceDialogRoutes.navigationRetired(old.id, 'new-dialog');
    view!.update(<SourceStackView {...props([page, newer.route])} />);
  });
  expect(keys()).toEqual(['page', 'modal', 'new-dialog']);
  await Renderer.act(async () =>
    card().props.onOpenRoute({ route: newer.route }),
  );
  expect(keys()).toEqual(['page', 'modal', 'new-dialog']);
  await Renderer.act(async () => sourceDialogRoutes.complete(newer.id, 0));
  expect(keys()).toEqual(['page', 'new-dialog']);
  await Renderer.act(async () => {
    old.dispose();
    newer.dispose();
  });
});
it('does not let a stale native open resurrect a cancelled popup or close its older replacement layers', async () => {
  const old = seed(),
    newer = seed(false);
  newer.route.key = 'new-dialog';
  sourceDialogRoutes.navigationRetired(old.id, 'new-dialog');
  const c = cases[0];
  const current = props([page, newer.route]);
  const host = {
    props: current,
    state: {
      ...c.previous,
      routes: [page, old.route, newer.route],
      replacingRouteKeys: ['modal'],
      closingRouteKeys: ['new-dialog'],
    },
    setState: jest.fn(),
  };
  const node: any = gateSourceDialogClose(
    React.createElement('CardStack', {
      routes: host.state.routes,
      descriptors: current.descriptors,
      onOpenRoute: installedOpenFor.call(host),
      onCloseRoute: installedCloseFor.call(host),
    }),
  );
  node.props.onOpenRoute({ route: newer.route });
  newer.handle.dismiss();
  await Promise.resolve();
  expect(current.navigation.dispatch).not.toHaveBeenCalled();
  expect(host.setState).not.toHaveBeenCalled();
  node.props.onOpenRoute({ route: old.route });
  node.props.onCloseRoute({ route: old.route });
  expect(host.setState).not.toHaveBeenCalled();
  old.dispose();
  newer.dispose();
});
it('preserves all three complete installed callback outputs and keeps ordinary page open cleanup synchronous', () => {
  const fixtures = require('../test-support/source-navigation-retirement/callback-cases.json');
  for (const fixture of fixtures) {
    const current = props(
      fixture.id.includes('close')
        ? [page]
        : [page, { key: 'next', name: 'Info' }],
    );
    const host = {
      props: current,
      state: structuredClone(fixture.before),
      setState(update: any) {
        this.state = { ...this.state, ...update(this.state) };
      },
    };
    const fn = fixture.id.includes('close')
      ? installedCloseFor.call(host)
      : installedOpenFor.call(host);
    fn({ route: fixture.route });
    expect(host.state).toEqual(fixture.after);
  }
  const open = jest.fn(() => 7);
  const node: any = gateSourceDialogClose(
    React.createElement('CardStack', {
      routes: [],
      descriptors: {},
      onOpenRoute: open,
    }),
  );
  expect(node.props.onOpenRoute({ route: { key: 'next', name: 'Info' } })).toBe(
    7,
  );
  expect(open).toHaveBeenCalledTimes(1);
});
