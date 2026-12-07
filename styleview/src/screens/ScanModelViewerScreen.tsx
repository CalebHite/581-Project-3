/** 3D scan viewer with tattoo placement — same Three.js viewer on web, iOS and Android. */
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Button } from '../components/Button';
import { ScanViewer } from '../components/ScanViewer';
import { TattooThumb } from '../components/TattooThumb';
import { listTattoos, tattooDataUrl, type TattooEntry } from '../services/tattooLibrary';
import { useTattooUpload } from '../services/useTattooUpload';
import type { DecalInfo, ScanViewerHandle, ViewerEvent } from '../services/viewerProtocol';
import { colors, TOUCH } from '../theme';

type Props = { modelUrl: string; onBack: () => void };

const SIZE_STEP = 0.01; // 1 cm
const ROT_STEP = Math.PI / 12; // 15°
const OPACITY_STEP = 0.1;

async function openQuickLook(modelUrl: string) {
  const dest = `${FileSystem.cacheDirectory}styleview-person.usdz`;
  await FileSystem.deleteAsync(dest, { idempotent: true });
  const { uri } = await FileSystem.downloadAsync(modelUrl, dest);
  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(uri, {
      mimeType: 'model/vnd.usdz+zip',
      UTI: 'com.pixar.universal-scene-description-mobile',
    });
  }
}

function Stepper({ label, value, onMinus, onPlus }: { label: string; value: string; onMinus: () => void; onPlus: () => void }) {
  return (
    <View style={styles.stepper}>
      <Text style={styles.stepLabel}>{label}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel={`Decrease ${label}`} style={styles.stepBtn} onPress={onMinus}>
        <Text style={styles.stepBtnText}>−</Text>
      </Pressable>
      <Text style={styles.stepValue}>{value}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel={`Increase ${label}`} style={styles.stepBtn} onPress={onPlus}>
        <Text style={styles.stepBtnText}>+</Text>
      </Pressable>
    </View>
  );
}

