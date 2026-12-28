import {
  BarChart3,
  BookOpen,
  Briefcase,
  Building2,
  Calendar,
  CheckSquare,
  ClipboardList,
  Database,
  FileSpreadsheet,
  Folder,
  Globe,
  Heart,
  Layers,
  Package,
  Rocket,
  ShoppingCart,
  Table2,
  Users,
} from 'lucide-vue-next';

export interface BaseIconOption {
  id: string;
  key: string;
  label: string;
  component: any;
}

export const BASE_ICON_LIST: BaseIconOption[] = [
  { id: 'initials', key: 'initials', label: 'Aa', component: null },
  { id: 'database', key: 'database', label: 'Database', component: Database },
  { id: 'briefcase', key: 'briefcase', label: 'Briefcase', component: Briefcase },
  { id: 'folder', key: 'folder', label: 'Folder', component: Folder },
  { id: 'table', key: 'table', label: 'Table', component: Table2 },
  { id: 'calendar', key: 'calendar', label: 'Calendar', component: Calendar },
  { id: 'shopping-cart', key: 'shopping-cart', label: 'Commerce', component: ShoppingCart },
  { id: 'users', key: 'users', label: 'Team', component: Users },
  { id: 'chart', key: 'chart', label: 'Analytics', component: BarChart3 },
  { id: 'rocket', key: 'rocket', label: 'Launch', component: Rocket },
  { id: 'check-square', key: 'check-square', label: 'Tasks', component: CheckSquare },
  { id: 'clipboard', key: 'clipboard', label: 'Checklist', component: ClipboardList },
  { id: 'package', key: 'package', label: 'Inventory', component: Package },
  { id: 'building', key: 'building', label: 'Company', component: Building2 },
  { id: 'book', key: 'book', label: 'Docs', component: BookOpen },
  { id: 'layers', key: 'layers', label: 'Projects', component: Layers },
  { id: 'spreadsheet', key: 'spreadsheet', label: 'Sheet', component: FileSpreadsheet },
  { id: 'globe', key: 'globe', label: 'Web', component: Globe },
  { id: 'heart', key: 'heart', label: 'Favorite', component: Heart },
];

export const BASE_ICON_OPTIONS: BaseIconOption[] = [
  { id: 'letter', key: 'letter', label: 'Letter', component: null },
  ...BASE_ICON_LIST.filter((i) => i.component),
];

const ICON_MAP: Record<string, any> = Object.fromEntries(
  BASE_ICON_LIST.filter((i) => i.component).map((i) => [i.key, i.component]),
);

export function resolveBaseIconComponent(iconKey?: string | null) {
  if (!iconKey || iconKey === 'initials' || iconKey === 'letter' || iconKey === 'database') {
    return null;
  }
  return ICON_MAP[iconKey] || null;
}

export const BASE_COLOR_SWATCHES: string[] = [
  '#166EE1',
  '#2563EB',
  '#0284C7',
  '#0D9488',
  '#048A0E',
  '#16A34A',
  '#65A30D',
  '#CA8A04',
  '#D97706',
  '#EA580C',
  '#D54401',
  '#DC043B',
  '#E11D48',
  '#DD04A8',
  '#9333EA',
  '#7C37EF',
  '#4F46E5',
  '#41454D',
];

export const BASE_APPEARANCE_COLORS: string[] = [
  ...BASE_COLOR_SWATCHES,
  '#0F68A2',
  '#17726E',
  '#AF6002',
  '#334155',
  '#64748B',
  '#0F172A',
];
