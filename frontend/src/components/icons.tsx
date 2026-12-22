import { useSyncExternalStore, type CSSProperties, type ReactNode, type SVGProps } from 'react';
import {
  AlertCircle,
  Armchair,
  ArrowLeft,
  ArrowRight,
  Balcony,
  BedDouble,
  BedSingle,
  BookOpen,
  Building2,
  Calendar,
  CalendarCheck,
  Car,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  ConciergeBell,
  CookingPot,
  CreditCard,
  Download,
  ExternalLink,
  FlaskConical,
  Footprints,
  GraduationCap,
  Info,
  Leaf,
  LockKeyhole,
  Mail,
  MapPin,
  Menu,
  MessageCircle,
  MessageSquare,
  Microwave,
  ParkingCircle,
  PencilLine,
  PersonStanding,
  Phone,
  Printer,
  Refrigerator,
  Ruler,
  Search,
  ShieldCheck,
  Shirt,
  Star,
  Sun,
  Swords,
  TimerOff,
  Tv,
  Users,
  UtensilsCrossed,
  WalletCards,
  Wifi,
  WifiOff,
  X,
  XCircle,
  type IconComponent,
  type IconProps as SvgIconProps,
} from './icons/icons';

/**
 * Canonical amenity keys used by room, booking and facility data.
 *
 * The keys describe the guest benefit rather than the glyph that renders it.
 * All icons come from the single inline SVG factory, so a missing or blocked
 * icon font can never leak a ligature name such as `square_foot` into the page.
 */
export const AMENITY_ICONS = {
  wifi: Wifi,
  tv: Tv,
  roomService: ConciergeBell,
  safe: LockKeyhole,
  ironing: Shirt,
  smartCardDoor: CreditCard,
  orthopedicMattress: BedDouble,
  kingBed: BedDouble,
  queenBed: BedDouble,
  singleBeds: BedSingle,
  guests: Users,
  roomSize: Ruler,
  fridge: Refrigerator,
  microwave: Microwave,
  miniKitchenette: CookingPot,
  ipPhone: Phone,
  balcony: Balcony,
  loungeArea: Armchair,
  freeCancellation: CalendarCheck,
} as const satisfies Record<string, IconComponent>;

export type AmenityKey = keyof typeof AMENITY_ICONS;

export const AMENITY_KEYS = Object.keys(AMENITY_ICONS) as AmenityKey[];

const FALLBACK_ICON = Check;

/** Compatibility map for the Material Symbols names still stored in older data. */
export const MATERIAL_ICON_MAP = {
  accessible: ShieldCheck,
  account_balance: Building2,
  account_balance_wallet: WalletCards,
  airport_shuttle: Car,
  arrow_back: ArrowLeft,
  arrow_forward: ArrowRight,
  auto_stories: BookOpen,
  badge: ShieldCheck,
  balcony: Balcony,
  bed: BedDouble,
  bolt: Sun,
  calendar_add_on: Calendar,
  calendar_month: Calendar,
  call: Phone,
  campaign: MessageCircle,
  cancel: XCircle,
  check: Check,
  check_circle: CheckCircle2,
  chevron_left: ChevronLeft,
  chevron_right: ChevronRight,
  circle: Check,
  close: X,
  coffee: CookingPot,
  credit_card: CreditCard,
  directions_bike: Footprints,
  directions_car: Car,
  directions_run: Footprints,
  directions_walk: Footprints,
  door_front: Building2,
  download: Download,
  eco: Leaf,
  edit_calendar: CalendarCheck,
  edit_note: PencilLine,
  error: AlertCircle,
  event_available: CalendarCheck,
  event_seat: Armchair,
  expand_less: ChevronLeft,
  expand_more: ChevronRight,
  fact_check: CheckCircle2,
  fitness_center: Armchair,
  group: Users,
  group_work: Users,
  groups: Users,
  hourglass_top: Clock,
  inbox: Mail,
  info: Info,
  iron: Shirt,
  kitchen: Refrigerator,
  local_offer: Star,
  local_parking: ParkingCircle,
  location_on: MapPin,
  lock: LockKeyhole,
  logout: ArrowRight,
  mail: Mail,
  mark_email_unread: Mail,
  meeting_room: Building2,
  menu: Menu,
  microwave: Microwave,
  open_in_new: ExternalLink,
  payments: WalletCards,
  phone: Phone,
  print: Printer,
  refresh: ArrowRight,
  restaurant: UtensilsCrossed,
  room_service: ConciergeBell,
  schedule: Clock,
  school: GraduationCap,
  science: FlaskConical,
  search: Search,
  self_improvement: PersonStanding,
  shower: Shirt,
  single_bed: BedSingle,
  smartphone: Phone,
  sms: MessageSquare,
  spa: Leaf,
  sports_martial_arts: Swords,
  square_foot: Ruler,
  star: Star,
  table_restaurant: UtensilsCrossed,
  task_alt: CheckCircle2,
  timer: Clock,
  timer_off: TimerOff,
  tv: Tv,
  undo: ArrowLeft,
  verified: ShieldCheck,
  verified_user: ShieldCheck,
  wb_sunny: Sun,
  weight: Ruler,
  wifi: Wifi,
  wifi_off: WifiOff,
  work: Building2,
  notifications: Info,
  volume_off: WifiOff,
  volume_up: Star,
  install_app: Download,
} as const satisfies Record<string, IconComponent>;

