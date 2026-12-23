import { units } from '../types/receiptAnalysis.mts';

const text = { type: ['string', 'null'] };
const money = { type: ['integer', 'null'], minimum: 0 };

export const receiptSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['merchantName', 'currencyCode', 'totalMinor', 'items', 'warnings'],
  properties: {
    merchantName: text,
    currencyCode: text,
    totalMinor: money,
    items: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['name', 'quantity', 'unit', 'totalPriceMinor'],
        properties: {
          name: text,
          quantity: { type: ['number', 'null'] },
          unit: { anyOf: [{ type: 'string', enum: units }, { type: 'null' }] },
          totalPriceMinor: money,
        },
      },
    },
    warnings: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['code', 'message'],
        properties: {
          code: { type: 'string' },
          message: { type: 'string' },
          itemIndex: { type: 'integer', minimum: 0 },
          field: {
            type: 'string',
            enum: ['merchantName', 'currencyCode', 'totalMinor', 'name', 'quantity', 'unit', 'totalPriceMinor'],
          },
        },
      },
    },
  },
};
