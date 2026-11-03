import { useThemeColors } from '@/theme/colors';
import { Linking } from 'react-native';
import { CachedImage as Image } from '@/components/CachedImage';
import { Page, Section, Action, Body } from '@/components/Ui';
/** 保留原项目归属、来源、反馈及开源许可证入口。 */
export function AboutScreen() {
  useThemeColors();
  return (
    <Page settingsPane title="关于 Kazumi">
      <Section title="Kazumi">
        <Image
          source={require('../../assets/images/logo.png')}
          style={{ width: 80, height: 80, alignSelf: 'center' }}
          accessibilityLabel="Kazumi"
        />
        <Body>
          版本 {require('../../app.json').htyf.version}
          \n追寻属于自己的番剧体验。\n基于 Predidit/Kazumi 的红糖云服版本。
        </Body>
        <Action
          label="Kazumi 官网"
          onPress={() => void Linking.openURL('https://kazumi.app/')}
        />
        <Action
          label="源代码与反馈"
          onPress={() =>
            void Linking.openURL('https://github.com/Predidit/Kazumi')
          }
        />
        <Action
          label="开源许可证（GPL-3.0）"
          onPress={() =>
            void Linking.openURL(
              'https://github.com/Predidit/Kazumi/blob/main/LICENSE',
            )
          }
        />
        <Action
          label="红糖云服"
          onPress={() => void Linking.openURL('https://mp.dagouzhi.com/')}
        />
      </Section>
      <Section title="开源致谢">
        <Body>
          Flutter Kazumi · React Native · React Navigation · Zustand · MMKV ·
          react-native-video · react-native-webview · Gorhom Bottom Sheet ·
          Material Color Utilities · MiSans。番组资料由 Bangumi 提供，图片识别由
          trace.moe
          提供，弹幕服务由弹弹play提供。\n本项目不提供视频内容，资源规则由用户自行选择。
        </Body>
        <Action
          label="Bangumi"
          onPress={() => void Linking.openURL('https://bgm.tv/')}
        />
        <Action
          label="trace.moe"
          onPress={() => void Linking.openURL('https://trace.moe/')}
        />
        <Action
          label="MiSans 字体"
          onPress={() => void Linking.openURL('https://hyperos.mi.com/font/')}
        />
      </Section>
    </Page>
  );
}
