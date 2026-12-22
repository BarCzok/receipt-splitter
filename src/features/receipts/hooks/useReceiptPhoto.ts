import * as ImagePicker from 'expo-image-picker';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { Linking, Platform } from 'react-native';

type PhotoResult = ImagePicker.ImagePickerResult | ImagePicker.ImagePickerErrorResult | null;

const options: ImagePicker.ImagePickerOptions = {
  mediaTypes: ['images'],
  allowsMultipleSelection: false,
  allowsEditing: false,
  quality: 1,
  preferredAssetRepresentationMode: ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Current,
};

// Android consumes the pending result on the first read. Keep it until Scan takes it.
let recovery: Promise<PhotoResult> | undefined;

function pendingPhoto() {
  recovery ??= ImagePicker.getPendingResultAsync().catch(() => ({
    code: 'RECOVERY_FAILED', message: 'Could not recover the selected photo.',
  }));
  return recovery;
}

export function useResumeReceiptScan() {
  useFocusEffect(useCallback(() => {
    if (Platform.OS !== 'android') return;
    let active = true;
    const pending = pendingPhoto();
    pending.then(result => {
      if (!active || recovery !== pending) return;
      if (result && ('code' in result || !result.canceled)) {
        router.navigate('/receipt/scan');
      } else {
        recovery = undefined;
      }
    });
    return () => { active = false; };
  }, []));
}

export function useReceiptPhoto() {
  const [uri, setUri] = useState<string | null>(null);
  const [busy, setBusy] = useState(Platform.OS === 'android');
  const [error, setError] = useState('');
  const [showSettings, setShowSettings] = useState(false);
  const picking = useRef(false);

  const accept = useCallback((result: PhotoResult) => {
    if (!result || ('canceled' in result && result.canceled)) return;
    const asset = 'assets' in result ? result.assets?.[0] : null;
    if (!asset?.uri || (asset.type && asset.type !== 'image')) {
      setError("Couldn't open this photo. Please choose another one.");
      return;
    }
    setUri(asset.uri);
  }, []);

  useFocusEffect(useCallback(() => {
    if (Platform.OS !== 'android') return;
    let active = true;
    const pending = pendingPhoto();
    pending.then(result => {
      if (!active || recovery !== pending) return;
      recovery = undefined;
      accept(result);
      setBusy(false);
    });
    return () => { active = false; };
  }, [accept]));

  async function pick(source: 'camera' | 'gallery') {
    if (busy || picking.current) return;
    picking.current = true;
    setBusy(true);
    setError('');
    setShowSettings(false);
    try {
      if (source === 'camera') {
        const permission = await ImagePicker.requestCameraPermissionsAsync();
        if (!permission.granted) {
          setShowSettings(!permission.canAskAgain);
          setError(permission.canAskAgain
            ? 'Allow camera access to take a photo, or choose one from your gallery.'
            : 'Enable camera access in Settings, or choose a photo from your gallery.');
          return;
        }
        accept(await ImagePicker.launchCameraAsync(options));
      } else {
        accept(await ImagePicker.launchImageLibraryAsync(options));
      }
    } catch {
      setError(source === 'camera'
        ? "Couldn't open the camera. Try again or choose a photo from your gallery."
        : "Couldn't load the photo. Try again or take a new photo.");
    } finally {
      picking.current = false;
      setBusy(false);
    }
  }

  function previewFailed() {
    setUri(null);
    setError("Couldn't display this photo. Try a smaller image or take a new photo.");
  }

  async function openSettings() {
    try {
      await Linking.openSettings();
    } catch {
      setError('Open Settings on your device to allow camera access for splitIt.');
    }
  }

  return { uri, busy, error, showSettings, openSettings, pick, previewFailed };
}
