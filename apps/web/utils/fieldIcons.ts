import {
  AlignLeft,
  ArrowLeftRight,
  Braces,
  Calculator,
  Calendar,
  CalendarClock,
  CalendarPlus,
  CalendarRange,
  CheckSquare,
  CircleChevronDown,
  Clock,
  Clock3,
  DollarSign,
  Fingerprint,
  Hash,
  History,
  Layers,
  Link,
  ListChecks,
  ListOrdered,
  Mail,
  MapPin,
  MousePointerClick,
  Palette,
  Paperclip,
  Percent,
  Phone,
  QrCode,
  ScanBarcode,
  Search,
  Shapes,
  Sigma,
  Star,
  Type,
  User,
  UserCog,
  UserPlus,
} from 'lucide-vue-next';
import { UITypes } from '@nc/shared';

export function iconForFieldType(type: UITypes | string) {
  switch (type) {
    case UITypes.LinkToAnotherRecord: return ArrowLeftRight;
    case UITypes.SingleLineText: return Type;
    case UITypes.LongText: return AlignLeft;
    case UITypes.Attachment: return Paperclip;
    case UITypes.Checkbox: return CheckSquare;
    case UITypes.MultiSelect: return ListChecks;
    case UITypes.SingleSelect: return CircleChevronDown;
    case UITypes.User: return User;
    case UITypes.Date: return Calendar;
    case UITypes.DateTime: return CalendarClock;
    case UITypes.PhoneNumber: return Phone;
    case UITypes.Email: return Mail;
    case UITypes.URL: return Link;
    case UITypes.Number:
    case UITypes.Decimal: return Hash;
    case UITypes.Currency: return DollarSign;
    case UITypes.Percent: return Percent;
    case UITypes.Duration: return Clock;
    case UITypes.Rating: return Star;
    case UITypes.Formula: return Sigma;
    case UITypes.Rollup: return Layers;
    case UITypes.Count: return Calculator;
    case UITypes.Lookup: return Search;
    case UITypes.CreatedTime: return CalendarPlus;
    case UITypes.LastModifiedTime: return History;
    case UITypes.CreatedBy: return UserPlus;
    case UITypes.LastModifiedBy: return UserCog;
    case UITypes.AutoNumber: return ListOrdered;
    case UITypes.Barcode: return ScanBarcode;
    case UITypes.QrCode: return QrCode;
    case UITypes.Button: return MousePointerClick;
    case UITypes.Colour: return Palette;
    case UITypes.Year: return CalendarRange;
    case UITypes.Time: return Clock3;
    case UITypes.GeoData: return MapPin;
    case UITypes.Geometry: return Shapes;
    case UITypes.JSON: return Braces;
    case UITypes.UUID: return Fingerprint;
    default: return Type;
  }
}