export type MaterialIconName = keyof typeof MATERIAL_ICON_MAP;

interface IconBaseProps {
  /** Decorative by default; pass `label` when the icon carries meaning. */
  label?: string;
  className?: string;
  size?: number | string;
  strokeWidth?: number;
  style?: CSSProperties;
  /** Filled glyphs (for example rating stars) opt in explicitly. */
  fill?: string;
  'aria-hidden'?: boolean | 'true' | 'false';
}

export interface IconProps extends IconBaseProps {
  /** Legacy Material Symbols name or any canonical amenity key. */
  name: string;
  filled?: boolean;
}

/*
 * Prerendered pages keep a compact, correctly sized slot for every icon and
 * hydrate the real inline SVG only in the browser. `useSyncExternalStore`
 * guarantees the server snapshot is used during hydration, so there is no
 * markup mismatch, and the client snapshot swaps slots for SVGs immediately.
 */
const subscribeToClient = () => () => {};
const getClientSnapshot = () => true;
const getServerSnapshot = () => false;

function useHydratedIcon() {
  return useSyncExternalStore(
    subscribeToClient,
    getClientSnapshot,
    getServerSnapshot,
  );
}

function iconSlot({
  className,
  size,
  style,
  label,
  'aria-hidden': ariaHidden,
}: IconBaseProps): ReactNode {
  const dimension = typeof size === 'number' ? `${size}px` : size;
  return (
    <span
      aria-hidden={ariaHidden ?? (label ? undefined : true)}
      aria-label={label}
      role={label ? 'img' : undefined}
      className={className}
      data-icon-slot=""
      style={{
        display: 'inline-block',
        flexShrink: 0,
        width: dimension,
        height: dimension,
        ...style,
      }}
    />
  );
}

/**
 * Same hydration-deferred treatment for the handful of hand-written brand
 * SVGs (social icons, floating WhatsApp button) that do not come from the
 * inline icon factory.
 */
export function DeferredGraphic({
  width,
  height,
  children,
  ...props
}: SVGProps<SVGSVGElement> & { width: number | string; height: number | string }) {
  if (!useHydratedIcon()) {
    return (
      <span
        data-icon-slot=""
        aria-hidden="true"
        style={{
          display: 'inline-block',
          flexShrink: 0,
          width: `${width}px`,
          height: `${height}px`,
        }}
      />
    );
  }

  return (
    <svg width={width} height={height} {...props}>
      {children}
    </svg>
  );
}

/** Render an inline SVG for a Material Symbols name or canonical amenity key. */
export function Icon({
  name,
  label,
  className,
  size = 20,
  strokeWidth = 1.8,
  style,
  fill,
  'aria-hidden': ariaHidden,
}: IconProps) {
  const Component: IconComponent =
    MATERIAL_ICON_MAP[name as MaterialIconName] ??
    AMENITY_ICONS[name as AmenityKey] ??
    FALLBACK_ICON;

  if (!useHydratedIcon()) {
    return iconSlot({ className, size, style, label, 'aria-hidden': ariaHidden });
  }

  return (
    <Component
      aria-hidden={ariaHidden ?? (label ? undefined : true)}
      aria-label={label}
      role={label ? 'img' : undefined}
      focusable="false"
      className={className}
      size={size}
      strokeWidth={strokeWidth}
      style={style}
      fill={fill}
    />
  );
}

export interface AmenityIconProps extends IconBaseProps {
  name: AmenityKey;
}

/** Icon for a canonical amenity key, with a safe check fallback. */
export function AmenityIcon({
  name,
  label,
  className,
  size = 18,
  strokeWidth = 1.8,
  style,
}: AmenityIconProps) {
  const Component: IconComponent = AMENITY_ICONS[name] ?? FALLBACK_ICON;

  if (!useHydratedIcon()) {
    return iconSlot({
      className,
      size,
      style,
      label,
      'aria-hidden': label ? undefined : true,
    });
  }

  return (
    <Component
      aria-hidden={label ? undefined : true}
      aria-label={label}
      role={label ? 'img' : undefined}
      focusable="false"
      className={className}
      size={size}
      strokeWidth={strokeWidth}
      style={style}
    />
  );
}

/** Shared wrapper that keeps amenity rows aligned to a fixed icon box. */
export function AmenityIconBox({
  name,
  className = '',
}: {
  name: AmenityKey;
  className?: string;
}) {
  return (
    <span className={`amenity-icon-box shrink-0 ${className}`.trim()}>
      <AmenityIcon name={name} size={18} />
    </span>
  );
}

export type { IconComponent, SvgIconProps as IconSvgProps };
