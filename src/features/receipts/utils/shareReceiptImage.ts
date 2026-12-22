import type { ComponentRef } from 'react';
import * as Sharing from 'expo-sharing';
import { Platform, type View } from 'react-native';
import { captureRef, releaseCapture } from 'react-native-view-shot';

export async function shareReceiptImage(view: ComponentRef<typeof View>): Promise<void> {
  if (!await Sharing.isAvailableAsync()) throw new Error('SHARING_UNAVAILABLE');

  const path = await captureRef(view, {
    format: 'png',
    result: 'tmpfile',
    useRenderInContext: true,
  });
  const uri = path.startsWith('file://') ? path : `file://${path}`;
  try {
    await Sharing.shareAsync(uri, { mimeType: 'image/png', UTI: 'public.png', dialogTitle: 'Share receipt' });
  } finally {
    // Android may return from the chooser before the target reads the content URI.
    if (Platform.OS === 'android') setTimeout(() => releaseCapture(path), 5 * 60_000);
    else releaseCapture(path);
  }
}
