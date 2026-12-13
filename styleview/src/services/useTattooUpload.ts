/*
 * Name:         useTattooUpload.ts
 * Description:  Pick or take a tattoo picture, ask the backend to remove the
 *               background, and save the transparent PNG in the tattoo library.
 * Programmer:   Caleb Hite
 * Created:      2026-12-06
 * Revisions:    2026-12-13  Full prologue, block summaries, and inline comments.
 * Preconditions:  Image picker permission for the camera path. Backend cutout
 *                 route is running for a successful save.
 * Postconditions: Returns the saved TattooEntry, or null when the user cancels
 *                 or the picture is rejected. busy is true only during cutout.
 * Errors:       Permission, file type, and network failures set error and
 *               return null. They do not throw to the screen.
 */
import * as ImagePicker from 'expo-image-picker';
import { useState } from 'react';
import { cutoutTattoo } from './tattooApi';
import { saveTattoo, type TattooEntry } from './tattooLibrary';

/** Pick (or take) a tattoo picture, remove the background, and save it. */
export function useTattooUpload() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const upload = async (source: 'library' | 'camera'): Promise<TattooEntry | null> => {
    setError(null);
    try {
      const opts: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 0.9, base64: true };
      let result: ImagePicker.ImagePickerResult;
      // Block: camera needs a permission prompt; the photo library does not.
      if (source === 'camera') {
        const perm = await ImagePicker.requestCameraPermissionsAsync();
        if (!perm.granted) {
          setError('Camera access is off. Allow it in Settings, or choose a picture from your photos instead.');
          return null;
        }
        result = await ImagePicker.launchCameraAsync(opts);
      } else {
        result = await ImagePicker.launchImageLibraryAsync(opts);
      }
      const asset = result.canceled ? null : result.assets[0];
      if (!asset) return null;
      if (asset.mimeType && !asset.mimeType.startsWith('image/')) {
        setError('That file is not a picture. Please choose a JPEG or PNG.');
        return null;
      }

      // Block: cutout can take a moment; the screen shows a spinner from busy.
      setBusy(true);
      const cut = await cutoutTattoo({ uri: asset.uri, base64: asset.base64 });
      return await saveTattoo({ pngBase64: cut.png, width: cut.width, height: cut.height, method: cut.method });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not process that picture.');
      return null;
    } finally {
      setBusy(false);
    }
  };

  return { busy, error, clearError: () => setError(null), upload };
}
