import React from 'react';
import {
  StackView,
  TransitionPresets,
  type StackCardStyleInterpolator,
  type StackNavigationOptions,
} from '@react-navigation/stack';
import {
  SOURCE_DIALOG_ROUTE,
  sourceDialogRoutes,
} from '@/services/source-dialog-routes';
import { sourceDialogId } from '@/services/source-dialog-navigation';
import { SourceTickerLayers } from '@/navigation/source-ticker-visibility';
type StackProps = React.ComponentProps<typeof StackView>;
type StackState = StackView['state'];
type StackDerived = NonNullable<
  ReturnType<typeof StackView.getDerivedStateFromProps>
>;
const dialogProgress = new WeakSet<object>();
const closeGates = new WeakMap<Function, (...args: unknown[]) => unknown>();
const openGates = new WeakMap<Function, (...args: unknown[]) => unknown>();
export function registerSourceDialogProgress(progress: object) {
  dialogProgress.add(progress);
  return () => {
    dialogProgress.delete(progress);
  };
}
export const sourceDialogCardStyle: StackCardStyleInterpolator = () => ({
  cardStyle: { opacity: 1 },
});
/** CardStack applies a new page's interpolation to the preceding scene. Popup
 * dialogs have no Source secondary transform, so keep those cards stationary. */
export const sourcePageCardStyle: StackCardStyleInterpolator = props =>
  dialogProgress.has(props.current.progress)
    ? sourceDialogCardStyle(props)
    : TransitionPresets.DefaultTransition.cardStyleInterpolator(props);

/** The player keeps its page transition. The covered source sheet stays still
 * while the stack applies the player's interpolator to that preceding card. */
export const sourcePickerPlayerCardStyle: StackCardStyleInterpolator = props =>
  props.next ? sourceDialogCardStyle(props) : sourcePageCardStyle(props);

// Keep the actual backdrop off the native iOS push animation graph while
// the transparent sheet is present, including when its player is popped.
const stationaryBackdrop: StackCardStyleInterpolator = () => ({
  cardStyle: { transform: [{ translateX: 0 }] },
});

export function pickerBackdropDescriptors<T extends Record<string, { options: StackNavigationOptions }>>(
  routes: readonly { key: string; name: string }[],
  descriptors: T,
): T {
  let result = descriptors;
  routes.forEach((route, index) => {
    const previous = routes[index - 1];
    if (route.name !== 'SourcePicker' || previous?.name !== 'Info') return;
    const descriptor = descriptors[previous.key];
    if (!descriptor) return;
    result = {
      ...result,
      [previous.key]: {
        ...descriptor,
        options: {
          ...descriptor.options,
          freezeOnBlur: false,
          cardStyleInterpolator: stationaryBackdrop,
        },
      },
    };
  });
  return result;
}

export const adaptiveSheetOptions: StackNavigationOptions = {
  presentation: 'transparentModal',
  cardStyle: { backgroundColor: 'transparent' },
  detachPreviousScreen: false,
  animation: 'none',
  cardStyleInterpolator: sourceDialogCardStyle,
};

export function playerPageOptions(fromPicker = false): StackNavigationOptions {
  return {
    gestureEnabled: false,
    // Both the transparent picker and the details below it must survive rotation.
    detachPreviousScreen: !fromPicker,
    cardStyleInterpolator: fromPicker ? sourcePickerPlayerCardStyle : sourcePageCardStyle,
  };
}

/** Preserve a removed Source modal's original layer, including when another
 * page is pushed before its exit finishes. Other stack routes keep library order. */
export function retainSourceDialogLayers(
  props: StackProps,
  previous: StackState,
  next: StackDerived,
): StackDerived {
  const oldRoutes = previous.routes;
  const known = new Set(oldRoutes.map(r => r.key));
  const closing = new Set(next.closingRouteKeys ?? previous.closingRouteKeys);
  const replacing = new Set(
    next.replacingRouteKeys ?? previous.replacingRouteKeys,
  );
  const entries = new Map(sourceDialogRoutes.getSnapshot().map(e => [e.id, e]));
  // Source has already disposed these removed routes. This also handles a
  // replacement popped before it presents, when the library would otherwise
  // retain its old replacing card forever awaiting an open callback.
  const disposed = new Set(
    oldRoutes
      .filter(
        route =>
          route.name === SOURCE_DIALOG_ROUTE &&
          !props.state.routes.some(r => r.key === route.key) &&
          !entries.has(sourceDialogId(route)!) &&
          ((next.routes ?? previous.routes).some(r => r.key === route.key) ||
            closing.has(route.key) ||
            replacing.has(route.key) ||
            (next.openingRouteKeys ?? previous.openingRouteKeys).includes(
              route.key,
            )),
      )
      .map(r => r.key),
  );
  for (const key of disposed) {
    closing.delete(key);
    replacing.delete(key);
  }
  const ghosts = oldRoutes.filter(
    route =>
      route.name === SOURCE_DIALOG_ROUTE &&
      !disposed.has(route.key) &&
      !props.state.routes.some(r => r.key === route.key) &&
      (closing.has(route.key) ||
        replacing.has(route.key) ||
        entries.get(sourceDialogId(route)!)?.phase === 'reverse' ||
        entries.get(sourceDialogId(route)!)?.retiringTo),
  );
  if (!ghosts.length && !disposed.size) return next;
  const keys = new Set(ghosts.map(r => r.key));
  const routes = (next.routes ?? previous.routes).filter(
    r => !keys.has(r.key) && !disposed.has(r.key),
  );
  for (const ghost of ghosts) {
    const following = new Set(
      oldRoutes
        .slice(oldRoutes.indexOf(ghost) + 1)
        .filter(r => !keys.has(r.key))
        .map(r => r.key),
    );
    let at = routes.findIndex(r => following.has(r.key));
    if (at < 0) at = routes.findIndex(r => !known.has(r.key));
    routes.splice(at < 0 ? routes.length : at, 0, ghost);
    const entry = entries.get(sourceDialogId(ghost)!);
    if (
      entry?.phase !== 'reverse' &&
      (entry?.retiringTo || replacing.has(ghost.key))
    ) {
      replacing.add(ghost.key);
      closing.delete(ghost.key);
    } else {
      closing.add(ghost.key);
      replacing.delete(ghost.key);
    }
  }
  return {
    ...next,
    routes,
    closingRouteKeys: [...closing],
    replacingRouteKeys: [...replacing],
    openingRouteKeys: (
      next.openingRouteKeys ?? previous.openingRouteKeys
    ).filter(key => !keys.has(key) && !disposed.has(key)),
    descriptors: { ...previous.descriptors, ...next.descriptors },
  };
}
function dialogFromClose(value: unknown) {
  if (
    !value ||
    typeof value !== 'object' ||
    !('route' in value) ||
    !value.route ||
    typeof value.route !== 'object' ||
    !('name' in value.route) ||
    typeof value.route.name !== 'string'
  )
    return undefined;
  return sourceDialogId({
    name: value.route.name,
    params: 'params' in value.route ? value.route.params : undefined,
  });
}
/** Adapt the pinned StackView's rendered CardStack callbacks. Native dialog
 * cards have zero timing; Source progress controls both enter and exit cleanup.
 * Real pages keep the installed native presentation callbacks unchanged. */
