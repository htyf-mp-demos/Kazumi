import type { MaterialMenuItem } from '@/components/MaterialMenu';
export type SourceAspectMode = 1 | 2 | 3 | 4;
export type SourceSuperResolutionMode = 1 | 2 | 3;
export type PlayerMenuDestination =
  | 'sync'
  | 'source'
  | 'settings'
  | 'info'
  | 'cast'
  | 'external';
export type PlayerMenuKind = 'more' | 'aspect' | 'speed' | 'super';
export type SourcePlayerMenuState = {
  compact: boolean;
  aspect: SourceAspectMode;
  rate: number;
  superResolution: SourceSuperResolutionMode;
  timer: { active: boolean; minutes: number; remaining: number };
};
export type SourcePlayerMenuActions = {
  aspect: (mode: SourceAspectMode) => void;
  rate: (rate: number) => void;
  superResolution: (mode: SourceSuperResolutionMode) => void;
  destination: (destination: PlayerMenuDestination) => void;
  timer: (minutes: number) => void;
  customTimer: () => void;
};
const aspects = [
  { value: 1, label: '自动' },
  { value: 2, label: '裁切填充' },
  { value: 3, label: '拉伸填充' },
  { value: 4, label: '4:3' },
] as const;
const speeds = [
  0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2, 2.25, 2.5, 2.75, 3,
] as const;
const resolutions = [
  { value: 1, label: '关闭' },
  { value: 2, label: '效率档' },
  { value: 3, label: '质量档' },
] as const;
export function sourceAspectFromSetting(value: string): SourceAspectMode {
  return value === 'cover'
    ? 2
    : value === 'stretch'
      ? 3
      : value === '4:3'
        ? 4
        : 1;
}
export function sourceAspectResizeMode(value: SourceAspectMode) {
  return value === 2
    ? 'cover'
    : value === 3 || value === 4
      ? 'stretch'
      : 'contain';
}
/** Original ordered menu expression; choices only change current controller
 * state. Destinations retain their own independent UI/transport acceptance. */
export function sourcePlayerMenuItems(
  state: SourcePlayerMenuState,
  actions: SourcePlayerMenuActions,
  kind: PlayerMenuKind = 'more',
): MaterialMenuItem[] {
  const aspect = aspects.map(v => ({
      label: v.label,
      selected: state.aspect === v.value,
      onPress: () => actions.aspect(v.value),
    })),
    speed = speeds.map(v => ({
      label: `${Number.isInteger(v) ? v.toFixed(1) : v}x`,
      selected: state.rate === v,
      onPress: () => actions.rate(v),
    })),
    superResolution = resolutions.map(v => ({
      label: v.label,
      selected: state.superResolution === v.value,
      onPress: () => actions.superResolution(v.value),
    }));
  if (kind === 'aspect') return aspect;
  if (kind === 'speed') return speed;
  if (kind === 'super') return superResolution;
  const destination = (label: string, value: PlayerMenuDestination) => ({
    label,
    onPress: () => actions.destination(value),
  });
  const formatted =
    state.timer.remaining > 0
      ? `${String(Math.trunc(state.timer.remaining / 60)).padStart(2, '0')}:${String(state.timer.remaining % 60).padStart(2, '0')}`
      : '';
  return [
    ...(state.compact
      ? [
          { label: '视频比例', children: aspect },
          { label: '倍速', children: speed },
          { label: '超分辨率', children: superResolution },
          destination('一起看', 'sync'),
        ]
      : []),
    destination('弹幕切换', 'source'),
    ...(state.compact ? [destination('弹幕设置', 'settings')] : []),
    destination('视频详情', 'info'),
    destination('远程投屏', 'cast'),
    destination('外部播放', 'external'),
    {
      label: formatted ? `定时关闭 (${formatted})` : '定时关闭',
      children: [
        {
          label: '不开启',
          selected: !state.timer.active,
          onPress: () => actions.timer(0),
        },
        ...[15, 30, 60].map(minutes => ({
          label: `${minutes} 分钟`,
          selected: state.timer.minutes === minutes,
          onPress: () => actions.timer(minutes),
        })),
        { label: '自定义', onPress: actions.customTimer },
      ],
    },
    ...(!state.compact ? [destination('一起看', 'sync')] : []),
  ];
}

/** Source remote action always pauses first and resumes after the destination
 * completes only when the original panel still exists and was playing. */
export async function runSourceRemoteMenuAction({
  playing,
  pause,
  resume,
  isCurrent,
  show,
}: {
  playing: boolean;
  pause: () => void;
  resume: () => void;
  isCurrent: () => boolean;
  show: () => Promise<void>;
}) {
  pause();
  try {
    await show();
  } finally {
    if (isCurrent() && playing) resume();
  }
}
