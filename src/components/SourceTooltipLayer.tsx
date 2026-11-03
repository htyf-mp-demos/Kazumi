import {
  createContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from 'react';
import { Keyboard, StyleSheet, View, type LayoutRectangle } from 'react-native';
type Geometry = { layout: LayoutRectangle; keyboardTop: number | null };
export type SourceTooltipLayerPort = {
  root: RefObject<View | null>;
  put(id: string, node: ReactNode): void;
  drop(id: string): void;
  geometry(): Geometry;
  subscribe(listener: () => void): () => void;
  update(patch: Partial<Geometry>): void;
};
export const SourceTooltipLayerContext =
  createContext<SourceTooltipLayerPort | null>(null);
/** Each stack card and tree-overlay entry owns its tooltips. A later route or
 * dialog is therefore painted above an earlier page's tooltip automatically. */
export function SourceTooltipLayer({
  children,
  absolute = false,
}: {
  children: ReactNode;
  absolute?: boolean;
}) {
  const root = useRef<View>(null),
    alive = useRef(true);
  const [entries, setEntries] = useState(new Map<string, ReactNode>());
  const frame = useRef<Geometry>({
    layout: { x: 0, y: 0, width: 0, height: 0 },
    keyboardTop: null,
  });
  const listeners = useRef(new Set<() => void>());
  const layer = useMemo<SourceTooltipLayerPort>(
    () => ({
      root,
      put(id, node) {
        if (alive.current) setEntries(old => new Map(old).set(id, node));
      },
      drop(id) {
        if (alive.current)
          setEntries(old => {
            if (!old.has(id)) return old;
            const next = new Map(old);
            next.delete(id);
            return next;
          });
      },
      geometry: () => frame.current,
      subscribe(listener) {
        listeners.current.add(listener);
        return () => listeners.current.delete(listener);
      },
      update(patch) {
        frame.current = { ...frame.current, ...patch };
        for (const listener of listeners.current) listener();
      },
    }),
    [],
  );
  useEffect(() => {
    alive.current = true;
    const mountedListeners = listeners.current;
    return () => {
      alive.current = false;
      mountedListeners.clear();
    };
  }, []);
  const hasEntries = entries.size > 0;
  useEffect(() => {
    if (!hasEntries) return;
    const metrics = Keyboard.metrics?.();
    layer.update({ keyboardTop: metrics?.screenY ?? null });
    const change = (event: { endCoordinates: { screenY: number } }) =>
      layer.update({ keyboardTop: event.endCoordinates.screenY });
    const subscriptions = [
      Keyboard.addListener('keyboardWillChangeFrame', change),
      Keyboard.addListener('keyboardDidShow', change),
      Keyboard.addListener('keyboardDidHide', () =>
        layer.update({ keyboardTop: null }),
      ),
    ];
    return () => subscriptions.forEach(s => s.remove());
  }, [hasEntries, layer]);
  return (
    <SourceTooltipLayerContext.Provider value={layer}>
      <View
        testID="source-tooltip-layer"
        ref={root}
        pointerEvents="box-none"
        style={absolute ? StyleSheet.absoluteFill : { flex: 1 }}
        onLayout={event => {
          const next = event.nativeEvent.layout,
            old = frame.current.layout;
          if (
            next.x !== old.x ||
            next.y !== old.y ||
            next.width !== old.width ||
            next.height !== old.height
          )
            layer.update({ layout: next });
        }}
      >
        {children}
        {[...entries].map(([id, node]) => (
          <View
            key={id}
            pointerEvents="box-none"
            style={StyleSheet.absoluteFill}
          >
            {node}
          </View>
        ))}
      </View>
    </SourceTooltipLayerContext.Provider>
  );
}
