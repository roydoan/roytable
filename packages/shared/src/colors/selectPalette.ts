export interface SelectColorSwatch {
  row: 'lightest' | 'soft' | 'vivid' | 'dark';
  hue: 'blue' | 'cyan' | 'teal' | 'green' | 'yellow' | 'orange' | 'red' | 'pink' | 'purple' | 'gray' | 'neutral';
  name: string;
  bg: string;
  text: string;
}

/**
 * Exact 40-color Airtable Team/Pro palette (4 rows x 10 columns) extracted from
 * step11_pro_batch2_color_sections_locks/spec.json.
 * Rows: Light/Pastel (0), Medium (1), Dark/Vivid (2), Darker (3).
 * Columns: blue, cyan, teal, green, yellow, orange, red, pink, purple, gray.
 */
export const AIRTABLE_40_COLORS: SelectColorSwatch[] = [
  // Row 0 — Light / Pastel
  { row: 'lightest', hue: 'blue', name: 'blue', bg: '#D1E2FF', text: '#1D1F25' },
  { row: 'lightest', hue: 'cyan', name: 'cyan', bg: '#C4ECFF', text: '#1D1F25' },
  { row: 'lightest', hue: 'teal', name: 'teal', bg: '#C1F5F0', text: '#1D1F25' },
  { row: 'lightest', hue: 'green', name: 'green', bg: '#CFF5D1', text: '#1D1F25' },
  { row: 'lightest', hue: 'yellow', name: 'yellow', bg: '#FFEAB6', text: '#1D1F25' },
  { row: 'lightest', hue: 'orange', name: 'orange', bg: '#FFE0CC', text: '#1D1F25' },
  { row: 'lightest', hue: 'red', name: 'red', bg: '#FFD4E0', text: '#1D1F25' },
  { row: 'lightest', hue: 'pink', name: 'pink', bg: '#FAD2FC', text: '#1D1F25' },
  { row: 'lightest', hue: 'purple', name: 'purple', bg: '#E0DAFD', text: '#1D1F25' },
  { row: 'lightest', hue: 'gray', name: 'gray', bg: '#E5E9F0', text: '#1D1F25' },

  // Row 1 — Medium
  { row: 'soft', hue: 'blue', name: 'blueMedium', bg: '#A0C6FF', text: '#1D1F25' },
  { row: 'soft', hue: 'cyan', name: 'cyanMedium', bg: '#88DBFF', text: '#1D1F25' },
  { row: 'soft', hue: 'teal', name: 'tealMedium', bg: '#74EBE1', text: '#1D1F25' },
  { row: 'soft', hue: 'green', name: 'greenMedium', bg: '#9AE095', text: '#1D1F25' },
  { row: 'soft', hue: 'yellow', name: 'yellowMedium', bg: '#FFD66B', text: '#1D1F25' },
  { row: 'soft', hue: 'orange', name: 'orangeMedium', bg: '#FFB68E', text: '#1D1F25' },
  { row: 'soft', hue: 'red', name: 'redMedium', bg: '#FFA6C1', text: '#1D1F25' },
  { row: 'soft', hue: 'pink', name: 'pinkMedium', bg: '#F797EF', text: '#1D1F25' },
  { row: 'soft', hue: 'purple', name: 'purpleMedium', bg: '#BFAEFC', text: '#1D1F25' },
  { row: 'soft', hue: 'gray', name: 'grayMedium', bg: '#C4C7CD', text: '#1D1F25' },

  // Row 2 — Dark / Vivid
  { row: 'vivid', hue: 'blue', name: 'blueDark', bg: '#166EE1', text: '#FFFFFF' },
  { row: 'vivid', hue: 'cyan', name: 'cyanDark', bg: '#39CAFF', text: '#1D1F25' },
  { row: 'vivid', hue: 'teal', name: 'tealDark', bg: '#01DDD5', text: '#1D1F25' },
  { row: 'vivid', hue: 'green', name: 'greenDark', bg: '#048A0E', text: '#FFFFFF' },
  { row: 'vivid', hue: 'yellow', name: 'yellowDark', bg: '#FFBA05', text: '#1D1F25' },
  { row: 'vivid', hue: 'orange', name: 'orangeDark', bg: '#D54401', text: '#FFFFFF' },
  { row: 'vivid', hue: 'red', name: 'redDark', bg: '#DC043B', text: '#FFFFFF' },
  { row: 'vivid', hue: 'pink', name: 'pinkDark', bg: '#DD04A8', text: '#FFFFFF' },
  { row: 'vivid', hue: 'purple', name: 'purpleDark', bg: '#7C37EF', text: '#FFFFFF' },
  { row: 'vivid', hue: 'gray', name: 'grayDark', bg: '#616670', text: '#FFFFFF' },

  // Row 3 — Darker
  { row: 'dark', hue: 'blue', name: 'blueDarker', bg: '#0D52AC', text: '#FFFFFF' },
  { row: 'dark', hue: 'cyan', name: 'cyanDarker', bg: '#0F68A2', text: '#FFFFFF' },
  { row: 'dark', hue: 'teal', name: 'tealDarker', bg: '#17726E', text: '#FFFFFF' },
  { row: 'dark', hue: 'green', name: 'greenDarker', bg: '#006400', text: '#FFFFFF' },
  { row: 'dark', hue: 'yellow', name: 'yellowDarker', bg: '#AF6002', text: '#FFFFFF' },
  { row: 'dark', hue: 'orange', name: 'orangeDarker', bg: '#AA2D00', text: '#FFFFFF' },
  { row: 'dark', hue: 'red', name: 'redDarker', bg: '#B10F41', text: '#FFFFFF' },
  { row: 'dark', hue: 'pink', name: 'pinkDarker', bg: '#AB0A83', text: '#FFFFFF' },
  { row: 'dark', hue: 'purple', name: 'purpleDarker', bg: '#6231AE', text: '#FFFFFF' },
  { row: 'dark', hue: 'gray', name: 'grayDarker', bg: '#41454D', text: '#FFFFFF' },
];

