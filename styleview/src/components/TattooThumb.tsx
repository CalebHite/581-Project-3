import { Image, Pressable, StyleSheet, Text } from 'react-native';
import type { TattooEntry } from '../services/tattooLibrary';
import { colors, TOUCH } from '../theme';

type Props = { tattoo: TattooEntry; selected?: boolean; onPress: () => void; size?: number };

/** Tattoo preview on a neutral grey tile so the removed background is visible. */
export function TattooThumb({ tattoo, selected, onPress, size = 76 }: Props) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={tattoo.name}
      accessibilityState={{ selected }}
      onPress={onPress}
      style={({ pressed }) => [
        styles.tile,
        { width: size, height: size },
        selected && styles.selected,
        pressed && { opacity: 0.8 },
      ]}
    >
      <Image source={{ uri: tattoo.uri }} style={styles.img} resizeMode="contain" />
      <Text style={styles.name} numberOfLines={1}>
        {tattoo.name}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  tile: {
    minWidth: TOUCH,
    borderRadius: 10,
    backgroundColor: '#3a3f4b',
    padding: 6,
    borderWidth: 2,
    borderColor: 'transparent',
    alignItems: 'center',
  },
  selected: { borderColor: colors.accent },
  img: { flex: 1, width: '100%' },
  name: { color: colors.text, fontSize: 11, marginTop: 2 },
});
