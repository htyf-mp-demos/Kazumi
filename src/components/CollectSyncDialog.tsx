import { SOURCE_SPLIT_ROW_GAP, SOURCE_SPLIT_ROW_OUTER } from '@/utils/source-split-row';
import { FlutterLinearProgress } from '@/components/FlutterLinearProgress';
import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { FlutterText as Text } from '@/components/FlutterText';
import { AppIcon, type AppIconName } from '@/components/AppIcon';
import { CollectSyncIcon } from '@/components/CollectSyncIcon';
import { CollectSyncSetupRow } from '@/components/CollectSyncSetupRow';
import { useSourceDialogRoute } from '@/components/SourceDialogRouteContext';
import { sourceDialogRoutes } from '@/services/source-dialog-routes';
import {
  SourceRuleDialog,
  type RuleDialogAction,
} from '@/components/SourceRuleDialog';
import { MaterialButton } from '@/components/MaterialUi';
import { useThemeColors } from '@/theme/colors';
import {
  runCollectSyncStep,
  CollectSyncStepError,
  type CollectSyncPlan,
  type CollectSyncStep,
} from '@/services/source-collect-actions';
export type CollectSyncDestination = 'WebdavSync' | 'BangumiSync';
type Step = {
  key: CollectSyncStep;
  status: 'waiting' | 'running' | 'succeeded' | 'failed' | 'skipped';
  message: string | null;
  progress: number | null;
};
const definitions: Record<
  CollectSyncStep,
  {
    title: string;
    detail: string;
    icon: AppIconName;
    destination: CollectSyncDestination;
  }
> = {
  webDav: {
    title: 'WebDAV 收藏',
    detail: '合并本地与云端收藏',
    icon: 'cloud',
    destination: 'WebdavSync',
  },
  bangumi: {
    title: 'Bangumi 状态',
    detail: '同步追番状态',
    icon: 'bookmarksRounded',
    destination: 'BangumiSync',
  },
  upload: {
    title: '回传 WebDAV',
    detail: '上传合并后的收藏',
    icon: 'cloudUploadRounded',
    destination: 'WebdavSync',
  },
};
const stepsFor = (plan: CollectSyncPlan): Step[] =>
  [
    ...(plan.webDav ? ['webDav' as const] : []),
    ...(plan.bangumi ? ['bangumi' as const] : []),
    ...(plan.webDav && plan.bangumi ? ['upload' as const] : []),
  ].map(key => ({ key, status: 'waiting', message: null, progress: null }));
/** Source ready/running/finished dialog. Retain completed changes; upload only
 * after both predecessors succeed. No new step/UI update after route disposal. */
