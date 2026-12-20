import { useMemo } from 'react';
import { ScrollView } from 'react-native';
import { materialPalette, useThemeColors } from '@/theme/colors';
import { SourceState } from './SourceState';

/** MediaErrorWidget keeps the media surface dark in either application theme. */
export function SourceMediaError({ message }: { message: string }) {
  const { primary } = useThemeColors();
  const palette = useMemo(() => materialPalette(primary, true), [primary]);
  return (
    <ScrollView
      testID="source-media-error"
      style={{ flex: 1, backgroundColor: '#000' }}
      contentContainerStyle={{ flexGrow: 1, justifyContent: 'center' }}
      contentInsetAdjustmentBehavior="never"
    >
      <SourceState
        compact
        error
        palette={palette}
        icon="videocamOffOutlined"
        title="暂时无法播放"
        message={message}
      />
    </ScrollView>
  );
}
