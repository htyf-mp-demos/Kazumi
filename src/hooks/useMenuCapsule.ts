import { useLayoutEffect, useMemo, useState } from 'react';
import jssdk from '@htyf-mp/js-sdk';

type Rect = ReturnType<typeof jssdk.getMenuButtonBoundingClientRect>;

function valid(rect: Rect, width: number, height: number) {
  return (
    rect &&
    rect.width > 0 &&
    rect.height > 0 &&
    [rect.left, rect.top, rect.right, rect.bottom].every(Number.isFinite) &&
    rect.left < rect.right &&
    rect.top < rect.bottom &&
    rect.right > 0 &&
    rect.bottom > 0 &&
    rect.left < width &&
    rect.top < height &&
    (rect.windowWidth === undefined ||
      Math.abs(rect.windowWidth - width) <= 1) &&
    (rect.windowHeight === undefined ||
      Math.abs(rect.windowHeight - height) <= 1)
  );
}

// The overlay can open before the host finishes moving its capsule. Keep a
// single snapshot for the whole menu tree, scoped to this opening and window.
export function useMenuCapsule(
  anchor: object | null,
  { width, height }: { width: number; height: number },
) {
  const session = useMemo(() => {
    if (!anchor) return null;
    const rect = jssdk.getMenuButtonBoundingClientRect();
    return { initial: valid(rect, width, height) ? rect : null };
  }, [anchor, width, height]);
  const [snapshot, setSnapshot] = useState<{
    session: typeof session;
    rect: Rect;
  } | null>(null);
  useLayoutEffect(() => {
    if (!session) return;
    let generation = 0;
    let timers: ReturnType<typeof setTimeout>[] = [];
    const refresh = () => {
      timers.forEach(clearTimeout);
      const current = ++generation;
      let issued = 0,
        accepted = 0;
      const read = () => {
        const id = ++issued;
        void jssdk
          .getMenuButtonBoundingClientRectAsync()
          .then(rect => {
            if (
              generation !== current ||
              id <= accepted ||
              !valid(rect, width, height)
            )
              return;
            accepted = id;
            setSnapshot(old => {
              const last =
                old?.session === session ? old.rect : session.initial;
              return last &&
                last.left === rect.left &&
                last.right === rect.right &&
                last.top === rect.top &&
                last.bottom === rect.bottom
                ? old
                : { session, rect };
            });
          })
          .catch(() => undefined);
      };
      read();
      timers = [125, 350, 750, 1500].map(ms => setTimeout(read, ms));
    };
    refresh();
    const off = jssdk.addOrientationListener(refresh);
    return () => {
      generation++;
      timers.forEach(clearTimeout);
      off?.();
    };
  }, [session, width, height]);
  return snapshot?.session === session
    ? snapshot.rect
    : (session?.initial ?? null);
}
