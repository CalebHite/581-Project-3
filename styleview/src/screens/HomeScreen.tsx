/*
 * Name:         HomeScreen.tsx
 * Description:  First screen. Starts a person scan, reopens the last model, or
 *               opens the tattoo library. Also lists the Mac setup the scan needs.
 * Programmer:   Caleb Hite
 * Created:      2026-11-09
 * Revisions:    2026-12-06  Last-scan and tattoo-library actions.
 *               2026-12-13  Full prologue, block summaries, and inline comments.
 * Preconditions:  Parent supplies the navigation callbacks. onOpenLastScan is
 *                 omitted when no model has been saved.
 * Postconditions: Renders the title, the actions that apply, and the resolved API URL.
 * Errors:       None thrown. Navigation errors belong to the parent.
 */
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Button } from '../components/Button';
import { API_URL } from '../config';
import { colors } from '../theme';

type Props = {
  onStartPersonScan: () => void;
  /** Present when a previous scan can be reopened. */
  onOpenLastScan?: () => void;
  onOpenTattoos: () => void;
};

/** Home actions and the short checklist for the Mac backend. */
export function HomeScreen({ onStartPersonScan, onOpenLastScan, onOpenTattoos }: Props) {
  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.title}>StyleView</Text>
      <Text style={styles.sub}>
        Orbit photos around a still person → Apple Photogrammetry on your Mac → 3D model you can try tattoos on.
      </Text>

      <Button label="Scan person" onPress={onStartPersonScan} />
      {/* Block: hide reopen until App has a model URL from this session or storage. */}
      {onOpenLastScan && (
        <Button label="Open last scan & try tattoos" variant="secondary" onPress={onOpenLastScan} />
      )}
      <Button label="Tattoo library" variant="secondary" onPress={onOpenTattoos} />

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Before you scan</Text>
        <Text style={styles.body}>
          1. Build the CLI: cd backend/native && swift build -c release{'\n'}
          2. Start backend: cd backend && npm run dev (port 3001){'\n'}
          3. Same Wi‑Fi for phone + Mac. Set EXPO_PUBLIC_API_URL in styleview/.env if needed.
        </Text>
        <Text style={styles.meta}>API: {API_URL}</Text>
        <Text style={styles.body}>
          Reconstruction usually takes several minutes. See README.md in the repo root for full setup.
        </Text>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 20, gap: 16, maxWidth: 560, width: '100%', alignSelf: 'center' },
  title: { color: colors.text, fontSize: 34, fontWeight: '800', marginTop: 24 },
  sub: { color: colors.muted, fontSize: 17, lineHeight: 24 },
  card: { backgroundColor: colors.card, borderRadius: 12, padding: 16, gap: 10, marginTop: 8 },
  cardTitle: { color: colors.text, fontSize: 18, fontWeight: '700' },
  body: { color: colors.muted, fontSize: 15, lineHeight: 22 },
  meta: { color: colors.text, fontSize: 13, fontFamily: 'monospace' },
});
