import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { AMENITY_ICONS, AMENITY_KEYS, Icon, type AmenityKey } from './icons';

const REQUIRED_AMENITIES: AmenityKey[] = [
  'wifi',
  'tv',
  'roomService',
  'safe',
  'ironing',
  'smartCardDoor',
  'orthopedicMattress',
  'kingBed',
  'queenBed',
  'singleBeds',
  'guests',
  'roomSize',
  'fridge',
  'microwave',
  'miniKitchenette',
  'ipPhone',
  'balcony',
  'loungeArea',
  'freeCancellation',
];

describe('amenity icon registry', () => {
  it('covers every room amenity the guest pages render', () => {
    expect(AMENITY_KEYS).toEqual(expect.arrayContaining(REQUIRED_AMENITIES));
    for (const key of REQUIRED_AMENITIES) {
      expect(AMENITY_ICONS[key], `missing icon component for ${key}`).toBeTruthy();
    }
  });

  it('renders a decorative inline SVG instead of a font ligature', () => {
    const { container } = render(<Icon name="wifi" />);
    const svg = container.querySelector('svg');
    expect(svg).toBeInTheDocument();
    expect(svg).toHaveAttribute('aria-hidden', 'true');
    expect(container.textContent).toBe('');
  });

  it('renders an accessible name when the icon carries meaning', () => {
    render(<Icon name="wifi" label="Wi-Fi" />);
    const icon = screen.getByRole('img', { name: 'Wi-Fi' });
    expect(icon.tagName.toLowerCase()).toBe('svg');
    expect(icon).not.toHaveAttribute('aria-hidden');
  });

  it('falls back to a neutral check icon for unknown names', () => {
    const { container } = render(<Icon name="definitely_not_a_real_icon" />);
    expect(container.querySelector('svg')).toBeInTheDocument();
    expect(container.textContent).not.toContain('definitely_not_a_real_icon');
  });
});
