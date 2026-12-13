/*
 * Name:         App.tsx
 * Description:  Root of the StyleView app. Remembers which screen is showing and
 *               the URL of the current 3D scan. Screens are swapped with that
 *               state; the app does not use a URL router.
 * Programmer:   Caleb Hite
 * Created:      2026-11-09
 * Revisions:    2026-12-06  Tattoo library screen and reopen-last-scan.
 *               2026-12-13  Full prologue, block summaries, and inline comments.
 * Preconditions:  Expo has registered this component (see index.ts).
 * Postconditions: One screen fills the safe area. A finished scan is saved so
 *                 Home can open it again without a new capture.
 * Errors:       A missing saved scan is ignored; getLastScanUrl returns null.
 */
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

// Block: lock the production web app to the scan backend before any screen renders.
applyNetworkRestriction();

type Screen = 'home' | 'personScan' | 'scanViewer' | 'tattooLibrary';

export default function App() {
  const [screen, setScreen] = useState<Screen>('home');
  const [scanModelUrl, setScanModelUrl] = useState<string | null>(null);

  // Block: restore the previous model, but do not overwrite a scan started this session.
  useEffect(() => {
    void getLastScanUrl().then((url) => url && setScanModelUrl((cur) => cur ?? url));
  }, []);

  return (
    <SafeAreaView style={styles.root}>
      <StatusBar style="light" />
      {/* Block: the viewer needs a model URL; otherwise stay off this screen. */}
      {screen === 'scanViewer' && scanModelUrl && (
        <ScanModelViewerScreen modelUrl={scanModelUrl} onBack={() => setScreen('home')} />
      )}
      {screen === 'personScan' && (
        <PersonScanScreen
          onBack={() => setScreen('home')}
          onModelReady={(url) => {
            // Block: keep the new model, remember it, then open the viewer.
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
