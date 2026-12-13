/*
 * Name:         WebCamera.tsx
 * Description:  Web-only live camera. OrbitCamera.web reads still frames from
 *               this <video> when the user captures a scan photo. The live
 *               stream stays in the browser.
 * Programmer:   Caleb Hite
 * Created:      2026-11-16
 * Revisions:    2026-11-16  Initial camera preview.
 *               2026-12-13  Camera description matches the scan flow.
 * Preconditions:  Web, served over HTTPS or localhost; camera permission granted.
 * Postconditions: Shows a mirrored, cover-fit video. On unmount every camera
 *                 track is stopped, so the camera turns off.
 * Errors:       Camera unavailable or in use -> `onError(message)`.
 */
import { createElement, useEffect, useState } from 'react';

type Props = {
  onVideo: (el: HTMLVideoElement | null) => void;
  onError: (message: string) => void;
  onSize: (w: number, h: number) => void;
  // Reports the on-screen size of the camera view in pixels.
  onBox: (w: number, h: number) => void;
};

/** Start the user-facing camera and report the element, frame size, and box size. */
export function WebCamera({ onVideo, onError, onSize, onBox }: Props) {
  // Block: callback ref so the effect runs once the <video> element exists.
  const [video, setVideo] = useState<HTMLVideoElement | null>(null);

  useEffect(() => {
    if (!video) return;
    onVideo(video);
    // Block: on-screen size, not the camera's native pixel size.
    const measure = () => onBox(video.clientWidth, video.clientHeight);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(video);
    let stream: MediaStream | undefined;
    let cancelled = false;

    // Block: front camera, no microphone. Still photos are taken later by the canvas.
    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: 'user' }, audio: false })
      .then((s) => {
        // Block: the screen may have closed while the browser was asking for permission.
        if (cancelled) return s.getTracks().forEach((t) => t.stop());
        stream = s;
        video.srcObject = s;
        const report = () => video.videoWidth && onSize(video.videoWidth, video.videoHeight);
        video.onloadedmetadata = report;
        video.onplaying = report;
        video.play().then(report, () => {});
      })
      .catch((e) => onError(e?.message || 'Another app may be using the camera.'));

    // Block: stop every track so the camera light turns off when this view unmounts.
    return () => {
      cancelled = true;
      observer.disconnect();
      stream?.getTracks().forEach((t) => t.stop());
      video.srcObject = null;
      onVideo(null);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [video]);

  // Block: mirrored preview that fills the scan frame. object-fit cover crops the edges.
  return createElement('video', {
    ref: setVideo,
    muted: true,
    playsInline: true,
    style: {
      position: 'absolute',
      inset: 0,
      width: '100%',
      height: '100%',
      objectFit: 'cover',
      transform: 'scaleX(-1)',
      backgroundColor: '#000',
    },
  });
}
