/*
 * Name:         ScanViewer.web.tsx
 * Description:  Web host for the shared Three.js viewer. The page runs in an
 *               iframe and receives tattoo commands with postMessage.
 * Programmer:   Caleb Hite
 * Created:      2026-12-06
 * Revisions:    2026-12-13  Full prologue, block summaries, and inline comments.
 * Preconditions:  API_URL is an absolute URL. The backend allows this page's
 *                 origin and serves /viewer/.
 * Postconditions: send() posts commands to the iframe origin only. Events from
 *                 any other window are ignored. Commands sent early are queued.
 * Errors:       Malformed events are dropped by parseViewerEvent.
 */
import { useEffect, useImperativeHandle, useRef } from 'react';
import { API_URL } from '../config';
import {
  parseViewerEvent,
  viewerUrl,
  type ScanViewerProps,
  type ViewerCommand,
} from '../services/viewerProtocol';

/** iframe wrapper. The parent talks to it only through send(). */
export function ScanViewer({ modelUrl, onEvent, ref }: ScanViewerProps) {
  const frame = useRef<HTMLIFrameElement>(null);
  const ready = useRef(false);
  const queue = useRef<ViewerCommand[]>([]);
  // Block: keep the latest callback without re-subscribing on every render.
  const onEventRef = useRef(onEvent);
  useEffect(() => {
    onEventRef.current = onEvent;
  }, [onEvent]);
  const origin = new URL(API_URL).origin;

  const post = (cmd: ViewerCommand) => frame.current?.contentWindow?.postMessage(cmd, origin);

  useImperativeHandle(ref, () => ({
    send: (cmd) => (ready.current ? post(cmd) : queue.current.push(cmd)),
  }));

  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      // Block: only the viewer iframe, and only from the backend origin.
      if (e.source !== frame.current?.contentWindow || e.origin !== origin) return;
      const ev = parseViewerEvent(e.data);
      if (!ev) return;
      if (ev.type === 'ready') {
        ready.current = true;
        queue.current.splice(0).forEach(post);
      }
      onEventRef.current(ev);
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [origin]);

  return (
    <iframe
      ref={frame}
      title="3D scan viewer"
      src={viewerUrl(API_URL, modelUrl)}
      style={{ border: 0, width: '100%', height: '100%', display: 'block', background: '#12141a' }}
    />
  );
}
