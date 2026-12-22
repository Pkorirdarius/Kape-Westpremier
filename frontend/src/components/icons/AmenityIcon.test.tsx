import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { AMENITY_ICON_REGISTRY, AmenityIcon } from './AmenityIcon';

const ROOM_AMENITY_KEYS = [
  'wifi',
  'tv',
  'room_service',
  'safe',
  'ironing',
  'smart_card_door',
  'orthopedic_mattress',
  'king_bed',
  'queen_bed',
  'single_beds',
  'sleeps',
  'room_size',
  'fridge',
  'microwave',
  'mini_kitchenette',
  'ip_phone',
  'balcony',
  'lounge_area',
  'free_cancellation',
] as const;

describe('AmenityIcon registry', () => {
  it('maps every room amenity key to an icon', () => {
    for (const key of ROOM_AMENITY_KEYS) {
      expect(AMENITY_ICON_REGISTRY[key]).toBeTruthy();
    }
  });

  it('falls back to a check icon and never renders ligature text', () => {
    const { container } = render(<AmenityIcon name="not_a_real_icon" />);
    expect(container.querySelector('svg')).toBeTruthy();
    expect(container.textContent).not.toMatch(/[A-Z_]{4,}|[a-z]+_[a-z_]+/);
  });
});
