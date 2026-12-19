import {
  useSyncExternalStore,
  type CSSProperties,
  type ReactNode,
  type SVGProps,
} from 'react';
import {
  Accessibility,
  AlertCircle,
  Armchair,
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  Balcony,
  Banknote,
  BedDouble,
  BedSingle,
  Bell,
  Bike,
  BookOpen,
  Briefcase,
  Bus,
  Calendar,
  CalendarCheck,
  CalendarClock,
  CalendarPlus,
  Car,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Circle,
  ClipboardCheck,
  Clock,
  Coffee,
  ConciergeBell,
  CookingPot,
  CreditCard,
  DoorOpen,
  Download,
  Dumbbell,
  ExternalLink,
  FlaskConical,
  Footprints,
  GraduationCap,
  Headphones,
  Hotel,
  Hourglass,
  Inbox,
  Info,
  Landmark,
  Leaf,
  LockKeyhole,
  LogOut,
  Mail,
  MapPin,
  Megaphone,
  Menu,
  MessageCircle,
  MessageSquare,
  Mic,
  Microwave,
  ParkingCircle,
  PencilLine,
  PersonStanding,
  Phone,
  Presentation,
  Refrigerator,
  RefreshCw,
  Ruler,
  Search,
  ShieldCheck,
  Shirt,
  ShowerHead,
  Smartphone,
  Sofa,
  Sparkles,
  Star,
  Sun,
  Swords,
  Tag,
  Timer,
  Tv,
  Undo2,
  Users,
  UsersRound,
  Utensils,
  UtensilsCrossed,
  Video,
  Wallet,
  Weight,
  Wifi,
  WifiOff,
  Wine,
  X,
  XCircle,
  Zap,
  type LucideIcon,
  type LucideProps,
} from 'lucide-react';

/**
 * Canonical amenity keys used by room, booking and facility data.
 *
 * Keep this list semantic: the key describes the guest benefit, not the
 * glyph that happens to represent it. Components look the icon up here and
 * render inline SVG, so a missing/blocked font can never leak a ligature name
 * such as `square_foot` into the page.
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
  loungeArea: Sofa,
  freeCancellation: CalendarCheck,
} as const satisfies Record<string, LucideIcon>;

export type AmenityKey = keyof typeof AMENITY_ICONS;

export const AMENITY_KEYS = Object.keys(AMENITY_ICONS) as AmenityKey[];

const FALLBACK_ICON = Check;

/**
 * Compatibility map for the Material Symbols names still stored in older
 * data (seed API payloads, facility cards, navigation). Every guest-facing
 * page renders these through `Icon` instead of a font ligature.
 */
export const MATERIAL_ICON_MAP = {
  accessible: Accessibility,
  account_balance: Landmark,
  account_balance_wallet: Wallet,
  airport_shuttle: Bus,
  arrow_back: ArrowLeft,
  arrow_forward: ArrowRight,
  auto_stories: BookOpen,
  badge: BadgeCheck,
  balcony: Balcony,
  bed: BedDouble,
  bolt: Zap,
  calendar_add_on: CalendarPlus,
  calendar_month: Calendar,
  call: Phone,
  campaign: Megaphone,
  cancel: XCircle,
  chat: MessageCircle,
  check: Check,
  check_circle: CheckCircle2,
  chevron_right: ChevronRight,
  circle: Circle,
  close: X,
  co_present: Presentation,
  coffee: Coffee,
  countertops: CookingPot,
  credit_card: CreditCard,
  directions_bike: Bike,
  directions_car: Car,
  directions_run: Footprints,
  directions_walk: Footprints,
  door_front: DoorOpen,
  download: Download,
  eco: Leaf,
  edit_calendar: CalendarClock,
  edit_note: PencilLine,
  error: AlertCircle,
  event_available: CalendarCheck,
  event_seat: Armchair,
  expand_less: ChevronUp,
  expand_more: ChevronDown,
  fact_check: ClipboardCheck,
  fitness_center: Dumbbell,
  group: Users,
  group_work: UsersRound,
  groups: Users,
  hourglass_top: Hourglass,
  inbox: Inbox,
  info: Info,
  iron: Shirt,
  kitchen: Refrigerator,
  local_bar: Wine,
  local_cafe: Coffee,
  local_offer: Tag,
  local_parking: ParkingCircle,
  location_on: MapPin,
  lock: LockKeyhole,
  logout: LogOut,
  mail: Mail,
  mark_email_unread: Mail,
  meeting_room: DoorOpen,
  menu: Menu,
  mic: Mic,
  microwave: Microwave,
  open_in_new: ExternalLink,
  payments: Banknote,
  phone: Phone,
  refresh: RefreshCw,
  restaurant: UtensilsCrossed,
  room_service: ConciergeBell,
  schedule: Clock,
  school: GraduationCap,
  science: FlaskConical,
  search: Search,
  self_improvement: PersonStanding,
  sell: Tag,
  shower: ShowerHead,
  single_bed: BedSingle,
  smartphone: Smartphone,
  sms: MessageSquare,
  spa: Sparkles,
  sports_martial_arts: Swords,
  square_foot: Ruler,
  star: Star,
  support_agent: Headphones,
  table_restaurant: Utensils,
  task_alt: CheckCircle2,
  timer: Timer,
  tv: Tv,
  undo: Undo2,
  verified: BadgeCheck,
  verified_user: ShieldCheck,
  videocam: Video,
  villa: Hotel,
  wb_sunny: Sun,
  weight: Weight,
  wifi: Wifi,
  wifi_off: WifiOff,
  work: Briefcase,
  notifications: Bell,
  volume_off: WifiOff,
  volume_up: Tv,
  install_app: Download,
} as const satisfies Record<string, LucideIcon>;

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
 * hydrate the real inline SVG only in the browser. Inline path data accounted
 * for ~41 KiB of the home page HTML (89 icons); deferred icon markup keeps the
 * crawler snapshot small without hiding any guest-facing text or deferring the
 * interactive bundle. `useSyncExternalStore` guarantees the server snapshot is
 * used during hydration, so there is no markup mismatch, and the client
 * snapshot swaps the slots for SVGs immediately afterwards.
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
 * SVGs (social icons, floating WhatsApp button) that do not come from Lucide.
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

/**
 * Render an inline SVG icon for a Material Symbols name.
 *
 * Unknown names deliberately fall back to a neutral check icon rather than
 * printing the name as text.
 */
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
  const Component =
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
  const Component = AMENITY_ICONS[name] ?? FALLBACK_ICON;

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

export type { LucideIcon, LucideProps };
