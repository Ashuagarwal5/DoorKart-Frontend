import { describe, expect, it } from 'vitest';

import { landmarkText, mapsLink } from './address';

describe('landmarkText', () => {
  it('adds "Near" only to a bare name', () => {
    expect(landmarkText('City Hospital')).toBe('Near City Hospital');
    expect(landmarkText('Near THE PIZZERIA')).toBe('Near THE PIZZERIA');
    expect(landmarkText(' near the temple ')).toBe('near the temple');
    expect(landmarkText('Opposite the post office')).toBe('Opposite the post office');
    expect(landmarkText('Opp. SBI Bank')).toBe('Opp. SBI Bank');
    // Only whole words count: this is a name.
    expect(landmarkText('Nearbuy Store')).toBe('Near Nearbuy Store');
  });

  it('is null without a landmark', () => {
    expect(landmarkText(null)).toBeNull();
    expect(landmarkText(undefined)).toBeNull();
    expect(landmarkText('  ')).toBeNull();
  });
});

describe('mapsLink', () => {
  const place = { addressLine1: '12, Gandhi Nagar', area: 'Main Market', city: 'Sambhar', pincode: '303604' };

  it('gives directions to the pin when there is one', () => {
    expect(mapsLink({ ...place, latitude: 26.91, longitude: 75.18 })).toEqual({
      label: 'Navigate to pin',
      href: 'https://www.google.com/maps/dir/?api=1&destination=26.91,75.18',
    });
  });

  it('searches the typed address without a pin, and on an older server that sends none', () => {
    const search = { label: 'Open in Maps', href: 'https://www.google.com/maps/search/?api=1&query=12%2C%20Gandhi%20Nagar%2C%20Main%20Market%2C%20Sambhar%20303604' };
    expect(mapsLink({ ...place, latitude: null, longitude: null })).toEqual(search);
    expect(mapsLink(place)).toEqual(search);
  });
});
