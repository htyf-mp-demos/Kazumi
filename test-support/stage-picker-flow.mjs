// Only transform a disposable copy, never the app checkout or release bundle.
import fs from 'node:fs';
import path from 'node:path';
const root = fs.realpathSync('.');
if (
  !root.startsWith(fs.realpathSync('/tmp') + '/kazumi-') ||
  fs.existsSync('.git') ||
  !fs.lstatSync('node_modules').isSymbolicLink()
) {
  throw Error('Use an isolated temporary fixture checkout');
}
function change(file, before, after) {
  const content = fs.readFileSync(path.join(root, file), 'utf8');
  if (content.split(before).length !== 2)
    throw Error(file + ': unexpected fixture target');
  fs.writeFileSync(file, content.replace(before, after));
}
const id = 'htyfappfdee60c7512d0b292a63f252e8e64f16';
const testId = 'htyfapp72bd836db9354b438ec4e06071b62c88';
change('app.json', id, testId);
change('app.json', '"name": "Kazumi"', '"name": "Picker Flow Fixture"');
change('src/services/storage.ts', id, testId);
change(
  'src/collector/CollectorProvider.tsx',
  '  const value = useMemo<CollectorContextValue>',
  `
  const fixtureEngine = useCallback(() => Object.assign(getRuleEngine(), {
    search: async rule => ({pluginName:rule.name,data:[{name:'Rotation video',src:'/fixture'}]}),
    fetchRoads: async () => {
      await new Promise(resolve => setTimeout(resolve, 600));
      return [{name:'Local',data:['/1','/2'],identifier:['1','2']}];
    },
    resolveVideo: async () => ({url:'http://127.0.0.1:8901/test.mp4',headers:{}}),
  }), [getRuleEngine]);
  const value = useMemo<CollectorContextValue>`,
);
change(
  'src/collector/CollectorProvider.tsx',
  '({ bindSniffer, getRuleEngine })',
  '({ bindSniffer, getRuleEngine: fixtureEngine })',
);
change(
  'src/hooks/useSubjectDetails.ts',
  'fetchSubject: loadAccountInterest ? fetchPublicBangumiSubject : fetchBangumiSubject',
  'fetchSubject: async () => initial',
);
change(
  'src/navigation/RootNavigator.tsx',
  'name="Info" component={InfoScreen}',
  `name="Info" component={InfoScreen} initialParams={{bangumi:{
 id: 999999, name:'Rotation', nameCn:'旋转测试', type:2, summary:'Local MP4', airDate:'', airWeekday:0, rank:0, images:{}, tags:[], ratingScore:0, eps:2
}}}`,
);
fs.writeFileSync(
  'src/index.tsx',
  `
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { BottomSheetModalProvider } from '@gorhom/bottom-sheet';
import { SourceThemeProvider } from '@/theme/SourceThemeProvider';
import { CollectorProvider } from '@/collector';
import { RootNavigator } from '@/navigation/RootNavigator';
import { usePluginStore } from '@/stores/plugin-store';
import { createEmptyPluginRule } from '@/collector/models/plugin-rule';
import { DialogHost } from '@/components/DialogHost';
import { PageOverlayHost } from '@/components/PageOverlay';
usePluginStore.setState({installedRules:[{...createEmptyPluginRule(),name:'Local',baseURL:'http://127.0.0.1:8901'}]});
export function App(){
 return <SourceThemeProvider><SafeAreaProvider><GestureHandlerRootView style={{flex:1}}>
 <CollectorProvider><BottomSheetModalProvider>
 <RootNavigator initialRouteName="Info"/><DialogHost/><PageOverlayHost/>
 </BottomSheetModalProvider></CollectorProvider>
 </GestureHandlerRootView></SafeAreaProvider></SourceThemeProvider>
}
export default App;
`,
);
