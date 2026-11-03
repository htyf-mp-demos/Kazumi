import { forwardRef } from 'react';
import { Text as NativeText, type TextProps } from 'react-native';
import { useSettingsStore } from '@/stores/settings-store';
/** 全局字体与系统文字缩放入口；源项目的 MiSans 字体由 App 初始化后使用。 */
export const AppText = forwardRef<
  NativeText,
  TextProps & { sourceSystemFont?: boolean }
>(function AppText({ sourceSystemFont, ...props }, ref) {
  const setting = useSettingsStore(
    s => sourceSystemFont ?? s.settings.useSystemFont,
  );
  const system = sourceSystemFont ?? setting;
  return (
    <NativeText
      ref={ref}
      {...props}
      style={[
        system ? undefined : { fontFamily: 'MI_Sans_Regular' },
        props.style,
      ]}
    />
  );
});
