import { useThemeColors } from '@/theme/colors';
import { useCallback, useEffect, useState } from 'react';
import {
  useNavigation,
  useRoute,
  type RouteProp,
} from '@react-navigation/native';
import type { StackNavigationProp } from '@react-navigation/stack';
import { Page, Section, Action, Body } from '@/components/Ui';
import { fetchPublicBangumiSubject } from '@/services/bangumi-api';
import type { RootStackParamList } from '@/navigation/types';
/** 深链只信任数字条目编号，资料加载成功后进入同一个详情流。 */
export function SubjectLinkScreen() {
  useThemeColors();
  const nav = useNavigation<StackNavigationProp<RootStackParamList>>();
  const { id } =
    useRoute<RouteProp<RootStackParamList, 'SubjectLink'>>().params;
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    setError('');
    try {
      if (!/^[1-9]\d*$/.test(id)) {
        throw new Error('番组编号无效');
      }
      const item = await fetchPublicBangumiSubject(id);
      nav.replace('Info', { bangumi: item, loadAccountInterest: true });
    } catch (e) {
      setError(String(e));
    }
  }, [id, nav]);
  useEffect(() => {
    void load();
  }, [load]);
  return (
    <Page title="打开番组">
      <Section title={error ? '加载失败' : '正在加载…'}>
        {error ? (
          <>
            <Body>{error}</Body>
            <Action label="重试" onPress={() => void load()} />
          </>
        ) : (
          <Body>正在获取番组资料</Body>
        )}
      </Section>
    </Page>
  );
}
