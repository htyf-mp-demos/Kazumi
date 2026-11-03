import { create } from 'zustand';

/** KazumiDialog.showToast 的瞬时请求，duration 的单位为毫秒，不落盘。 */
export type SourceToastRequest = {
  message: string;
  duration?: number;
  actionLabel?: string;
  onAction?: () => void;
  /** 旧页面底部操作区的逻辑点高度；离开该页后不沿用。 */
  bottomOffset?: number;
  /** 仅清理发起页面的旧 notice，不应承担业务动作。 */
  onDismiss?: () => void;
};
export type SourceToast = SourceToastRequest & {
  revision: number;
  pageKey: string | null;
  hiding: boolean;
  actionTriggered: boolean;
};
type ToastState = {
  revision: number;
  current: SourceToast | null;
  pageKey: string | null;
};
export const useSourceToast = create<ToastState>(() => ({
  revision: 0,
  current: null,
  pageKey: null,
}));
let clearScheduled = false;

/** Source 每次 show 都立即替换旧提示；相同文字也产生新 revision。 */
export function showSourceToast(request: SourceToastRequest): number {
  const previous = useSourceToast.getState().current;
  const revision = useSourceToast.getState().revision + 1;
  useSourceToast.setState({
    revision,
    current: {
      ...request,
      duration: request.duration ?? 2000,
      revision,
      pageKey: useSourceToast.getState().pageKey,
      hiding: false,
      actionTriggered: false,
    },
  });
  previous?.onDismiss?.();
  return revision;
}

/** 普通Source提示入口；每次调用都发布请求，不经过React字符串状态去重。 */
export function showSourceMessage(message: string): void {
  if (message) showSourceToast({ message });
}

/** 当前根PageRoute身份供提示底部布局使用；更新身份不会重置提示计时。 */
export function setSourceToastPage(pageKey: string | null): void {
  useSourceToast.setState({ pageKey });
}

/** 过期计时器/页面回调不能关闭替换后的新提示。省略 revision 则立即移除当前项。 */
export function removeSourceToast(revision?: number): void {
  const current = useSourceToast.getState().current;
  if (!current || (revision !== undefined && current.revision !== revision))
    return;
  useSourceToast.setState({ current: null });
  current.onDismiss?.();
}

/** 请求Source反向退出；替换、页面清理和无动画删除仍使用removeSourceToast。 */
export function hideSourceToast(revision: number): void {
  const current = useSourceToast.getState().current;
  if (current?.revision === revision && !current.hiding)
    useSourceToast.setState({ current: { ...current, hiding: true } });
}

/** SnackBarAction单次触发并开始反向退出，业务微任务可立即替换为新提示。 */
export function activateSourceToast(revision: number): void {
  const current = useSourceToast.getState().current;
  if (!current || current.revision !== revision || current.actionTriggered)
    return;
  const action = current.onAction;
  useSourceToast.setState({
    current: { ...current, hiding: true, actionTriggered: true },
  });
  if (action) void Promise.resolve().then(action);
}

/** KazumiDialogObserver 的 post-frame 清理：push保留；pop/replace/remove调用本函数。
 * 同帧只安排一次，导航之后 show 的新提示通过 revision 保护。 */
export function scheduleSourceToastPageClear(
  afterFrame: (callback: () => void) => void = callback =>
    requestAnimationFrame(callback),
): void {
  if (clearScheduled) return;
  clearScheduled = true;
  const revision = useSourceToast.getState().revision;
  afterFrame(() => {
    clearScheduled = false;
    if (revision === useSourceToast.getState().revision)
      removeSourceToast(revision);
  });
}

/** 根栈移除任意已有 PageRoute 时清理旧提示；普通push不会移除key。 */
export function observeSourceToastPages(
  previous: readonly string[],
  current: readonly string[],
): void {
  if (previous.some(key => !current.includes(key)))
    scheduleSourceToastPageClear();
}

type ToastNavigationState = {
  type?: string;
  index?: number;
  routes: readonly {
    key?: string;
    name?: string;
    state?: ToastNavigationState;
  }[];
};
/** RN设置使用嵌套stack，等价于Source PageRoute的移除也必须被观察。
 * tab目的地本身不视为被pop的页面；其子stack仍递归记录。 */
export function sourceToastPageKeys(state: ToastNavigationState): string[] {
  return state.routes
    .filter(route => route.name !== 'KazumiDialog')
    .flatMap(route => [
      ...(state.type !== 'tab' && route.key ? [route.key] : []),
      ...(route.state ? sourceToastPageKeys(route.state) : []),
    ]);
}

/** 最深活动页决定底部操作区归属，避免日志页偏移泄漏到同一设置栈的新页。 */
export function sourceToastActivePage(
  state: ToastNavigationState,
): string | null {
  const route = toastPageRoute(state);
  return route?.state
    ? (sourceToastActivePage(route.state) ?? route.key ?? null)
    : (route?.key ?? null);
}
function toastPageRoute(state: ToastNavigationState) {
  return state.routes
    .slice(0, (state.index ?? 0) + 1)
    .reverse()
    .find(route => route.name !== 'KazumiDialog');
}
export function sourceToastRootPageName(state: ToastNavigationState) {
  return toastPageRoute(state)?.name ?? null;
}
