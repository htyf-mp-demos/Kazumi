import type { ComponentProps } from 'react';
import { Keyboard } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { StackNavigationProp } from '@react-navigation/stack';
import { HistoryRecordTile } from '@/components/HistoryRecordTile';
import { useSourceDialogTasks } from '@/hooks/useSourceDialogTasks';
import {
  HistoryPlaybackUnavailable,
  openHistoryPlayback,
} from '@/services/history-playback';
import { showSourceMessage } from '@/services/source-toast';
import type { RootStackParamList } from '@/navigation/types';
import type { PluginRule, RuleEngine } from '@/collector';

/** Source _HistoryCardState owns its own task. Virtual-row disposal cancels its
 * request/root loading dialog, without cancelling independent history cards. */
export function HistoryPlaybackRecord({
  rules,
  engine,
  ...props
}: Omit<ComponentProps<typeof HistoryRecordTile>, 'onPlay'> & {
  rules: PluginRule[];
  engine: Pick<RuleEngine, 'fetchRoads'>;
}) {
  const navigation = useNavigation<StackNavigationProp<RootStackParamList>>();
  const dialogs = useSourceDialogTasks(navigation);
  const play = async () => {
    if (props.editing || props.busy || dialogs.isRunning) return;
    Keyboard.dismiss();
    await dialogs.run(
      async task => {
        const controller = new AbortController();
        const result = await task.loading({
          message: '获取中',
          onCancel: () => controller.abort(),
          action: async () => {
            try {
              return {
                ready: true as const,
                params: await openHistoryPlayback(
                  props.entry,
                  rules,
                  engine,
                  controller.signal,
                ),
              };
            } catch (error) {
              if (error instanceof HistoryPlaybackUnavailable)
                return { ready: false as const, reason: error.message };
              throw error;
            }
          },
        });
        if (result.ready)
          task.withContext(nav => nav.push('Player', result.params));
        else showSourceMessage(result.reason);
      },
      { errorMessage: '暂时无法继续播放，请稍后重试' },
    );
  };
  return (
    <HistoryRecordTile
      {...props}
      onPlay={() => {
        void play();
      }}
    />
  );
}
