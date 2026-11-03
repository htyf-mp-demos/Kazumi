import { useSettingsStore } from '@/stores/settings-store';

export const accelerationModes = {
  bangumiAcceleration: [
    { value: 'direct', label: '直连', description: '访问官方接口' },
    {
      value: 'ech',
      label: 'ECH',
      description: '启用加密握手',
      unavailable: true,
    },
    { value: 'mirror', label: '镜像', description: '镜像接口（默认）' },
  ],
  rulesMirror: [
    { value: 'ghProxy', label: 'gh-proxy', description: '默认镜像' },
    { value: 'ghfast', label: 'ghfast', description: '备用镜像' },
    { value: 'gitcode', label: 'GitCode', description: '国内镜像' },
    { value: 'direct', label: '直连', description: '访问 GitHub' },
  ],
  imageAcceleration: [
    { value: 'direct', label: '直连', description: '加载原始图片' },
    {
      value: 'ech',
      label: 'ECH',
      description: '加密握手（推荐）',
      unavailable: true,
    },
    { value: 'mirror', label: '镜像', description: '使用图片镜像' },
  ],
} as const;
export type AccelerationSetting = keyof typeof accelerationModes;
export function accelerationLabel(key: AccelerationSetting) {
  const value = useSettingsStore.getState().settings[key];
  return (
    accelerationModes[key].find(mode => mode.value === value)?.label ?? '直连'
  );
}
export function rulesRepoUrl(url: string) {
  const root = 'https://raw.githubusercontent.com/Predidit/KazumiRules/main/';
  if (!url.startsWith(root)) return url;
  switch (useSettingsStore.getState().settings.rulesMirror) {
    case 'ghProxy':
      return `https://gh-proxy.org/${url}`;
    case 'ghfast':
      return `https://ghfast.top/${url}`;
    case 'gitcode':
      return `https://raw.gitcode.com/gh_mirrors/ka/KazumiRules/raw/main/${url.slice(root.length)}`;
    default:
      return url;
  }
}
export function bangumiPublicUrl(url: string) {
  const mode = useSettingsStore.getState().settings.bangumiAcceleration;
  const uri = new URL(url);
  if (!['api.bgm.tv', 'next.bgm.tv'].includes(uri.hostname)) return url;
  if (mode === 'ech')
    throw new Error('当前宿主暂不支持 ECH，请在网络设置中选择直连或镜像。');
  return mode === 'mirror'
    ? `https://api.kazumi.fyi${uri.pathname}${uri.search}`
    : url;
}
export function acceleratedImageUrl(url: string) {
  const uri = new URL(url);
  const bangumi =
    uri.hostname === 'lain.bgm.tv' ||
    (uri.hostname === 'api.bgm.tv' &&
      /^\/v0\/(subjects|characters|persons)\/[1-9]\d*\/image$/.test(
        uri.pathname,
      ));
  if (!bangumi) return url;
  const mode = useSettingsStore.getState().settings.imageAcceleration;
  if (mode === 'ech')
    throw new Error('当前宿主暂不支持 ECH，请选择图片直连或镜像。');
  if (mode !== 'mirror') return url;
  return `https://wsrv.nl/?url=${encodeURIComponent(uri.host + uri.pathname + uri.search)}${uri.pathname.toLowerCase().endsWith('.gif') ? '&n=-1' : ''}`;
}
