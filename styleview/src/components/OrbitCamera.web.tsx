/*
 * Name:         OrbitCamera.web.tsx
 * Description:  Web stand-in for OrbitCamera. Grabs a JPEG from the live
 *               <video> by drawing the current frame onto a canvas.
 * Programmer:   Caleb Hite
 * Created:      2026-11-16
 * Revisions:    2026-12-13  Full prologue, block summaries, and inline comments.
 * Preconditions:  WebCamera can open the user-facing camera.
 * Postconditions: snap() returns a JPEG data URL of the current frame, or null
 *                 before the video has dimensions.
 * Errors:       Camera errors from WebCamera are shown and forwarded via onError.
 */
import { forwardRef, useImperativeHandle, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { WebCamera } from './WebCamera';
import type { OrbitCameraHandle } from './OrbitCamera';

type Props = { onError?: (msg: string) => void };

/** Same snap() handle as the native camera, implemented with a canvas still. */
export const OrbitCamera = forwardRef<OrbitCameraHandle, Props>(function OrbitCamera({ onError }, ref) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Block: copy the current video frame. The live stream is not uploaded.
  useImperativeHandle(ref, () => ({
    snap: async () => {
      const video = videoRef.current;
      if (!video?.videoWidth) return null;
      const w = video.videoWidth;
      const h = video.videoHeight;
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) return null;
      ctx.drawImage(video, 0, 0, w, h);
      return canvas.toDataURL('image/jpeg', 0.9);
    },
  }));

  const err = error;
  if (err) return <Text style={styles.err}>{err}</Text>;

  return (
    <View style={styles.fill}>
      <WebCamera
        onVideo={(v) => {
          videoRef.current = v;
        }}
        onError={(m) => {
          setError(m);
          onError?.(m);
        }}
        onSize={() => {}}
        onBox={() => {}}
      />
    </View>
  );
});

const styles = StyleSheet.create({
  fill: { flex: 1, minHeight: 360 },
  err: { color: '#ff6b6b', padding: 16 },
});
