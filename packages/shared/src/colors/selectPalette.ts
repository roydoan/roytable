export interface SelectColorSwatch {
  row: 'lightest' | 'soft' | 'vivid' | 'dark';
  hue: 'neutral' | 'red' | 'orange' | 'yellow' | 'green' | 'teal' | 'blue' | 'purple' | 'pink';
  bg: string;
  text: string;
}

/**
 * Exact 36-swatch SingleSelect / MultiSelect palette extracted from
 * scan_outputs/06_interactive_views_deep_scan.md (4 rows x 9 hues).
 */
export const SELECT_PALETTE: SelectColorSwatch[] = [
  // Row 1 (Lightest)
  { row: 'lightest', hue: 'neutral', bg: 'rgb(244,244,245)', text: 'rgb(82,82,90)' },
  { row: 'lightest', hue: 'red', bg: 'rgb(255,219,217)', text: 'rgb(136,37,32)' },
  { row: 'lightest', hue: 'orange', bg: 'rgb(254,230,214)', text: 'rgb(117,63,28)' },
  { row: 'lightest', hue: 'yellow', bg: 'rgb(255,240,209)', text: 'rgb(103,77,24)' },
  { row: 'lightest', hue: 'green', bg: 'rgb(212,247,224)', text: 'rgb(22,91,46)' },
  { row: 'lightest', hue: 'teal', bg: 'rgb(202,248,247)', text: 'rgb(21,89,88)' },
  { row: 'lightest', hue: 'blue', bg: 'rgb(215,242,255)', text: 'rgb(26,84,112)' },
  { row: 'lightest', hue: 'purple', bg: 'rgb(229,212,245)', text: 'rgb(92,40,142)' },
  { row: 'lightest', hue: 'pink', bg: 'rgb(254,216,244)', text: 'rgb(130,30,103)' },

  // Row 2 (Soft)
  { row: 'soft', hue: 'neutral', bg: 'rgb(213,213,217)', text: 'rgb(64,64,71)' },
  { row: 'soft', hue: 'red', bg: 'rgb(255,146,140)', text: 'rgb(73,20,17)' },
  { row: 'soft', hue: 'orange', bg: 'rgb(252,180,131)', text: 'rgb(80,44,19)' },
  { row: 'soft', hue: 'yellow', bg: 'rgb(253,216,137)', text: 'rgb(87,65,20)' },
  { row: 'soft', hue: 'green', bg: 'rgb(125,230,163)', text: 'rgb(17,71,37)' },
  { row: 'soft', hue: 'teal', bg: 'rgb(125,236,232)', text: 'rgb(18,75,73)' },
  { row: 'soft', hue: 'blue', bg: 'rgb(134,217,255)', text: 'rgb(20,64,85)' },
  { row: 'soft', hue: 'purple', bg: 'rgb(177,125,225)', text: 'rgb(11,11,14)' },
  { row: 'soft', hue: 'pink', bg: 'rgb(253,137,221)', text: 'rgb(70,17,56)' },

  // Row 3 (Vivid)
  { row: 'vivid', hue: 'neutral', bg: 'rgb(106,113,132)', text: 'rgb(255,255,255)' },
  { row: 'vivid', hue: 'red', bg: 'rgb(255,74,63)', text: 'rgb(11,11,14)' },
  { row: 'vivid', hue: 'orange', bg: 'rgb(250,130,49)', text: 'rgb(37,20,9)' },
  { row: 'vivid', hue: 'yellow', bg: 'rgb(252,190,58)', text: 'rgb(71,53,17)' },
  { row: 'vivid', hue: 'green', bg: 'rgb(39,214,101)', text: 'rgb(13,53,27)' },
  { row: 'vivid', hue: 'teal', bg: 'rgb(47,223,217)', text: 'rgb(15,63,62)' },
  { row: 'vivid', hue: 'blue', bg: 'rgb(54,191,255)', text: 'rgb(13,43,58)' },
  { row: 'vivid', hue: 'purple', bg: 'rgb(125,38,205)', text: 'rgb(255,255,255)' },
  { row: 'vivid', hue: 'pink', bg: 'rgb(252,58,198)', text: 'rgb(11,11,14)' },

  // Row 4 (Dark)
  { row: 'dark', hue: 'neutral', bg: 'rgb(55,65,81)', text: 'rgb(209,213,220)' },
  { row: 'dark', hue: 'red', bg: 'rgb(125,39,33)', text: 'rgb(238,215,213)' },
  { row: 'dark', hue: 'orange', bg: 'rgb(150,78,29)', text: 'rgb(255,255,255)' },
  { row: 'dark', hue: 'yellow', bg: 'rgb(101,76,23)', text: 'rgb(244,239,226)' },
  { row: 'dark', hue: 'green', bg: 'rgb(16,86,40)', text: 'rgb(203,238,215)' },
  { row: 'dark', hue: 'teal', bg: 'rgb(25,95,93)', text: 'rgb(243,250,250)' },
  { row: 'dark', hue: 'blue', bg: 'rgb(22,76,102)', text: 'rgb(206,227,237)' },
  { row: 'dark', hue: 'purple', bg: 'rgb(100,30,164)', text: 'rgb(232,219,243)' },
  { row: 'dark', hue: 'pink', bg: 'rgb(101,23,79)', text: 'rgb(230,188,218)' },
];