export function gateSourceDialogClose(node: React.ReactNode): React.ReactNode {
  if (Array.isArray(node)) return node.map(gateSourceDialogClose);
  if (!React.isValidElement<Record<string, unknown>>(node)) return node;
  const props = node.props;
  const next: Record<string, unknown> = {};
  if (
    typeof props.onCloseRoute === 'function' &&
    'routes' in props &&
    'descriptors' in props
  ) {
    const close = props.onCloseRoute;
    let gate = closeGates.get(close);
    if (!gate) {
      gate = (...args: unknown[]) => {
        const id = dialogFromClose(args[0]);
        if (
          id !== undefined &&
          sourceDialogRoutes
            .getSnapshot()
            .some(e => e.id === id && e.retiringTo)
        )
          return;
        if (
          id === undefined ||
          !sourceDialogRoutes
            .getSnapshot()
            .some(e => e.id === id && e.phase === 'reverse')
        )
          return close(...args);
        void sourceDialogRoutes.waitForExit(id).then(() => close(...args));
      };
      closeGates.set(close, gate);
    }
    next.onCloseRoute = gate;
  }
  if (
    typeof props.onOpenRoute === 'function' &&
    'routes' in props &&
    'descriptors' in props
  ) {
    const open = props.onOpenRoute;
    let gate = openGates.get(open);
    if (!gate) {
      gate = (...args: unknown[]) => {
        const id = dialogFromClose(args[0]);
        if (id === undefined) return open(...args);
        const present = () => {
          const entry = sourceDialogRoutes.getSnapshot().find(e => e.id === id);
          // A stale zero-duration open must neither resurrect a popped dialog
          // nor remove older replacement layers under a newer entering route.
          if (entry?.phase === 'completed' && !entry.retiringTo)
            return open(...args);
        };
        const entry = sourceDialogRoutes.getSnapshot().find(e => e.id === id);
        if (entry?.phase === 'forward' && !entry.retiringTo) {
          void sourceDialogRoutes.waitForPresentation(id).then(present);
          return;
        }
        return present();
      };
      openGates.set(open, gate);
    }
    next.onOpenRoute = gate;
  }
  if ('children' in props) {
    const children = props.children;
    next.children =
      typeof children === 'function'
        ? (...args: unknown[]) => gateSourceDialogClose(children(...args))
        : gateSourceDialogClose(children as React.ReactNode);
  }
  return Object.keys(next).length ? React.cloneElement(node, next) : node;
}
export class SourceStackView extends StackView {
  private unsubscribeDialogs?: () => void;
  componentDidMount() {
    // A silent Source removal can finish without another root state change.
    // Reconcile retained native layers rather than leaving an empty ghost card.
    this.unsubscribeDialogs = sourceDialogRoutes.subscribe(() =>
      this.setState({}),
    );
  }
  componentWillUnmount() {
    this.unsubscribeDialogs?.();
  }
  static getDerivedStateFromProps(props: StackProps, state: StackState) {
    const next = StackView.getDerivedStateFromProps(props, state);
    return next ? retainSourceDialogLayers(props, state, next) : next;
  }
  render() {
    return React.createElement(
      SourceTickerLayers.Provider,
      {
        value: {
          rootKey: this.props.state.key,
          routes: this.state.routes,
          transparent: new Set(this.state.routes.filter(route =>
            this.state.descriptors[route.key]?.options?.presentation === 'transparentModal',
          ).map(route => route.key)),
          opening: this.state.openingRouteKeys,
          closing: this.state.closingRouteKeys,
        },
      },
      gateSourceDialogClose(super.render()),
    );
  }
}
