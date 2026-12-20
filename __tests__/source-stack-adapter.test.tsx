import React from 'react';
import {
  SourceStackView,
  retainSourceDialogLayers,
  gateSourceDialogClose,
  registerSourceDialogProgress,
  sourcePageCardStyle,
  sourcePickerPlayerCardStyle,
} from '@/navigation/source-stack-adapter';
import {
  SourceDialogHandle,
  sourceDialogRoutes,
} from '@/services/source-dialog-routes';
import { TransitionPresets } from '@react-navigation/stack';
jest.mock('@react-navigation/stack', () => {
  const React = require('react');
  const {
    installedStackState,
  } = require('../test-support/source-navigation-stack/installed-method.cjs');
  class StackView extends React.Component {
    static getDerivedStateFromProps = installedStackState;
    render() {
      return this.props.children;
    }
  }
  return {
    StackView,
    TransitionPresets: {
      DefaultTransition: {
        cardStyleInterpolator: jest.fn(() => ({
          cardStyle: { opacity: 0.73 },
        })),
      },
    },
  };
});
const cases = require('../test-support/source-navigation-stack/cases.json');
// Installed-method fixtures have no Source service. Seed the actual mounted
// route lifetime and adapt only its generated numeric identity for each case.
function withSourceExit(c: any) {
  for (const entry of sourceDialogRoutes.getSnapshot())
    sourceDialogRoutes.navigationDisposed(entry.id);
  if (c.id === 'covered-modal-removes-immediately') return c;
  const handle = new SourceDialogHandle();
  void sourceDialogRoutes.show(() => 'exiting source dialog', handle);
  const id = sourceDialogRoutes.current!.id;
  handle.dismiss();
  return JSON.parse(
    JSON.stringify(c, (key, value) => (key === 'dialogId' ? id : value)),
  );
}
const element = (node: React.ReactNode) => {
  if (!React.isValidElement<Record<string, any>>(node))
    throw new Error('Expected adapted element');
  return node;
};
afterEach(async () => {
  while (sourceDialogRoutes.current) sourceDialogRoutes.back();
  for (const entry of sourceDialogRoutes.getSnapshot())
    sourceDialogRoutes.complete(entry.id, entry.revision);
  jest.clearAllMocks();
});
it('retains Source exit layers through a push and stable updates against complete installed StackView method outputs', () => {
  for (const original of cases) {
    const c = withSourceExit(original);
    const derived = SourceStackView.getDerivedStateFromProps(
      c.props,
      c.previous,
    )!;
    expect(derived.routes!.map((r: { key: string }) => r.key)).toEqual(
      c.expectedRoutes,
    );
    const adapted = retainSourceDialogLayers(c.props, c.previous, c.installed);
    expect(adapted.routes!.map((r: { key: string }) => r.key)).toEqual(
      c.expectedRoutes,
    );
  }
  expect(
    cases
      .find((c: { id: string }) => c.id === 'push-before-exit-drops-modal')
      .installed.routes.map((r: { key: string }) => r.key),
  ).toEqual(['page', 'next']);
  expect(
    cases
      .find(
        (c: { id: string }) =>
          c.id === 'stable-update-puts-modal-above-new-page',
      )
      .installed.routes.map((r: { key: string }) => r.key),
  ).toEqual(['page', 'next', 'modal']);
});
it('preserves non-dialog library state and descriptors without changing page transition order', () => {
  const c = cases.find(
    (c: any) => c.id === 'covered-modal-removes-immediately',
  );
  expect(retainSourceDialogLayers(c.props, c.previous, c.installed)).toBe(
    c.installed,
  );
  const pop = withSourceExit(cases[0]);
  const derived = retainSourceDialogLayers(
    pop.props,
    pop.previous,
    pop.installed,
  );
  expect(derived.descriptors!.modal).toBe(pop.installed.descriptors.modal);
});
it('keeps popup cards stationary when a page interpolation is applied to them, while ordinary pages use the installed preset', () => {
  const modal = {},
    page = {};
  const unregister = registerSourceDialogProgress(modal);
  const props = require('../test-support/source-navigation-stack/cases.json')[0]
    .props;
  const modalProps = { ...props, current: { progress: modal } };
  expect(sourcePageCardStyle(modalProps)).toEqual({
    cardStyle: { opacity: 1 },
  });
  expect(
    TransitionPresets.DefaultTransition.cardStyleInterpolator,
  ).not.toHaveBeenCalled();
  expect(
    sourcePageCardStyle({ ...props, current: { progress: page } }),
  ).toEqual({ cardStyle: { opacity: 0.73 } });
  unregister();
  sourcePageCardStyle(modalProps);
  expect(
    TransitionPresets.DefaultTransition.cardStyleInterpolator,
  ).toHaveBeenCalledTimes(2);
});
it('keeps the source drawer stationary throughout the player page transition', () => {
  const props = require('../test-support/source-navigation-stack/cases.json')[0]
    .props;
  const player = { ...props, current: { progress: {} }, next: undefined };
  expect(sourcePickerPlayerCardStyle(player)).toEqual({
    cardStyle: { opacity: 0.73 },
  });
  const picker = { ...player, next: { progress: {} } };
  expect(sourcePickerPlayerCardStyle(picker)).toEqual({
    cardStyle: { opacity: 1 },
  });
  expect(TransitionPresets.DefaultTransition.cardStyleInterpolator)
    .toHaveBeenCalledTimes(1);
});
it('gates native close cleanup on Source exit while leaving regular page callbacks synchronous', async () => {
  const handle = new SourceDialogHandle();
  const result = sourceDialogRoutes.show(() => 'dialog', handle);
  const id = sourceDialogRoutes.current!.id;
  handle.dismiss();
  await result;
  const close = jest.fn(() => 42);
  const Card = (_props: Record<string, any>) => null;
  const adapted = element(
    gateSourceDialogClose(
      <Card routes={[]} descriptors={{}} onCloseRoute={close} />,
    ),
  );
  expect(
    adapted.props.onCloseRoute({ route: { name: 'History', key: 'history' } }),
  ).toBe(42);
  close.mockClear();
  adapted.props.onCloseRoute({
    route: { name: 'KazumiDialog', key: 'modal', params: { dialogId: id } },
  });
  expect(close).not.toHaveBeenCalled();
  const entry = sourceDialogRoutes.getSnapshot()[0];
  sourceDialogRoutes.complete(id, entry.revision);
  await Promise.resolve();
  expect(close).toHaveBeenCalledTimes(1);
});
it('adapts CardStack callbacks reached through context render props while preserving element keys and other props', () => {
  const Card = (_props: Record<string, any>) => null;
  const Context = React.createContext(false),
    close = jest.fn();
  const original = (
    <Context.Consumer key="context">
      {value => (
        <Card
          key="card"
          routes={[]}
          descriptors={{}}
          onCloseRoute={close}
          marker={value}
        />
      )}
    </Context.Consumer>
  );
  const adapted = element(gateSourceDialogClose(original));
  expect(adapted.key).toBe('context');
  const card = element(adapted.props.children(true));
  expect(card.key).toBe('card');
  expect(card.props.marker).toBe(true);
  card.props.onCloseRoute({ route: { name: 'History' } });
  expect(close).toHaveBeenCalledTimes(1);
});
