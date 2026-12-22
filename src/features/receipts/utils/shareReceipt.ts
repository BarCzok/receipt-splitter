import { Share } from 'react-native';

import type { ReceiptSplit } from './calculateReceiptSplit';
import { formatReceiptShareText } from './formatReceiptShareText';

export async function shareReceipt(name: string, split: ReceiptSplit): Promise<void> {
  await Share.share({ message: formatReceiptShareText(name, split) });
}
