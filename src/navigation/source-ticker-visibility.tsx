import { createContext, useContext, type ReactNode } from 'react';
import { SOURCE_DIALOG_ROUTE } from '@/services/source-dialog-routes';
type RouteLayer = { key: string; name: string };
type Layers = {
  rootKey: string;
  routes: readonly RouteLayer[];
  opening: readonly string[];
  transparent?: ReadonlySet<string>;
  closing?: readonly string[];
};
export const SourceTickerLayers = createContext<Layers | null>(null);
export const SourceTickerVisibility = createContext<{
  enabled: boolean;
  rootKey: string;
} | null>(null);
/** Source Overlay keeps ticking through nonopaque popup routes. An entering
 * page becomes opaque only when its presentation completes. */
export function sourceTickerVisible(layers: Layers, routeKey: string) {
  const at = layers.routes.findIndex(route => route.key === routeKey);
  return (
    at >= 0 &&
    !layers.routes
      .slice(at + 1)
      .some(
        route =>
          route.name !== SOURCE_DIALOG_ROUTE &&
          !layers.transparent?.has(route.key) &&
          !layers.opening.includes(route.key) &&
          !layers.closing?.includes(route.key),
      )
  );
}
export function SourceTickerScope({
  routeKey,
  children,
}: {
  routeKey: string;
  children: ReactNode;
}) {
  const layers = useContext(SourceTickerLayers);
  const value = layers
    ? {
        enabled: sourceTickerVisible(layers, routeKey),
        rootKey: layers.rootKey,
      }
    : null;
  return (
    <SourceTickerVisibility.Provider value={value}>
      {children}
    </SourceTickerVisibility.Provider>
  );
}
type NavState = {
  key: string;
  index: number;
  routes: readonly { key: string; state?: { key?: string } }[];
};
type Nav = { getState: () => NavState; getParent: () => Nav | undefined };
/** Native isFocused includes parent popup focus. Local/nested page selection
 * still matters; ignore only the root level already represented by the layers. */
export function sourceLocalTickerCurrent(
  navigation: Nav,
  routeKey: string | undefined,
  rootKey: string,
) {
  let nav: Nav | undefined = navigation,
    child: NavState | undefined;
  const seen = new Set<string>();
  while (nav) {
    const state = nav.getState();
    if (state.key === rootKey) return true;
    if (seen.has(state.key)) return false;
    seen.add(state.key);
    const own = child
      ? state.routes.find(route => route.state?.key === child!.key)?.key
      : routeKey;
    if (!own || state.routes[state.index]?.key !== own) return false;
    child = state;
    nav = nav.getParent();
  }
  return false;
}
