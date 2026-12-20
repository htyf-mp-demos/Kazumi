import { Children, useRef, useState, type ReactNode } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { useMenuCapsule } from '@/hooks/useMenuCapsule';

type HudFrame = { x: number; y: number; width: number; height: number };
type Capsule = { left: number; right: number; top: number; bottom: number };

export function playerHudTop(frame: HudFrame, width: number, height: number, capsule: Capsule | null) {
  const top = 25;
  if (!capsule || !width || !height) return top;
  const left = frame.x + (frame.width - width) / 2;
  const y = frame.y + top;
  if (left >= capsule.right || left + width <= capsule.left ||
      y >= capsule.bottom || y + height <= capsule.top) return top;
  // Allow space for the HUD's upward slide during entrance and dismissal.
  const below = capsule.bottom - frame.y + Math.max(8, Math.ceil(height * 0.18));
  return Math.max(top, Math.min(below, frame.height - height));
}

function HudSlot({ frame, capsule, children }: {
  frame: HudFrame;
  capsule: Capsule | null;
  children: ReactNode;
}) {
  const [size, setSize] = useState({ width: 0, height: 0 });
  return (
    <View
      onLayout={({ nativeEvent: { layout: { width, height } } }) =>
        setSize(old => old.width === width && old.height === height ? old : { width, height })}
      style={{ position: 'absolute', top: playerHudTop(frame, size.width, size.height, capsule) }}
    >
      {children}
    </View>
  );
}

export function PlayerHudLayer({ origin, width, height, children }: {
  origin?: { x: number; y: number };
  width?: number;
  height?: number;
  children: ReactNode;
}) {
  const viewport = useWindowDimensions();
  const anchor = useRef({}).current;
  const capsule = useMenuCapsule(anchor, viewport);
  const frame = {
    x: origin?.x ?? 0, y: origin?.y ?? 0,
    width: width || viewport.width, height: height || viewport.height,
  };
  return (
    <View testID="source-player-hud-layer" pointerEvents="none"
      style={[StyleSheet.absoluteFill, { alignItems: 'center' }]}>
      {Children.map(children, child =>
        <HudSlot frame={frame} capsule={capsule}>{child}</HudSlot>)}
    </View>
  );
}
