/*
 * Name:         PersonScanScreen.tsx
 * Description:  Guided orbit capture. The person stays still while the camera
 *               walks a circle. Photos are sent to the Mac for Photogrammetry.
 * Programmer:   Caleb Hite
 * Created:      2026-11-16
 * Revisions:    2026-12-06  Retake-last replaces only the newest photo.
 *               2026-12-13  Full prologue, block summaries, and inline comments.
 * Preconditions:  Backend is reachable at API_URL. Camera permission is granted
 *                 inside OrbitCamera.
 * Postconditions: onModelReady receives an absolute USDZ URL after a successful
 *                 build. Leaving the screen stops the orbit timer.
 * Errors:       Status and reconstruct failures are shown in the error text.
 *               A failed retake leaves the existing photos unchanged.
 */
import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { Button } from '../components/Button';
import { OrbitCamera, type OrbitCameraHandle } from '../components/OrbitCamera';
import { API_URL } from '../config';
import { fetchScanStatus, modelAbsoluteUrl, reconstructPersonScan, type ScanStatus } from '../services/scanApi';
import { colors } from '../theme';

const TARGET = 24;
const SNAP_MS = 1100;

type Props = {
  onBack: () => void;
  onModelReady: (modelUrl: string) => void;
};

/** Capture controls, progress ring, and the reconstruct action. */
export function PersonScanScreen({ onBack, onModelReady }: Props) {
  const cameraRef = useRef<OrbitCameraHandle>(null);
  const [status, setStatus] = useState<ScanStatus | null>(null);
  const [shots, setShots] = useState<string[]>([]);
  const [scanning, setScanning] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  // Block: one retake at a time, and orbit/single-shot wait until it finishes.
  const retakeLock = useRef(false);

  // Block: learn the photo minimum from the backend, or explain why it is unreachable.
  useEffect(() => {
    fetchScanStatus()
      .then(setStatus)
      .catch(() => {
        setStatus(null);
        setErr(`Cannot reach backend at ${API_URL}. See README.md (backend on :3001, same Wi‑Fi, styleview/.env).`);
      });
  }, []);

  // Block: do not keep snapping after this screen unmounts.
  useEffect(() => {
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, []);

  /** Append one photo. A missed frame is ignored. */
  const snap = async () => {
    const uri = await cameraRef.current?.snap();
    if (uri) setShots((s) => [...s, uri]);
  };

  /**
   * Replace only the newest photo. The new picture is taken first, so a failed
   * capture does not delete the photo the user already has.
   */
  const retakeLast = async () => {
    if (scanning || busy || retakeLock.current || shots.length === 0) return;
    retakeLock.current = true;
    setErr(null);
    try {
      const uri = await cameraRef.current?.snap();
      if (!uri) return;
      setShots((s) => (s.length === 0 ? s : [...s.slice(0, -1), uri]));
    } finally {
      retakeLock.current = false;
    }
  };

  /** Take one photo now, then another about once a second until Stop. */
  const startOrbit = () => {
    if (retakeLock.current) return;
    setErr(null);
    setScanning(true);
    void snap();
    intervalRef.current = setInterval(() => void snap(), SNAP_MS);
  };

  /** Stop the timer and take one last frame so the end of the circle is included. */
  const stopOrbit = () => {
    setScanning(false);
    if (intervalRef.current) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
    void snap();
  };

  /** Upload the set and hand the finished model URL back to App. */
  const build = async () => {
    setBusy(true);
    setErr(null);
    try {
      const result = await reconstructPersonScan(shots);
      onModelReady(modelAbsoluteUrl(result.modelUrl));
    } catch (e: any) {
      setErr(e?.message ?? 'Build failed');
    } finally {
      setBusy(false);
    }
  };

  // Block: ring circumference is 2 * pi * 45 ≈ 283. Offset shrinks as photos arrive.
  const progress = Math.min(1, shots.length / TARGET);
  const ringOffset = 283 * (1 - progress);

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <View style={styles.header}>
        <Button label="Back" variant="secondary" onPress={onBack} />
        <Text style={styles.title}>Scan person</Text>
      </View>

      <Text style={styles.body}>
        The person stands still. Walk a full circle with your {Platform.OS === 'web' ? 'camera' : 'phone'}, keeping them
        in frame. Photos upload to your Mac for Apple Photogrammetry.
      </Text>

      {status && (
        <Text style={styles.meta}>
          Backend: {status.macOS ? 'macOS ✓' : 'needs macOS'} · min {status.minPhotos} photos · target {TARGET}
        </Text>
      )}

      <View style={styles.preview}>
        <OrbitCamera ref={cameraRef} onError={setErr} />
        <View style={styles.ring} pointerEvents="none">
          <Svg width={100} height={100}>
            <Circle cx={50} cy={50} r={45} stroke="#333" strokeWidth={6} fill="none" />
            <Circle
              cx={50}
              cy={50}
              r={45}
              stroke={colors.accent}
              strokeWidth={6}
              fill="none"
              strokeDasharray={283}
              strokeDashoffset={ringOffset}
              transform="rotate(-90 50 50)"
            />
          </Svg>
          <Text style={styles.count}>{shots.length}</Text>
        </View>
      </View>

      <View style={styles.row}>
        {!scanning ? (
          <Button label="Start orbit capture" onPress={startOrbit} />
        ) : (
          <Button label="Stop (finish orbit)" onPress={stopOrbit} />
        )}
        <Button
          label="Single shot"
          variant="secondary"
          onPress={() => {
            if (retakeLock.current) return;
            void snap();
          }}
        />
        {/* Block: retake is hidden while the timer is running or a model is building. */}
        {shots.length > 0 && !scanning && !busy && (
          <Button label="Retake last" variant="secondary" onPress={() => void retakeLast()} />
        )}
      </View>

      {shots.length > 0 && !scanning && (
        <Text style={styles.meta}>Retake last replaces the newest photo and keeps the rest.</Text>
      )}

      {shots.length > 0 && (
        <View style={styles.thumbs}>
          {/* Block: last six frames; the newest one gets the accent border. */}
          {shots.slice(-6).map((uri, i, recent) => {
            const isNewest = i === recent.length - 1;
            return (
              <Image
                key={`${shots.length - recent.length + i}-${uri.slice(-12)}`}
                source={{ uri }}
                style={[styles.thumb, isNewest && styles.thumbNewest]}
              />
            );
          })}
        </View>
      )}

      {err && <Text style={styles.err}>{err}</Text>}

      {shots.length >= (status?.minPhotos ?? 10) && (
        <View style={styles.card}>
          {busy ? (
            <ActivityIndicator color={colors.accent} />
          ) : (
            <Button label="Reconstruct 3D model" onPress={() => void build()} />
          )}
        </View>
      )}

      {shots.length > 0 && shots.length < (status?.minPhotos ?? 10) && (
        <Text style={styles.warn}>Capture at least {status?.minPhotos ?? 10} images before reconstructing.</Text>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 20, gap: 14, maxWidth: 560, width: '100%', alignSelf: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 8 },
  title: { color: colors.text, fontSize: 22, fontWeight: '700' },
  body: { color: colors.muted, fontSize: 15, lineHeight: 22 },
  meta: { color: colors.muted, fontSize: 13 },
  preview: { height: 360, borderRadius: 12, overflow: 'hidden', backgroundColor: '#000' },
  ring: { position: 'absolute', top: 12, right: 12, alignItems: 'center' },
  count: { color: colors.text, fontWeight: '700', marginTop: -72, marginBottom: 40 },
  row: { gap: 10 },
  thumbs: { flexDirection: 'row', gap: 6, flexWrap: 'wrap' },
  thumb: { width: 56, height: 72, borderRadius: 6 },
  thumbNewest: { borderWidth: 2, borderColor: colors.accent },
  card: { backgroundColor: colors.card, padding: 16, borderRadius: 12 },
  err: { color: colors.danger },
  warn: { color: colors.muted, fontSize: 14 },
});
