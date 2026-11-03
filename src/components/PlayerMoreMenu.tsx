import { useLayoutEffect, useRef, useSyncExternalStore } from 'react';
import { useWindowDimensions } from 'react-native';
import { MaterialMenu } from './MaterialMenu';
import type { MenuAnchor } from './RuleCard';
import { sourceTimedShutdown } from '@/services/source-timed-shutdown';
import { measureFlutterTextWidth } from '@/services/flutter-font';
import { showSourceMessage } from '@/services/source-toast';
import {
  sourcePlayerMenuItems,
  type PlayerMenuKind,
  type SourcePlayerMenuActions,
  type SourceAspectMode,
  type SourceSuperResolutionMode,
} from '@/utils/source-player-menu';
export function PlayerMoreMenu({
  anchor,
  kind,
  compact,
  aspect,
  rate,
  superResolution = 1,
  onClose,
  actions,
  onTimerExpired,
  isCurrent,
  isTimerOwnerCurrent = isCurrent,
}: {
  anchor: MenuAnchor;
  kind: PlayerMenuKind;
  compact: boolean;
  aspect: SourceAspectMode;
  rate: number;
  superResolution?: SourceSuperResolutionMode;
  onClose: () => void;
  actions: Omit<SourcePlayerMenuActions, 'timer' | 'customTimer'>;
  onTimerExpired: () => void;
  isCurrent: () => boolean;
  isTimerOwnerCurrent?: () => boolean;
}) {
  const alive = useRef(true),
    committed = useRef(false);
  useLayoutEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  const takeAction = () => {
    if (!alive.current || committed.current || !isCurrent()) return false;
    committed.current = true;
    return true;
  };
  const timer = useSyncExternalStore(
      sourceTimedShutdown.subscribe,
      sourceTimedShutdown.getSnapshot,
    ),
    window = useWindowDimensions();
  const guarded =
    <T,>(fn: (value: T) => void) =>
    (value: T) => {
      if (takeAction()) fn(value);
    };
  const items = sourcePlayerMenuItems(
    { compact, aspect, rate, superResolution, timer },
    {
      aspect: guarded(actions.aspect),
      rate: guarded(actions.rate),
      superResolution: guarded(actions.superResolution),
      destination: guarded(actions.destination),
      timer: minutes => {
        if (!takeAction()) return;
        if (minutes === 0) sourceTimedShutdown.cancel();
        else {
          sourceTimedShutdown.start(minutes, onTimerExpired);
          showSourceMessage(
            `已设置 ${sourceTimedShutdown.formatMinutesToDisplay(minutes)} 后定时关闭`,
          );
        }
      },
      customTimer: () => {
        if (!takeAction()) return;
        const { showSourceCustomTimerDialog } =
          require('./SourceTimedShutdownDialogs') as typeof import('./SourceTimedShutdownDialogs');
        showSourceCustomTimerDialog(onTimerExpired, isTimerOwnerCurrent);
      },
    },
    kind,
  );
  const width = Math.max(
    144,
    ...items.map(
      item =>
        (measureFlutterTextWidth(item.label, 14 * window.fontScale, 500) ??
          item.label.length * 14 * window.fontScale) +
        32 +
        (item.children ? 36 : 0),
    ),
  );
  return (
    <MaterialMenu
      anchor={anchor}
      items={items}
      width={width}
      maxHeight={window.height}
      screenPadding={0}
      animated={false}
      onClose={onClose}
    />
  );
}
