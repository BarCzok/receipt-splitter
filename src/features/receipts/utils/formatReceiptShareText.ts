import { formatPriceMinor } from '@/utils/receiptInput';

import type { ReceiptSplit } from './calculateReceiptSplit';

export function formatReceiptShareText(name: string, split: ReceiptSplit, includeItems = true): string {
  const amount = (minor: number) => formatPriceMinor(minor, split.currencyCode);
  const lines = [name.trim() || 'Untitled receipt', `Total: ${amount(split.totalMinor)}`, ''];

  for (const participant of split.participants) {
    lines.push(`${participant.participantName} — ${amount(participant.totalMinor)}`);
    if (includeItems) {
      for (const item of participant.items) {
        lines.push(`• ${item.itemName} — ${amount(item.shareMinor)}`);
      }
      lines.push('');
    }
  }

  if (!includeItems) lines.push('');
  lines.push('Split with splitIt');
  return lines.join('\n');
}
