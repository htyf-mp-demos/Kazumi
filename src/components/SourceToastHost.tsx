import { useWindowDimensions } from 'react-native';
import { SourceSnackBarSurface } from '@/components/MaterialUi';
import {
  activateSourceToast,
  hideSourceToast,
  removeSourceToast,
  useSourceToast,
} from '@/services/source-toast';

/** 根ScaffoldMessenger投影；页面卸载不再移除正在显示的提示。
 * MainTabs竖屏避开80逻辑点NavigationBar，路由切换后保持同一请求身份。
 * TODO(htyf-ui):跨路由Hero/原生阴影与完整键盘/FAB验收见docs/htyf-migration-gaps.md。
 */
export function SourceToastHost({ mainShell }: { mainShell: boolean }) {
  const current = useSourceToast(s => s.current);
  const pageKey = useSourceToast(s => s.pageKey);
  const { width, height } = useWindowDimensions();
  if (!current) return null;
  return (
    <SourceSnackBarSurface
      key={current.revision}
      message={current.message}
      duration={current.duration}
      hiding={current.hiding}
      actionDisabled={current.actionTriggered}
      onTimeout={() => hideSourceToast(current.revision)}
      bottomOffset={
        (mainShell && width <= height ? 80 : 0) +
        (pageKey === current.pageKey ? (current.bottomOffset ?? 0) : 0)
      }
      onDismiss={() => removeSourceToast(current.revision)}
      actionLabel={current.actionLabel}
      onAction={() => activateSourceToast(current.revision)}
    />
  );
}
