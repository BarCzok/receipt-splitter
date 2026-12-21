export type ItemUnit = 'pcs' | 'kg' | 'g' | 'l' | 'ml';

export type ReceiptItem = {
  id: string;
  name: string;
  quantity: number;
  unit: ItemUnit;
  /** Final price for the entire line after discounts, in integer minor units. */
  totalPriceMinor: number;
};

export type Participant = {
  id: string;
  name: string;
};

export type ItemAssignment = {
  itemId: ReceiptItem['id'];
  participantIds: [Participant['id'], ...Participant['id'][]];
};

export type ReceiptDraft = {
  name: string;
  currencyCode: string;
  items: ReceiptItem[];
  participants: Participant[];
  assignments: ItemAssignment[];
};

export type Receipt = {
  id: string;
  name: string;
  /** ISO 8601 timestamp in UTC. */
  createdAt: string;
  /** Last edit in UTC, or null until the first change. */
  updatedAt: string | null;
  /** ISO 4217 currency code shared by all items, such as PLN. */
  currencyCode: string;
  items: ReceiptItem[];
  participants: Participant[];
  assignments: ItemAssignment[];
};
