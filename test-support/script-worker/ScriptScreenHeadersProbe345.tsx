import React, { useMemo } from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { createStackNavigator } from '@react-navigation/stack';
import { BottomSheetModalProvider } from '@gorhom/bottom-sheet';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { CollectorProvider } from '@/collector/CollectorProvider';
import { createEmptyPluginRule } from '@/collector/models/plugin-rule';
import { createDefaultDrpy3Runtime } from '@/collector/script/drpy3-assets-default';
import type { RootStackParamList } from '@/navigation/types';
import { PlayerScreen } from '@/screens/PlayerScreen';
import { SourceThemeProvider } from '@/theme/SourceThemeProvider';
import { parseBangumiItem } from '@/types/bangumi';

const code = `export default {
  meta:{title:'headers fixture',host:'https://fixture.test'},
  async play() { return {parse:0,url:'http://127.0.0.1:55164/video.mp4',header:{
    'User-Agent':'KazumiFixture/345',Referer:'https://fixture.test/watch',
    'X-Playback-Token':'local-fixture-345'
  }}; }
};`;
const rule = {
  ...createEmptyPluginRule(), name:'headers345', userAgent:'FallbackAgent',
  referer:'https://fallback.test/', scriptSource:{format:'drpy3' as const, code},
};
const roads = [{name:'line',playFlag:'line',data:['episode'],identifier:['1']}];
const params = {
  bangumi:parseBangumiItem({id:345,name:'Headers fixture'}), rule,
  pluginName:'headers345', roadIndex:0, episodeIndex:0, episodeHref:'episode', roads,
};
const Stack = createStackNavigator<RootStackParamList>();

/** The ordinary PlayerScreen, real Worker and native player; all media is local. */
export function ScriptScreenHeadersProbe345() {
  const config = useMemo(() => createDefaultDrpy3Runtime(
    () => async () => { throw Error('unexpected script network request'); },
  ), []);
  return <GestureHandlerRootView style={{flex:1}}><SafeAreaProvider><SourceThemeProvider>
    <CollectorProvider scriptRuntime={config}><BottomSheetModalProvider><NavigationContainer>
      <Stack.Navigator screenOptions={{headerShown:false}}>
        <Stack.Screen name="Player" component={PlayerScreen} initialParams={params} />
      </Stack.Navigator>
    </NavigationContainer></BottomSheetModalProvider></CollectorProvider>
  </SourceThemeProvider></SafeAreaProvider></GestureHandlerRootView>;
}
