import type { ReceiptSplit } from './calculateReceiptSplit';
import { receiptShareData } from './receiptShareData';

export function formatReceiptShareText(name: string, split: ReceiptSplit): string {
  const receipt = receiptShareData(name, split);
  const lines = [receipt.name, `Total: ${receipt.total}`, ''];

  for (const person of receipt.participants) {
    lines.push(`${person.name} — ${person.total}`);
    for (const item of person.items) {
      lines.push(`• ${item.name} — ${item.amount}`);
    }
    lines.push('');
  }

  lines.push('Split with splitIt');
  return lines.join('\n');
}
