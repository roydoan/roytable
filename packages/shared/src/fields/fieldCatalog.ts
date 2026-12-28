import { UITypes } from '../types';

export type FieldCategory =
  | 'relational'
  | 'text'
  | 'numeric'
  | 'media'
  | 'boolean'
  | 'choice'
  | 'datetime'
  | 'contact'
  | 'visual'
  | 'computed'
  | 'spatial'
  | 'developer'
  | 'collaboration'
  | 'action'
  | 'system';

export interface FieldTypeDefinition {
  uidt: UITypes;
  label: string;
  category: FieldCategory;
  sqlType: string;
  isVirtual: boolean;
  isComputed: boolean;
  isSystem: boolean;
}

/**
 * Exact 37 live Field Types from scan_outputs/03_views_and_fields_spec.md
 */
export const FIELD_TYPE_CATALOG: readonly FieldTypeDefinition[] = [
  { uidt: UITypes.LinkToAnotherRecord, label: 'Link to another record', category: 'relational', sqlType: 'virtual', isVirtual: true, isComputed: false, isSystem: false },
  { uidt: UITypes.Lookup, label: 'Lookup', category: 'relational', sqlType: 'virtual', isVirtual: true, isComputed: true, isSystem: false },
  { uidt: UITypes.SingleLineText, label: 'Single line text', category: 'text', sqlType: 'text', isVirtual: false, isComputed: false, isSystem: false },
  { uidt: UITypes.LongText, label: 'Long text', category: 'text', sqlType: 'text', isVirtual: false, isComputed: false, isSystem: false },
  { uidt: UITypes.Number, label: 'Number', category: 'numeric', sqlType: 'bigint', isVirtual: false, isComputed: false, isSystem: false },
  { uidt: UITypes.AutoNumber, label: 'Auto number', category: 'numeric', sqlType: 'bigserial', isVirtual: false, isComputed: true, isSystem: false },
  { uidt: UITypes.Decimal, label: 'Decimal', category: 'numeric', sqlType: 'double precision', isVirtual: false, isComputed: false, isSystem: false },
  { uidt: UITypes.Attachment, label: 'Attachment', category: 'media', sqlType: 'jsonb', isVirtual: false, isComputed: false, isSystem: false },
  { uidt: UITypes.Checkbox, label: 'Checkbox', category: 'boolean', sqlType: 'boolean', isVirtual: false, isComputed: false, isSystem: false },
  { uidt: UITypes.MultiSelect, label: 'Multi select', category: 'choice', sqlType: 'jsonb', isVirtual: false, isComputed: false, isSystem: false },
  { uidt: UITypes.SingleSelect, label: 'Single select', category: 'choice', sqlType: 'text', isVirtual: false, isComputed: false, isSystem: false },
  { uidt: UITypes.Date, label: 'Date', category: 'datetime', sqlType: 'date', isVirtual: false, isComputed: false, isSystem: false },
  { uidt: UITypes.Year, label: 'Year', category: 'datetime', sqlType: 'integer', isVirtual: false, isComputed: false, isSystem: false },
  { uidt: UITypes.Time, label: 'Time', category: 'datetime', sqlType: 'time', isVirtual: false, isComputed: false, isSystem: false },
  { uidt: UITypes.PhoneNumber, label: 'Phone number', category: 'contact', sqlType: 'text', isVirtual: false, isComputed: false, isSystem: false },
  { uidt: UITypes.Email, label: 'Email', category: 'contact', sqlType: 'text', isVirtual: false, isComputed: false, isSystem: false },
  { uidt: UITypes.URL, label: 'URL', category: 'contact', sqlType: 'text', isVirtual: false, isComputed: false, isSystem: false },
  { uidt: UITypes.Currency, label: 'Currency', category: 'numeric', sqlType: 'double precision', isVirtual: false, isComputed: false, isSystem: false },
  { uidt: UITypes.Percent, label: 'Percent', category: 'numeric', sqlType: 'double precision', isVirtual: false, isComputed: false, isSystem: false },
  { uidt: UITypes.Duration, label: 'Duration', category: 'datetime', sqlType: 'double precision', isVirtual: false, isComputed: false, isSystem: false },
  { uidt: UITypes.Rating, label: 'Rating', category: 'choice', sqlType: 'integer', isVirtual: false, isComputed: false, isSystem: false },
  { uidt: UITypes.Colour, label: 'Colour', category: 'visual', sqlType: 'text', isVirtual: false, isComputed: false, isSystem: false },
  { uidt: UITypes.Formula, label: 'Formula', category: 'computed', sqlType: 'virtual', isVirtual: true, isComputed: true, isSystem: false },
  { uidt: UITypes.Rollup, label: 'Rollup', category: 'computed', sqlType: 'virtual', isVirtual: true, isComputed: true, isSystem: false },
  { uidt: UITypes.Count, label: 'Count', category: 'computed', sqlType: 'virtual', isVirtual: true, isComputed: true, isSystem: false },
  { uidt: UITypes.DateTime, label: 'Date time', category: 'datetime', sqlType: 'timestamptz', isVirtual: false, isComputed: false, isSystem: false },
  { uidt: UITypes.QrCode, label: 'Qr code', category: 'visual', sqlType: 'text', isVirtual: false, isComputed: false, isSystem: false },
  { uidt: UITypes.Barcode, label: 'Barcode', category: 'visual', sqlType: 'text', isVirtual: false, isComputed: false, isSystem: false },
  { uidt: UITypes.Geometry, label: 'Geometry', category: 'spatial', sqlType: 'jsonb', isVirtual: false, isComputed: false, isSystem: false },
  { uidt: UITypes.GeoData, label: 'Geo data', category: 'spatial', sqlType: 'text', isVirtual: false, isComputed: false, isSystem: false },
  { uidt: UITypes.JSON, label: 'JSON', category: 'developer', sqlType: 'jsonb', isVirtual: false, isComputed: false, isSystem: false },
  { uidt: UITypes.UUID, label: 'UUID', category: 'developer', sqlType: 'uuid', isVirtual: false, isComputed: true, isSystem: false },
  { uidt: UITypes.User, label: 'User', category: 'collaboration', sqlType: 'text', isVirtual: false, isComputed: false, isSystem: false },
  { uidt: UITypes.Button, label: 'Button', category: 'action', sqlType: 'virtual', isVirtual: true, isComputed: true, isSystem: false },
  { uidt: UITypes.CreatedTime, label: 'Created time', category: 'system', sqlType: 'timestamptz', isVirtual: true, isComputed: true, isSystem: true },
  { uidt: UITypes.LastModifiedTime, label: 'Last modified time', category: 'system', sqlType: 'timestamptz', isVirtual: true, isComputed: true, isSystem: true },
  { uidt: UITypes.CreatedBy, label: 'Created by', category: 'system', sqlType: 'text', isVirtual: true, isComputed: true, isSystem: true },
  { uidt: UITypes.LastModifiedBy, label: 'Last modified by', category: 'system', sqlType: 'text', isVirtual: true, isComputed: true, isSystem: true },
];

export const FIELD_TYPE_MAP: Record<string, FieldTypeDefinition> = Object.fromEntries(
  FIELD_TYPE_CATALOG.map((def) => [def.uidt, def]),
);