export function ScanModelViewerScreen({ modelUrl, onBack }: Props) {
  const viewer = useRef<ScanViewerHandle>(null);
  const sent = useRef(new Set<string>());
  const [modelState, setModelState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [modelError, setModelError] = useState<string | null>(null);
  const [tattoos, setTattoos] = useState<TattooEntry[]>([]);
  const [armed, setArmed] = useState<string | null>(null);
  const [selected, setSelected] = useState<DecalInfo | null>(null);
  const [decalCount, setDecalCount] = useState(0);
  const [note, setNote] = useState<string | null>(null);
  const { busy, error: uploadError, upload } = useTattooUpload();

  useEffect(() => {
    listTattoos().then(setTattoos, () => setTattoos([]));
  }, []);

  const ensureSent = useCallback(async (t: TattooEntry) => {
    if (sent.current.has(t.id)) return;
    viewer.current?.send({ type: 'addTattoo', id: t.id, dataUrl: await tattooDataUrl(t) });
    sent.current.add(t.id);
  }, []);

  const arm = async (t: TattooEntry | null) => {
    if (t && armed === t.id) t = null; // tap again to cancel
    if (t) await ensureSent(t);
    viewer.current?.send({ type: 'armTattoo', id: t?.id ?? null });
    setArmed(t?.id ?? null);
  };

  const onUpload = async () => {
    const t = await upload('library');
    if (!t) return;
    setTattoos((prev) => [t, ...prev]);
    await arm(t);
  };

  const onEvent = useCallback((ev: ViewerEvent) => {
    switch (ev.type) {
      case 'modelLoaded':
        setModelState('ready');
        break;
      case 'modelError':
        setModelState('error');
        setModelError(ev.message);
        break;
      case 'decalPlaced':
        setArmed(null);
        setSelected(ev.decal);
        setDecalCount((n) => n + 1);
        break;
      case 'decalSelected':
        setSelected(ev.decal);
        break;
      case 'decalRemoved':
        setDecalCount((n) => Math.max(0, n - 1));
        setSelected((s) => (s?.decalId === ev.decalId ? null : s));
        break;
      case 'error':
        setNote(ev.message);
        break;
    }
  }, []);

  const update = (patch: Partial<Pick<DecalInfo, 'size' | 'rotation' | 'opacity'>>) => {
    if (!selected) return;
    const next = {
      ...selected,
      ...patch,
      size: Math.min(0.5, Math.max(0.02, patch.size ?? selected.size)),
      opacity: Math.min(1, Math.max(0.1, patch.opacity ?? selected.opacity)),
    };
    setSelected(next);
    viewer.current?.send({ type: 'updateDecal', decalId: next.decalId, size: next.size, rotation: next.rotation, opacity: next.opacity });
  };

  const hint =
    modelState === 'loading'
      ? 'Loading your scan…'
      : modelState === 'error'
        ? null
        : armed
          ? 'Tap your scan where the tattoo should go.'
          : selected
            ? 'Tap the scan to move the selected tattoo. Drag to orbit.'
            : tattoos.length
              ? 'Pick a tattoo below, then tap your scan to place it. Drag to orbit.'
              : 'Upload a tattoo picture to try it on. Drag to orbit.';

  return (
    <View style={styles.full}>
      <View style={styles.header}>
        <Button label="Back" variant="secondary" onPress={onBack} />
        <Text style={styles.title}>Your 3D scan</Text>
        {Platform.OS === 'ios' && (
          <View style={styles.headerRight}>
            <Button
              label="AR"
              variant="secondary"
              onPress={() => void openQuickLook(modelUrl).catch((e) => setNote(e?.message ?? 'Could not open Quick Look'))}
            />
          </View>
        )}
      </View>

      <View style={styles.canvas}>
        <ScanViewer ref={viewer} modelUrl={modelUrl} onEvent={onEvent} />
        {modelState === 'loading' && (
          <View style={styles.overlay} pointerEvents="none">
            <ActivityIndicator color={colors.accent} />
          </View>
        )}
      </View>

      {modelError && <Text style={styles.err}>Could not load the scan: {modelError}</Text>}
      {hint && <Text style={styles.hint}>{hint}</Text>}
      {(uploadError || note) && <Text style={styles.err}>{uploadError ?? note}</Text>}

      {selected && (
        <View style={styles.controls}>
          <Stepper
            label="Size"
            value={`${Math.round(selected.size * 100)} cm`}
            onMinus={() => update({ size: selected.size - SIZE_STEP })}
            onPlus={() => update({ size: selected.size + SIZE_STEP })}
          />
          <Stepper
            label="Turn"
            value={`${Math.round((((selected.rotation * 180) / Math.PI) % 360 + 360) % 360)}°`}
            onMinus={() => update({ rotation: selected.rotation - ROT_STEP })}
            onPlus={() => update({ rotation: selected.rotation + ROT_STEP })}
          />
          <Stepper
            label="Ink"
            value={`${Math.round(selected.opacity * 100)}%`}
            onMinus={() => update({ opacity: selected.opacity - OPACITY_STEP })}
            onPlus={() => update({ opacity: selected.opacity + OPACITY_STEP })}
          />
          <View style={styles.row}>
            <View style={styles.flex}>
              <Button label="Remove" variant="secondary" onPress={() => viewer.current?.send({ type: 'removeDecal', decalId: selected.decalId })} />
            </View>
            <View style={styles.flex}>
              <Button label="Done" variant="secondary" onPress={() => viewer.current?.send({ type: 'selectDecal', decalId: null })} />
            </View>
          </View>
        </View>
      )}

      <ScrollView horizontal contentContainerStyle={styles.tray} showsHorizontalScrollIndicator={false}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Upload a tattoo"
          style={[styles.addTile, busy && { opacity: 0.6 }]}
          disabled={busy}
          onPress={() => void onUpload()}
        >
          {busy ? <ActivityIndicator color={colors.accent} /> : <Text style={styles.addText}>＋{'\n'}Upload</Text>}
        </Pressable>
        {tattoos.map((t) => (
          <TattooThumb key={t.id} tattoo={t} selected={armed === t.id} onPress={() => void arm(t)} />
        ))}
      </ScrollView>

      {decalCount > 0 && (
        <Button
          label="Clear all tattoos"
          variant="secondary"
          onPress={() => {
            viewer.current?.send({ type: 'clearDecals' });
            setSelected(null);
          }}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  full: { flex: 1, backgroundColor: colors.bg, padding: 12, gap: 8 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  headerRight: { marginLeft: 'auto' },
  title: { color: colors.text, fontSize: 20, fontWeight: '700' },
  canvas: { flex: 1, minHeight: 280, borderRadius: 16, overflow: 'hidden', backgroundColor: '#12141a' },
  overlay: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  hint: { color: colors.muted, fontSize: 13, textAlign: 'center' },
  err: { color: colors.danger, fontSize: 13, textAlign: 'center' },
  controls: { backgroundColor: colors.card, borderRadius: 12, padding: 10, gap: 6 },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  stepLabel: { color: colors.text, fontSize: 15, width: 44 },
  stepBtn: {
    width: TOUCH,
    height: 40,
    borderRadius: 10,
    backgroundColor: colors.bg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepBtnText: { color: colors.text, fontSize: 22, fontWeight: '600' },
  stepValue: { color: colors.text, fontSize: 15, minWidth: 64, textAlign: 'center' },
  row: { flexDirection: 'row', gap: 8 },
  flex: { flex: 1 },
  tray: { gap: 8, paddingVertical: 2 },
  addTile: {
    width: 76,
    height: 76,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.muted,
    borderStyle: 'dashed',
    alignItems: 'center',
    justifyContent: 'center',
  },
  addText: { color: colors.text, textAlign: 'center', fontSize: 13 },
});
