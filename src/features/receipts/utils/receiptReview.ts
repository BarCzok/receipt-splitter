import type { AnalyzedReceiptItem, ReceiptAnalysis } from '../../../../shared/receiptAnalysis';
import type { ReceiptItem } from '@/types/receipt';
import { isValidPriceMinor, isValidQuantity } from '@/utils/receiptInput';

export type ReviewItem = AnalyzedReceiptItem & { id: string };
export type Review = Omit<ReceiptAnalysis, 'items'> & { items: ReviewItem[] };

// Hermes may lack Intl.supportedValuesOf. Use the same currency set as the Node server.
const codes = new Set([
  'AED AFN ALL AMD ANG AOA ARS AUD AWG AZN BAM BBD BDT BGN BHD BIF BMD BND BOB BRL',
  'BSD BTN BWP BYN BZD CAD CDF CHF CLP CNY COP CRC CUC CUP CVE CZK DJF DKK DOP DZD',
  'EGP ERN ETB EUR FJD FKP GBP GEL GHS GIP GMD GNF GTQ GYD HKD HNL HRK HTG HUF IDR',
  'ILS INR IQD IRR ISK JMD JOD JPY KES KGS KHR KMF KPW KRW KWD KYD KZT LAK LBP LKR',
  'LRD LSL LYD MAD MDL MGA MKD MMK MNT MOP MRU MUR MVR MWK MXN MYR MZN NAD NGN NIO',
  'NOK NPR NZD OMR PAB PEN PGK PHP PKR PLN PYG QAR RON RSD RUB RWF SAR SBD SCR SDG',
  'SEK SGD SHP SLE SLL SOS SRD SSP STN SVC SYP SZL THB TJS TMT TND TOP TRY TTD TWD',
  'TZS UAH UGX USD UYU UZS VES VND VUV WST XAF XCD XCG XDR XOF XPF XSU YER ZAR ZMW',
  'ZWG ZWL',
].join(' ').split(' '));

export function validCurrency(code: string | null): code is string {
  return code !== null && codes.has(code);
}

export function completeItem(item: ReviewItem): item is ReceiptItem {
  return !!item.name?.trim() && item.unit !== null && item.quantity !== null
    && isValidQuantity(item.quantity, item.unit)
    && item.totalPriceMinor !== null && isValidPriceMinor(item.totalPriceMinor);
}

export function reviewTotal(items: readonly ReviewItem[]) {
  let total = 0;
  for (const item of items) {
    if (item.totalPriceMinor === null) return null;
    total += item.totalPriceMinor;
    if (!Number.isSafeInteger(total)) return null;
  }
  return total;
}

export function needsConfirmation(review: Review, code: string) {
  return review.totalMinor === null || reviewTotal(review.items) !== review.totalMinor
    || code !== review.currencyCode || review.warnings.some(w =>
      ['DISCOUNT_UNCERTAIN', 'ADDITIONAL_CHARGE', 'RETURN'].includes(w.code));
}
