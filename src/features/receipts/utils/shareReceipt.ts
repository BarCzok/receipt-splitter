import { Alert, Share } from 'react-native';

import type { ReceiptSplit } from './calculateReceiptSplit';
import { formatReceiptShareText } from './formatReceiptShareText';

let sharing = false;

export async function shareReceipt(name: string, split: ReceiptSplit): Promise<void> {
  if (sharing) return;
  sharing = true;
  try {
    // Both sharing and dismissing the sheet leave the receipt unchanged.
    await Share.share({ message: formatReceiptShareText(name, split) });
  } catch {
    Alert.alert("Couldn't share receipt", 'Please try again.');
  } finally {
    sharing = false;
  }
}
