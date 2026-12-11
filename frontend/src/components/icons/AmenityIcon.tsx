import type { IconComponent } from './icons';
import {
  Armchair,
  BedDouble,
  BedSingle,
  CalendarCheck,
  Check,
  ConciergeBell,
  CreditCard,
  Expand,
  LockKeyhole,
  Microwave,
  Phone,
  Refrigerator,
  Ruler,
  Shirt,
  Tv,
  Users,
  Wifi,
} from './icons';

export type AmenityIconKey =
  | 'wifi'
  | 'tv'
  | 'room_service'
  | 'safe'
  | 'ironing'
  | 'smart_card_door'
  | 'orthopedic_mattress'
  | 'king_bed'
  | 'queen_bed'
  | 'single_beds'
  | 'sleeps'
  | 'room_size'
  | 'fridge'
  | 'microwave'
  | 'mini_kitchenette'
  | 'ip_phone'
  | 'balcony'
  | 'lounge_area'
  | 'free_cancellation';

export const AMENITY_ICON_REGISTRY: Record<AmenityIconKey, IconComponent> = {
  wifi: Wifi,
  tv: Tv,
  room_service: ConciergeBell,
  safe: LockKeyhole,
  ironing: Shirt,
  smart_card_door: CreditCard,
  orthopedic_mattress: BedDouble,
  king_bed: BedDouble,
  queen_bed: BedDouble,
  single_beds: BedSingle,
  sleeps: Users,
  room_size: Ruler,
  fridge: Refrigerator,
  microwave: Microwave,
  mini_kitchenette: Microwave,
  ip_phone: Phone,
  balcony: Expand,
  lounge_area: Armchair,
  free_cancellation: CalendarCheck,
};

export function AmenityIcon({
  name,
  size = 18,
  className = '',
}: {
  name: string;
  size?: number;
  className?: string;
}) {
  const Icon = (AMENITY_ICON_REGISTRY as Record<string, IconComponent>)[name] ?? Check;
  return (
    <Icon
      size={size}
      strokeWidth={1.8}
      aria-hidden="true"
      focusable="false"
      className={className}
    />
  );
}
