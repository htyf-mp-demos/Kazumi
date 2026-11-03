import type { RefObject } from 'react';
import type { TextInput, View } from 'react-native';
import { SourceOutlinedField } from '@/components/SourceOutlinedField';
export function ImageUrlField(props: {
  value: string;
  busy: boolean;
  onChange: (value: string) => void;
  onSubmit: () => void;
  onPaste: () => void;
  inputRef: RefObject<TextInput | null>;
  tapRegionRef?: RefObject<View | null>;
}) {
  const { busy, onPaste, ...field } = props;
  return (
    <SourceOutlinedField
      {...field}
      readOnly={busy}
      onSuffixPress={onPaste}
      labelText="图片链接"
      suffixLabel="粘贴图片链接"
      helperGap={8}
      helperPadding={0}
      helperText="使用可直接访问的 HTTP 或 HTTPS 图片地址"
    />
  );
}
