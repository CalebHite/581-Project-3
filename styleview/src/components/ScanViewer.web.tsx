/** Web scan viewer: the backend's Three.js viewer page inside an iframe. */
import { useEffect, useImperativeHandle, useRef } from 'react';
import { API_URL } from '../config';
import {
  parseViewerEvent,
  viewerUrl,
  type ScanViewerProps,
  type ViewerCommand,
} from '../services/viewerProtocol';

export function ScanViewer({ modelUrl, onEvent, ref }: ScanViewerProps) {
  const frame = useRef<HTMLIFrameElement>(null);
  const ready = useRef(false);
  const queue = useRef<ViewerCommand[]>([]);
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
