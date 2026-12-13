/*
 * Name:         ScanViewer.tsx
 * Description:  Native host for the shared Three.js viewer. Loads /viewer/ in a
 *               WebView and forwards tattoo commands once the page says it is ready.
 * Programmer:   Caleb Hite
 * Created:      2026-12-06
 * Revisions:    2026-12-13  Full prologue, block summaries, and inline comments.
 * Preconditions:  The backend is serving /viewer/ and the USDZ for modelUrl.
 * Postconditions: send() delivers commands in order. Events are parsed and
 *                 passed to onEvent. Commands sent before "ready" are queued.
 * Errors:       Load and HTTP failures become modelError events for the screen.
 */
import { useImperativeHandle, useRef, type ComponentType, type Ref } from 'react';
import { StyleSheet } from 'react-native';
import { WebView as RNWebView, type WebViewMessageEvent, type WebViewProps } from 'react-native-webview';
import { API_URL } from '../config';
import {
  parseViewerEvent,
  viewerUrl,
  type ScanViewerProps,
  type ViewerCommand,
} from '../services/viewerProtocol';

// Block: react-native-webview 14 (pinned by Expo SDK 58) ships class typings
// that do not satisfy React 19.3's JSX types, so the component is cast here.
type WebViewHandle = { injectJavaScript: (script: string) => void };
const WebView = RNWebView as unknown as ComponentType<WebViewProps & { ref?: Ref<WebViewHandle> }>;

/** WebView wrapper. The parent talks to it only through send(). */
export function ScanViewer({ modelUrl, onEvent, ref }: ScanViewerProps) {
  const web = useRef<WebViewHandle>(null);
  const ready = useRef(false);
  const queue = useRef<ViewerCommand[]>([]);

  // Block: double-encode so the JSON arrives inside the page as a string literal.
  const inject = (cmd: ViewerCommand) => {
    web.current?.injectJavaScript(
      `window.__styleviewReceive && window.__styleviewReceive(${JSON.stringify(JSON.stringify(cmd))}); true;`,
    );
  };

  // Block: hold commands until the viewer posts "ready", then flush in order.
  useImperativeHandle(ref, () => ({
    send: (cmd) => (ready.current ? inject(cmd) : queue.current.push(cmd)),
  }));

  return (
    <WebView
      ref={web}
      source={{ uri: viewerUrl(API_URL, modelUrl) }}
      style={styles.web}
      originWhitelist={['*']}
      scrollEnabled={false}
      bounces={false}
      overScrollMode="never"
      setSupportMultipleWindows={false}
      onLoadStart={() => {
        // Block: a reload must not deliver commands into a page that is not listening yet.
        ready.current = false;
      }}
      onMessage={(e: WebViewMessageEvent) => {
        const ev = parseViewerEvent(e.nativeEvent.data);
        if (!ev) return;
        if (ev.type === 'ready') {
          ready.current = true;
          queue.current.splice(0).forEach(inject);
        }
        onEvent(ev);
      }}
      onError={(e: { nativeEvent: { description?: string } }) => onEvent({ type: 'modelError', message: e.nativeEvent.description || 'Viewer failed to load' })}
      onHttpError={(e: { nativeEvent: { statusCode: number } }) =>
        onEvent({ type: 'modelError', message: `Viewer returned HTTP ${e.nativeEvent.statusCode}. Run npm run build:viewer in backend.` })
      }
    />
  );
}

const styles = StyleSheet.create({ web: { flex: 1, backgroundColor: '#12141a' } });