export function CollectSyncDialog({
  plan,
  priority,
  onClose,
  operation = runCollectSyncStep,
}: {
  plan: CollectSyncPlan;
  priority: 'local' | 'remote' | 'newest';
  onClose: (destination?: CollectSyncDestination) => void;
  operation?: (
    step: CollectSyncStep,
    progress: (message: string, current: number, total: number) => void,
  ) => Promise<void>;
}) {
  const palette = useThemeColors(),
    [phase, setPhase] = useState<'ready' | 'running' | 'finished'>('ready'),
    [steps, setSteps] = useState(() => stepsFor(plan));
  const route = useSourceDialogRoute();
  const active = () =>
    live.current &&
    (route == null ||
      sourceDialogRoutes
        .getSnapshot()
        .some(
          e => e.id === route.id && e.phase !== 'reverse' && !e.retiringTo,
        ));
  const live = useRef(true),
    runningRef = useRef(false);
  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
    };
  }, []);
  const running = phase === 'running',
    finished = phase === 'finished',
    canSync = plan.webDav || plan.bangumi,
    hasFailure = steps.some(s => s.status === 'failed'),
    hasSuccess = steps.some(s => s.status === 'succeeded');
  const title = !canSync
    ? '开启收藏同步'
    : running
      ? '正在同步收藏'
      : !finished
        ? '同步收藏'
        : !hasFailure
          ? '收藏已同步'
          : hasSuccess
            ? '部分同步完成'
            : '同步未完成';
  const description = !canSync
    ? null
    : running
      ? `第 ${steps.findIndex(s => s.status === 'running') + 1} / ${steps.length} 步 · 请保持应用开启`
      : !finished
        ? '同步全部收藏分类'
        : hasFailure && hasSuccess
          ? '已完成的更改已保留'
          : null;
  const close = (destination?: CollectSyncDestination) => {
    if (active() && !runningRef.current) onClose(destination);
  };
  const start = async () => {
    if (!active() || runningRef.current || !canSync) return;
    runningRef.current = true;
    const current = stepsFor(plan);
    setSteps([...current]);
    setPhase('running');
    for (const step of current) {
      if (!active()) return;
      if (
        step.key === 'upload' &&
        !current
          .filter(s => s.key !== 'upload')
          .every(s => s.status === 'succeeded')
      ) {
        step.status = 'skipped';
        step.message = '前两步未全部完成';
        setSteps([...current]);
        continue;
      }
      step.status = 'running';
      step.message = '正在连接…';
      setSteps([...current]);
      try {
        await operation(step.key, (message, index, total) => {
          if (!active() || step.status !== 'running') return;
          step.message =
            total > 0 ? `${message} · ${index} / ${total}` : message;
          step.progress =
            total > 0 ? Math.max(0, Math.min(1, index / total)) : null;
          setSteps([...current]);
        });
        if (!active()) return;
        step.status = 'succeeded';
        step.message = null;
      } catch (error) {
        if (!active()) return;
        step.status = 'failed';
        step.message =
          error instanceof CollectSyncStepError
            ? error.message
            : '连接中断，请检查网络或设置';
      }
      step.progress = null;
      setSteps([...current]);
    }
    if (active()) {
      runningRef.current = false;
      setPhase('finished');
    }
  };
  const radius = (index: number, length: number) => ({
    borderTopLeftRadius: index === 0 ? SOURCE_SPLIT_ROW_OUTER : 4,
    borderTopRightRadius: index === 0 ? SOURCE_SPLIT_ROW_OUTER : 4,
    borderBottomLeftRadius: index === length - 1 ? SOURCE_SPLIT_ROW_OUTER : 4,
    borderBottomRightRadius: index === length - 1 ? SOURCE_SPLIT_ROW_OUTER : 4,
  });
  const actions: RuleDialogAction[] = [];
  if (!running) {
    if (!finished || hasFailure)
      actions.push({
        label: canSync && !finished ? '取消' : '关闭',
        kind: 'text',
        minimumHeight: 48,
        onPress: () => close(),
      });
    if (canSync)
      actions.push({
        label: finished ? (hasFailure ? '重新同步' : '完成') : '开始同步',
        icon: finished ? (hasFailure ? 'refresh' : 'check') : 'sync',
        stateAction: true,
        onPress: () => (finished && !hasFailure ? close() : void start()),
      });
  }
  return (
    <SourceRuleDialog
      title={title}
      variant="collectSync"
      contentPaddingTop={description === null ? 20 : 12}
      onClose={() => close()}
      maskDismiss={!running}
      iconContent={
        <CollectSyncIcon
          running={running}
          finished={finished}
          failed={finished && hasFailure}
        />
      }
      actions={actions}
    >
      {description ? (
        <Text
          variant="bodyMedium"
          style={{
            textAlign: 'center',
            color: palette.textSecondary,
            marginBottom: 24,
          }}
        >
          {description}
        </Text>
      ) : null}
      {!canSync ? (
        <View style={{ gap: SOURCE_SPLIT_ROW_GAP }}>
          {(['WebdavSync', 'BangumiSync'] as const).map((destination, i) => (
            <CollectSyncSetupRow
              key={destination}
              destination={destination}
              first={i === 0}
              onPress={() => close(destination)}
            />
          ))}
        </View>
      ) : (
        <View style={{ gap: SOURCE_SPLIT_ROW_GAP }}>
          {steps.map((step, i) => {
            const active = step.status === 'running',
              failed = step.status === 'failed',
              definition = definitions[step.key],
              foreground = failed
                ? palette.onErrorContainer
                : active
                  ? palette.onSecondaryContainer
                  : palette.text;
            const label =
              step.status === 'waiting'
                ? running
                  ? '等待中'
                  : `第 ${i + 1} 步`
                : step.status === 'running'
                  ? '同步中'
                  : step.status === 'succeeded'
                    ? '已完成'
                    : step.status === 'failed'
                      ? '未完成'
                      : '已跳过';
            const detail =
              step.status === 'waiting'
                ? running
                  ? null
                  : definition.detail
                : step.message;
            return (
              <View
                key={step.key}
                testID={`collect-sync-${step.key}`}
                style={{
                  ...radius(i, steps.length),
                  padding: 16,
                  backgroundColor: failed
                    ? palette.errorContainer
                    : active
                      ? palette.secondaryContainer
                      : palette.surface,
                  flexDirection: 'row',
                  alignItems: 'flex-start',
                  gap: 12,
                }}
              >
                <View style={{ paddingTop: 2 }}>
                  <AppIcon
                    name={
                      step.status === 'succeeded'
                        ? 'checkCircle'
                        : failed
                          ? 'errorOutline'
                          : step.status === 'skipped'
                            ? 'removeCircleOutlineRounded'
                            : definition.icon
                    }
                    size={24}
                    color={foreground}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <View
                    style={{
                      flexDirection: 'row',
                      flexWrap: 'wrap',
                      alignItems: 'center',
                      gap: 12,
                      rowGap: 4,
                    }}
                  >
                    <Text variant="titleSmall" style={{ color: foreground }}>
                      {definition.title}
                    </Text>
                    <Text
                      variant="labelMedium"
                      style={{
                        color:
                          active || failed ? foreground : palette.textSecondary,
                      }}
                    >
                      {label}
                    </Text>
                  </View>
                  {detail !== null ? (
                    <Text
                      variant="bodySmall"
                      style={{
                        marginTop: 4,
                        color:
                          active || failed ? foreground : palette.textSecondary,
                      }}
                    >
                      {detail}
                    </Text>
                  ) : null}
                  {failed && finished ? (
                    <View style={{ marginTop: 4, alignSelf: 'flex-start' }}>
                      <MaterialButton
                        label="检查设置"
                        kind="text"
                        icon="settings"
                        iconSize={18}
                        minimumHeight={48}
                        foregroundColor={palette.onErrorContainer}
                        onPress={() => close(definition.destination)}
                      />
                    </View>
                  ) : null}
                  {active && step.progress !== null ? (
                    <View style={{ marginTop: 12 }}>
                      <FlutterLinearProgress
                        accessibilityLabel={definition.title}
                        value={step.progress}
                      />
                    </View>
                  ) : null}
                </View>
              </View>
            );
          })}
          {phase === 'ready' && plan.bangumi ? (
            <Text
              variant="bodySmall"
              style={{ marginTop: 12, color: palette.textSecondary }}
            >
              冲突处理：
              {priority === 'local'
                ? '本地优先'
                : priority === 'remote'
                  ? 'Bangumi优先'
                  : '最新优先'}
            </Text>
          ) : null}
        </View>
      )}
    </SourceRuleDialog>
  );
}
