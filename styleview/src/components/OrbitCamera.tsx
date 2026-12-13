/*
 * Name:         OrbitCamera.tsx
 * Description:  Native camera used while walking around a person. Exposes snap()
 *               so the scan screen can save a still without owning the camera view.
 * Programmer:   Caleb Hite
 * Created:      2026-11-16
 * Revisions:    2026-12-13  Full prologue, block summaries, and inline comments.
 * Preconditions:  iOS or Android with the Expo camera module. Web uses
 *                 OrbitCamera.web.tsx instead.
 * Postconditions: With permission, a back-camera preview fills the frame.
 *                 snap() returns a local photo URI, or null if capture fails.
 * Errors:       A capture failure is reported through onError and snap returns null.
 */
import { CameraView, useCameraPermissions } from 'expo-camera';
import { forwardRef, useImperativeHandle, useRef } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Button } from './Button';
import { colors } from '../theme';

export type OrbitCameraHandle = {
  snap: () => Promise<string | null>;
};

type Props = { onError?: (msg: string) => void };

/** Back-camera preview plus a snap() handle for orbit and single-shot capture. */
export const OrbitCamera = forwardRef<OrbitCameraHandle, Props>(function OrbitCamera({ onError }, ref) {
  const cam = useRef<CameraView>(null);
  const [permission, requestPermission] = useCameraPermissions();

  // Block: parent calls snap(); this view keeps the camera instance.
  useImperativeHandle(ref, () => ({
    snap: async () => {
      try {
        const photo = await cam.current?.takePictureAsync({ quality: 0.86 });
        return photo?.uri ?? null;
      } catch (e: any) {
        onError?.(e?.message ?? 'Capture failed');
        return null;
      }
    },
  }));

  // Block: permission hook has not answered yet.
  if (!permission) return <Text style={styles.muted}>Checking camera…</Text>;

  // Block: explain the need and offer the system permission prompt.
  if (!permission.granted) {
    return (
      <View style={styles.pad}>
        <Text style={styles.muted}>Camera access is required to scan a person.</Text>
        <Button label="Allow camera" onPress={requestPermission} />
      </View>
    );
  }

  return <CameraView ref={cam} style={styles.fill} facing="back" />;
});

const styles = StyleSheet.create({
  fill: { flex: 1, minHeight: 360 },
  pad: { flex: 1, justifyContent: 'center', padding: 16, gap: 12 },
  muted: { color: colors.muted, textAlign: 'center' },
});
