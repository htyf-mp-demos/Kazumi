import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { appStorage } from '@/services/storage';

/** 源 SettingsKeys 的移动端默认值；秒/ms 单位与字段名约定一致。 */
export const defaultSettings = {
  ruleRepositoryUrl: '',
  themeMode: 'system' as 'system' | 'light' | 'dark',
  themeColor: '#4caf50',
  oledEnhance: false,
  useSystemFont: false,
  defaultStartupPage: 'Popular' as 'Popular' | 'Timeline' | 'Collect' | 'My',
  showRating: true,
  defaultCollectLayout: 'list' as 'list' | 'grid',
  defaultPlaySpeed: 1,
  defaultShortcutForwardPlaySpeed: 2,
  defaultAspectRatioType: 'contain' as 'contain' | 'cover' | 'stretch' | '4:3',
  autoPlay: true,
  autoPlayNext: true,
  forceAdBlocker: false,
  syncPlayEndPoint: 'syncplay.pl:8996',
  syncPlayUserName: '',
  playResume: true,
  privateMode: false,
  backgroundPlayback: false,
  lowMemoryPolicy: 'auto' as 'auto' | 'always' | 'never',
  brightnessVolumeGesture: true,
  showPlayerError: false,
  defaultSuperResolutionMode: 1 as 1 | 2 | 3,
  superResolutionShader: 1 as 1 | 2,
  playerDisableAnimations: false,
  buttonSkipTime: 80 as number | string,
  arrowKeySkipTime: 10,
  playerControllerLayerDisappearTime: 4000,
  defaultVolume: 1,
  playerMuted: false,
  timelineNotShowAbandonedBangumis: false,
  timelineNotShowWatchedBangumis: false,
  timelineOnlyShowWatchingBangumis: false,
  downloadParallelEpisodes: 2,
  downloadParallelSegments: 3,
  downloadDanmaku: true,
  danmakuEnabledByDefault: false,
  danmakuOpacity: 1,
  danmakuFontSize: 16,
  danmakuArea: 1,
  danmakuDuration: 8,
  danmakuTimeOffset: 0,
  danmakuTop: true,
  danmakuScroll: true,
  danmakuBottom: false,
  danmakuColor: true,
  danmakuDeduplication: false,
  danmakuBorder: true,
  danmakuBorderSize: 1.5,
  danmakuLineHeight: 1.6,
  danmakuFontWeight: 4,
  danmakuMassive: false,
  danmakuFollowSpeed: true,
  pauseOnDanmakuEdit: true,
  danmakuBiliBiliSource: true,
  danmakuGamerSource: true,
  danmakuDanDanSource: true,
  danmakuShield: [] as string[],
  danmakuShieldSyncDeviceId: '',
  danmakuShieldSyncState: '',
  danmakuShieldSyncCorruptState: '',
  danmakuChConvert: 0,
  dandanAppId: '',
  dandanAppKey: '',
  bangumiAccessToken: '',
  bangumiUsername: '',
  bangumiNickname: '',
  bangumiSyncEnable: false,
  bangumiImmediateSyncToastEnable: true,
  bangumiSyncPriority: 'local' as 'local' | 'remote' | 'newest',
  webDavEnable: false,
  webDavURL: '',
  webDavUsername: '',
  webDavPassword: '',
  webDavEnableHistory: false,
  webDavEnableCollect: false,
  webDavEnableDanmakuShield: false,
  onboardingCompleted: false,
  checkPluginUpdateOnStartup: true,
  bangumiAcceleration: 'mirror' as 'direct' | 'ech' | 'mirror',
  rulesMirror: 'ghProxy' as 'ghProxy' | 'ghfast' | 'gitcode' | 'direct',
  // Native ECH is unavailable in HTYF; a working image mirror is the default.
  imageAcceleration: 'mirror' as 'direct' | 'ech' | 'mirror',
  sourceAliases: {} as Record<string, string>,
  searchHistory: [] as string[],
};
export type AppSettings = typeof defaultSettings;

/** Keep category reset atomic; it must not reset accounts or other preferences. */
export const playerSettingKeys = [
  'defaultPlaySpeed',
  'defaultShortcutForwardPlaySpeed',
  'defaultAspectRatioType',
  'autoPlay',
  'autoPlayNext',
  'forceAdBlocker',
  'syncPlayEndPoint',
  'syncPlayUserName',
  'playResume',
  'privateMode',
  'backgroundPlayback',
  'lowMemoryPolicy',
  'brightnessVolumeGesture',
  'showPlayerError',
  'defaultSuperResolutionMode',
  'superResolutionShader',
  'playerDisableAnimations',
  'buttonSkipTime',
  'arrowKeySkipTime',
  'playerControllerLayerDisappearTime',
] as const satisfies readonly (keyof AppSettings)[];

export const danmakuSettingKeys = [
  'danmakuEnabledByDefault',
  'danmakuOpacity',
  'danmakuFontSize',
  'danmakuArea',
  'danmakuDuration',
  'danmakuTimeOffset',
  'danmakuTop',
  'danmakuScroll',
  'danmakuBottom',
  'danmakuColor',
  'danmakuDeduplication',
  'danmakuBorder',
  'danmakuBorderSize',
  'danmakuLineHeight',
  'danmakuFontWeight',
  'danmakuMassive',
  'danmakuFollowSpeed',
  'pauseOnDanmakuEdit',
  'danmakuBiliBiliSource',
  'danmakuGamerSource',
  'danmakuDanDanSource',
  'danmakuChConvert',
] as const satisfies readonly (keyof AppSettings)[];

/** 设置立即写入 MMKV；凭据只在明确触发登录/同步时使用，不输出到日志。 */
export const useSettingsStore = create<{
  settings: AppSettings;
  set: <K extends keyof AppSettings>(key: K, value: AppSettings[K]) => void;
  reset: () => void;
  resetPlayer: () => void;
  resetDanmaku: (compactLayout?: boolean) => void;
}>()(
  persist(
    set => ({
      settings: { ...defaultSettings },
      set: (key, value) =>
        set(state => ({ settings: { ...state.settings, [key]: value } })),
      reset: () => set({ settings: { ...defaultSettings } }),
      resetDanmaku: (compactLayout = true) =>
        set(state => ({
          settings: {
            ...state.settings,
            ...Object.fromEntries(
              danmakuSettingKeys.map(key => [key, defaultSettings[key]]),
            ),
            danmakuFontSize: compactLayout ? 16 : 25,
          },
        })),
      resetPlayer: () =>
        set(state => ({
          settings: {
            ...state.settings,
            ...Object.fromEntries(
              playerSettingKeys.map(key => [key, defaultSettings[key]]),
            ),
          },
        })),
    }),
    {
      name: 'kazumi-settings',
      storage: createJSONStorage(() => appStorage),
      merge: (saved, current) => ({
        ...current,
        settings: {
          ...defaultSettings,
          ...(saved as { settings?: Partial<AppSettings> })?.settings,
        },
      }),
    },
  ),
);
