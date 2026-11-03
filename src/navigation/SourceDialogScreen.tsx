import { useEffect, useLayoutEffect, useSyncExternalStore } from 'react';
import { BackHandler } from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import {
  useCardAnimation,
  type StackScreenProps,
} from '@react-navigation/stack';
import { sourceDialogRoutes } from '@/services/source-dialog-routes';
import { SourceDialogRouteSurface } from '@/components/SourceDialogRouteHost';
import { registerSourceDialogProgress } from '@/navigation/source-stack-adapter';
import type { RootStackParamList } from '@/navigation/types';
/** The root stack owns placement; Source progress owns the visible fade and
 * disposal. Page navigation can now cover this dialog without moving its state. */
export function SourceDialogScreen({
  route,
}: StackScreenProps<RootStackParamList, 'KazumiDialog'>) {
  const id = route.params.dialogId;
  const entries = useSyncExternalStore(
    sourceDialogRoutes.subscribe,
    sourceDialogRoutes.getSnapshot,
  );
  const entry = entries.find(e => e.id === id);
  const focused = useIsFocused(),
    { current } = useCardAnimation();
  useEffect(() => {
    if (!focused) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () =>
      sourceDialogRoutes.back(),
    );
    return () => sub.remove();
  }, [focused, id]);
  useLayoutEffect(() => sourceDialogRoutes.navigationMounted(id), [id]);
  useLayoutEffect(
    () => registerSourceDialogProgress(current.progress),
    [current.progress],
  );
  return entry ? (
    <SourceDialogRouteSurface
      key={id}
      entry={entry}
      isCurrent={focused && entry.phase !== 'reverse' && !entry.retiringTo}
    />
  ) : null;
}