export const SELECT_PALETTE: SelectColorSwatch[] = AIRTABLE_40_COLORS;

function normalizeColorToHex(color: string): string {
  const raw = String(color || '').trim();
  if (!raw) return '';
  if (raw.startsWith('#')) {
    if (raw.length === 4) {
      return `#${raw[1]}${raw[1]}${raw[2]}${raw[2]}${raw[3]}${raw[3]}`.toUpperCase();
    }
    return raw.toUpperCase();
  }
  const rgbMatch = raw.match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i);
  if (rgbMatch) {
    const r = Math.min(255, Number(rgbMatch[1])).toString(16).padStart(2, '0');
    const g = Math.min(255, Number(rgbMatch[2])).toString(16).padStart(2, '0');
    const b = Math.min(255, Number(rgbMatch[3])).toString(16).padStart(2, '0');
    return `#${r}${g}${b}`.toUpperCase();
  }
  return raw.toUpperCase();
}

const SWATCH_TEXT_BY_HEX = new Map<string, string>(
  AIRTABLE_40_COLORS.map((s) => [s.bg.toUpperCase(), s.text]),
);

/**
 * Resolves exact Airtable foreground text color (#1D1F25 or #FFFFFF) for any swatch or custom hex/rgb color.
 */
export function getSwatchTextColor(bg: string): string {
  const hex = normalizeColorToHex(bg);
  const exact = SWATCH_TEXT_BY_HEX.get(hex);
  if (exact) return exact;
  if (/^#[0-9A-F]{6}$/.test(hex)) {
    const r = parseInt(hex.slice(1, 3), 16);
    const g = parseInt(hex.slice(3, 5), 16);
    const b = parseInt(hex.slice(5, 7), 16);
    const yiq = (r * 299 + g * 587 + b * 114) / 1000;
    return yiq < 145 ? '#FFFFFF' : '#1D1F25';
  }
  return '#1D1F25';
}
