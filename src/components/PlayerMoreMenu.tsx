import { useLayoutEffect, useRef, useSyncExternalStore } from 'react';
import { useWindowDimensions } from 'react-native';
import { MaterialMenu, type MaterialMenuItem } from './MaterialMenu';
import type { MenuAnchor } from './RuleCard';
import { sourceTimedShutdown } from '@/services/source-timed-shutdown';
import { measureFlutterTextWidth } from '@/services/flutter-font';
import { showSourceMessage } from '@/services/source-toast';
import {
  sourcePlayerMenuItems,
  type PlayerMenuKind,
  type SourcePlayerMenuActions,
  type SourceAspectMode,
} from '@/utils/source-player-menu';
export function PlayerMoreMenu({
  anchor,
  kind,
  compact,
  aspect,
  rate,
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
    { compact, aspect, rate, timer },
    {
      aspect: guarded(actions.aspect),
      rate: guarded(actions.rate),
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
  const measureMenuWidth = (entries: MaterialMenuItem[]) => Math.max(
    144,
    ...entries.map(item => {
      const fontSize = 14 * window.fontScale;
      const letterSpacing = 0.1 * window.fontScale;
      const labelWidth =
        measureFlutterTextWidth(item.label, fontSize, 500, letterSpacing) ??
        item.label.length * fontSize;
      // The native paragraph can truncate a fractional layout width.
      return Math.ceil(labelWidth) + 1 + 32 + (item.children ? 36 : 0);
    }),
  );
  return (
    <MaterialMenu
      anchor={anchor}
      items={items}
      width={measureMenuWidth(items)}
      measureSubmenuWidth={measureMenuWidth}
      maxHeight={window.height}
      screenPadding={0}
      animated={false}
      onClose={onClose}
      isCurrent={isCurrent}
    />
  );
}
