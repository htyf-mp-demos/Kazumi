import { useEffect, useRef, useState } from 'react';
import { FlutterText as Text } from '@/components/FlutterText';
import { PageOverlay } from '@/components/PageOverlay';
import { MaterialButton, TreeDialog } from '@/components/MaterialUi';
import type { CollectDeleteChoice } from '@/services/source-collect-actions';
import { useThemeColors } from '@/theme/colors';
/** Source CollectController's shared delete warning, including Back/mask
 * cancellation. Route disposal resolves the pending operation as cancelled. */
export function useCollectDeleteChoice() {
  const palette = useThemeColors();
  type Prompt = { resolve: (choice: CollectDeleteChoice) => void };
  const pending = useRef<Prompt | null>(null),
    [prompt, setPrompt] = useState<Prompt | null>(null);
  useEffect(
    () => () => {
      pending.current?.resolve('cancel');
      pending.current = null;
    },
    [],
  );
  const chooseDelete = () =>
    new Promise<CollectDeleteChoice>(resolve => {
      if (pending.current) {
        resolve('cancel');
        return;
      }
      const next = { resolve };
      pending.current = next;
      setPrompt(next);
    });
  const finish = (choice: CollectDeleteChoice) => {
    const request = pending.current;
    pending.current = null;
    setPrompt(null);
    request?.resolve(choice);
  };
  return {
    chooseDelete,
    dialog: prompt ? (
      <PageOverlay>
        <TreeDialog
          visible
          title="Bangumi 不支持删除收藏"
          onClose={() => finish('cancel')}
          standardActions
          actions={
            <>
              <MaterialButton
                label="取消"
                kind="text"
                onPress={() => finish('cancel')}
              />
              <MaterialButton
                label="打开网页"
                kind="text"
                onPress={() => finish('openWeb')}
              />
              <MaterialButton
                label="标记为抛弃"
                onPress={() => finish('abandoned')}
              />
            </>
          }
        >
          <Text variant="bodyMedium" style={{ color: palette.text }}>
            因为安全考虑，Bangumi
            未提供删除接口，您可以选择把本地和远端标记为“抛弃”，或者选择仅删除本地收藏并打开网页后手动删除
            Bangumi 数据。
          </Text>
        </TreeDialog>
      </PageOverlay>
    ) : null,
  };
}
