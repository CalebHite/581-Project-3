import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { SafeAreaView, StyleSheet } from 'react-native';
import { HomeScreen } from './src/screens/HomeScreen';
import { PersonScanScreen } from './src/screens/PersonScanScreen';
import { ScanModelViewerScreen } from './src/screens/ScanModelViewerScreen';
import { TattooLibraryScreen } from './src/screens/TattooLibraryScreen';
import { getLastScanUrl, setLastScanUrl } from './src/services/lastScan';
import { applyNetworkRestriction } from './src/services/privacy';
import { colors } from './src/theme';

applyNetworkRestriction();

type Screen = 'home' | 'personScan' | 'scanViewer' | 'tattooLibrary';

export default function App() {
  const [screen, setScreen] = useState<Screen>('home');
  const [scanModelUrl, setScanModelUrl] = useState<string | null>(null);

  useEffect(() => {
    void getLastScanUrl().then((url) => url && setScanModelUrl((cur) => cur ?? url));
  }, []);

  return (
    <SafeAreaView style={styles.root}>
      <StatusBar style="light" />
      {screen === 'scanViewer' && scanModelUrl && (
        <ScanModelViewerScreen modelUrl={scanModelUrl} onBack={() => setScreen('home')} />
      )}
      {screen === 'personScan' && (
        <PersonScanScreen
          onBack={() => setScreen('home')}
          onModelReady={(url) => {
            setScanModelUrl(url);
            void setLastScanUrl(url);
            setScreen('scanViewer');
          }}
        />
      )}
      {screen === 'tattooLibrary' && <TattooLibraryScreen onBack={() => setScreen('home')} />}
      {screen === 'home' && (
        <HomeScreen
          onStartPersonScan={() => setScreen('personScan')}
          onOpenLastScan={scanModelUrl ? () => setScreen('scanViewer') : undefined}
          onOpenTattoos={() => setScreen('tattooLibrary')}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({ root: { flex: 1, backgroundColor: colors.bg } });
