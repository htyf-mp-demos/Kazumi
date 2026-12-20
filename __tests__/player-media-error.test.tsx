import Renderer from 'react-test-renderer';
import { ScrollView, StyleSheet } from 'react-native';
import { SourceMediaError } from '@/components/SourceMediaError';
import { StateIconBadge } from '@/components/StateIconBadge';
import { FlutterText } from '@/components/FlutterText';
import { materialPalette } from '@/theme/colors';
import { useSettingsStore } from '@/stores/settings-store';

jest.mock('@/components/FlutterText', () => ({ FlutterText: () => null }));
jest.mock('@/components/AppIcon', () => ({ AppIcon: () => null }));

test.each(['dark', 'light'] as const)('media error is dark and scrolls without truncation in %s mode', async mode => {
  const settings = useSettingsStore.getState();
  const previous = settings.settings.themeMode;
  const message = '播放器错误详情\n'.repeat(24);
  let tree!: Renderer.ReactTestRenderer;
  try {
    settings.set('themeMode', mode);
    await Renderer.act(async () => {
      tree = Renderer.create(<SourceMediaError message={message} />);
    });
    const theme = materialPalette(settings.settings.themeColor, mode === 'dark');
    const media = materialPalette(theme.primary, true);
    const scroll = tree.root.findByType(ScrollView);
    expect(StyleSheet.flatten(scroll.props.style).backgroundColor).toBe('#000');
    expect(scroll.findByType(StateIconBadge).props).toMatchObject({
      icon: 'videocamOffOutlined', size: 48, iconSize: 24,
      foreground: media.onErrorContainer, background: media.errorContainer,
    });
    const [title, body] = scroll.findAllByType(FlutterText);
    expect(title.props).toMatchObject({
      children: '暂时无法播放', accessibilityRole: 'header',
      accessibilityLiveRegion: 'polite', variant: 'titleMedium',
      style: { color: media.text },
    });
    expect(body.props.children).toBe(message);
    expect(body.props.numberOfLines).toBeUndefined();
    expect(body.props.style.color).toBe(media.textSecondary);
  } finally {
    await Renderer.act(async () => tree?.unmount());
    settings.set('themeMode', previous);
  }
});
