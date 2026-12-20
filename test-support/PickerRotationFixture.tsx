// Isolated simulator entry. No Kazumi routes, account data or onboarding writes.
import type { StackScreenProps } from '@react-navigation/stack';
type Routes = { Info: undefined; SourcePicker: undefined; Player: undefined };
import { View, Button, Text, useWindowDimensions } from 'react-native';
import { useState } from 'react';
import { NavigationContainer, useIsFocused } from '@react-navigation/native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import {
  BottomSheetModalProvider,
  BottomSheetView,
} from '@gorhom/bottom-sheet';
import Video from 'react-native-video';
import { createSourceStackNavigator } from '@/navigation/createSourceStackNavigator';
import {
  adaptiveSheetOptions,
  playerPageOptions,
  sourcePageCardStyle,
} from '@/navigation/source-stack-adapter';
import { SourcePickerSheet } from '@/components/SourcePickerSheet';
import { ScreenHeader } from '@/components/ScreenHeader';
import { SourceThemeProvider } from '@/theme/SourceThemeProvider';
import {
  lockPlayerLandscape,
  restorePlayerPortrait,
} from '@/services/player-orientation';

const Stack = createSourceStackNavigator<Routes>();
function Info({ navigation }: StackScreenProps<Routes, 'Info'>) {
  return (
    <View
      style={{
        flex: 1,
        backgroundColor: '#8eeaea',
        borderRightWidth: 14,
        borderColor: '#ffb136',
      }}
    >
      <ScreenHeader title="Info" right={<Text>•••</Text>} />
      <Button
        title="Open sheet"
        onPress={() => navigation.push('SourcePicker')}
      />
    </View>
  );
}
function Picker({ navigation }: StackScreenProps<Routes, 'SourcePicker'>) {
  const focused = useIsFocused();
  return (
    <BottomSheetModalProvider>
      <SourcePickerSheet
        visible
        active={focused}
        description="iOS rotation fixture"
        onClose={() => navigation.goBack()}
      >
        <BottomSheetView>
          <Button title="Play" onPress={() => navigation.push('Player')} />
        </BottomSheetView>
      </SourcePickerSheet>
    </BottomSheetModalProvider>
  );
}
function Player({ navigation }: StackScreenProps<Routes, 'Player'>) {
  const [status, setStatus] = useState('Loading');
  const { width, height } = useWindowDimensions();
  return (
    <View
      style={{ flex: 1, backgroundColor: 'white', justifyContent: 'center' }}
    >
      <Video
        source={{ uri: 'http://127.0.0.1:8901/test.mp4' }}
        style={{ height: 160 }}
        repeat
        muted
        onProgress={() => setStatus('Playing')}
        onError={() => setStatus('Error')}
      />
      <Text>
        {status} {width} × {height}
      </Text>
      <Button title="Landscape" onPress={() => lockPlayerLandscape()} />
      <Button title="Portrait" onPress={() => restorePlayerPortrait()} />
      <Button
        title="Return"
        onPress={async () => {
          await restorePlayerPortrait();
          navigation.goBack();
        }}
      />
    </View>
  );
}
export function App() {
  return (
    <SourceThemeProvider>
      <SafeAreaProvider>
        <GestureHandlerRootView style={{ flex: 1 }}>
          <NavigationContainer>
            <Stack.Navigator
              screenOptions={{
                headerShown: false,
                cardStyleInterpolator: sourcePageCardStyle,
              }}
            >
              <Stack.Screen name="Info" component={Info} />
              <Stack.Screen
                name="SourcePicker"
                component={Picker}
                options={adaptiveSheetOptions}
              />
              <Stack.Screen
                name="Player"
                component={Player}
                options={playerPageOptions(true)}
              />
            </Stack.Navigator>
          </NavigationContainer>
        </GestureHandlerRootView>
      </SafeAreaProvider>
    </SourceThemeProvider>
  );
}
export default App;
