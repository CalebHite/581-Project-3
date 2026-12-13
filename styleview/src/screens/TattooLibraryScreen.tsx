/*
 * Name:         TattooLibraryScreen.tsx
 * Description:  Saved tattoos: upload a picture (background removed on the Mac),
 *               preview it, and delete one or all. Two taps confirm a delete
 *               because Alert is not available on web.
 * Programmer:   Caleb Hite
 * Created:      2026-12-06
 * Revisions:    2026-12-13  Full prologue, block summaries, and inline comments.
 * Preconditions:  Backend cutout route is up for new uploads. Saved tattoos
 *                 can still be listed when the backend is down.
 * Postconditions: New tattoos appear in the grid and open in the preview card.
 * Errors:       Upload and load failures are shown as text. A first tap on
 *               delete only asks for confirmation.
 */
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Image, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Button } from '../components/Button';
import { TattooThumb } from '../components/TattooThumb';
import { describeMethod } from '../services/tattooApi';
import { clearTattoos, deleteTattoo, listTattoos, type TattooEntry } from '../services/tattooLibrary';
import { useTattooUpload } from '../services/useTattooUpload';
import { colors } from '../theme';

type Props = { onBack: () => void };

/** Library grid plus the detail card for the tattoo that is selected. */
export function TattooLibraryScreen({ onBack }: Props) {
  const [items, setItems] = useState<TattooEntry[]>([]);
  const [selected, setSelected] = useState<TattooEntry | null>(null);
  const [confirm, setConfirm] = useState<'delete' | 'clear' | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const { busy, error, upload } = useTattooUpload();

  /** Reload the grid after a save or delete. */
  const refresh = useCallback(async () => {
    try {
      setItems(await listTattoos());
    } catch (e) {
      setLoadError(e instanceof Error ? e.message : 'Could not load saved tattoos.');
    }
  }, []);

  useEffect(() => {
    listTattoos().then(setItems, (e: unknown) =>
      setLoadError(e instanceof Error ? e.message : 'Could not load saved tattoos.'),
    );
  }, []);

  /** Cut out and save, then show the new tattoo in the preview card. */
  const onUpload = async (source: 'library' | 'camera') => {
    const t = await upload(source);
    if (t) {
      await refresh();
      setSelected(t);
    }
  };

  // Block: first tap arms the confirm label; the second tap actually deletes.
  const onDelete = async () => {
    if (!selected) return;
    if (confirm !== 'delete') return setConfirm('delete');
    await deleteTattoo(selected.id);
    setConfirm(null);
    setSelected(null);
    await refresh();
  };
  const onClear = async () => {
    if (confirm !== 'clear') return setConfirm('clear');
    await clearTattoos();
    setConfirm(null);
    setSelected(null);
    await refresh();
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <View style={styles.header}>
        <Button label="Back" variant="secondary" onPress={onBack} />
        <Text style={styles.title}>Tattoos</Text>
      </View>

      <Text style={styles.tip}>
        Tip: use a flat, well-lit picture of the design with a plain background. The background is removed
        automatically by the StyleView backend.
      </Text>

      <View style={styles.row}>
        <View style={styles.flex}>
          <Button label="Upload picture" onPress={() => void onUpload('library')} />
        </View>
        {/* Block: the web camera is the scan camera; library capture stays on the phone. */}
        {Platform.OS !== 'web' && (
          <View style={styles.flex}>
            <Button label="Take photo" variant="secondary" onPress={() => void onUpload('camera')} />
          </View>
        )}
      </View>

      {busy && (
        <View style={styles.busy}>
          <ActivityIndicator color={colors.accent} />
          <Text style={styles.muted}>Removing background…</Text>
        </View>
      )}
      {(error || loadError) && <Text style={styles.err}>{error ?? loadError}</Text>}

      {selected && (
        <View style={styles.card}>
          <View style={styles.preview}>
            <Image source={{ uri: selected.uri }} style={styles.previewImg} resizeMode="contain" />
          </View>
          <Text style={styles.cardTitle}>{selected.name}</Text>
          <Text style={styles.muted}>
            {describeMethod(selected.method)} · {selected.width}×{selected.height}px
          </Text>
          <Button
            label={confirm === 'delete' ? 'Tap again to delete' : 'Delete tattoo'}
            variant="secondary"
            onPress={() => void onDelete()}
          />
        </View>
      )}

      <Text style={styles.section}>Saved ({items.length})</Text>
      {items.length === 0 ? (
        <Text style={styles.muted}>No tattoos yet. Upload one to get started.</Text>
      ) : (
        <View style={styles.grid}>
          {items.map((t) => (
            <TattooThumb
              key={t.id}
              tattoo={t}
              size={96}
              selected={selected?.id === t.id}
              onPress={() => {
                setConfirm(null);
                setSelected(t);
              }}
            />
          ))}
        </View>
      )}

      {items.length > 0 && (
        <Button
          label={confirm === 'clear' ? 'Tap again to delete all' : 'Delete all tattoos'}
          variant="secondary"
          onPress={() => void onClear()}
        />
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, gap: 14, maxWidth: 560, width: '100%', alignSelf: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  title: { color: colors.text, fontSize: 22, fontWeight: '700' },
  tip: { color: colors.muted, fontSize: 14, lineHeight: 20 },
  row: { flexDirection: 'row', gap: 10 },
  flex: { flex: 1 },
  busy: { flexDirection: 'row', gap: 10, alignItems: 'center' },
  card: { backgroundColor: colors.card, borderRadius: 12, padding: 14, gap: 10 },
  preview: { height: 220, borderRadius: 10, backgroundColor: '#3a3f4b', padding: 10 },
  previewImg: { flex: 1, width: '100%' },
  cardTitle: { color: colors.text, fontSize: 17, fontWeight: '700' },
  section: { color: colors.text, fontSize: 17, fontWeight: '700', marginTop: 4 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  muted: { color: colors.muted, fontSize: 14 },
  err: { color: colors.danger, fontSize: 14 },
});
