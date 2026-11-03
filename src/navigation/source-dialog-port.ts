import {
  CommonActions,
  StackActions,
  type NavigationContainerRef,
} from '@react-navigation/native';
import { SOURCE_DIALOG_ROUTE } from '@/services/source-dialog-routes';
import {
  sourceDialogId,
  type DialogNavigationPort,
} from '@/services/source-dialog-navigation';
import type { RootStackParamList } from '@/navigation/types';
type RootNavigation = Pick<
  NavigationContainerRef<RootStackParamList>,
  'isReady' | 'getRootState' | 'dispatch'
>;
export function createSourceDialogNavigationPort(
  navigation: RootNavigation,
): DialogNavigationPort {
  return {
    read: () => (navigation.isReady() ? navigation.getRootState() : undefined),
    push: id =>
      navigation.dispatch({
        ...StackActions.push(SOURCE_DIALOG_ROUTE, { dialogId: id }),
        // React Navigation can expose no root state before the container is ready.
        target: navigation.getRootState()?.key,
      }),
    remove: id =>
      navigation.dispatch(state => {
        const at = state.routes.findIndex(r => sourceDialogId(r) === id);
        if (at < 0) return { ...CommonActions.reset(state), target: state.key };
        if (at === state.index && at > 0)
          return {
            ...StackActions.pop(1),
            source: state.routes[at].key,
            target: state.key,
          };
        const routes = state.routes.filter((_r, i) => i !== at);
        return {
          ...CommonActions.reset({
            ...state,
            routes,
            index: Math.max(0, state.index - (at <= state.index ? 1 : 0)),
          }),
          target: state.key,
        };
      }),
  };
}
