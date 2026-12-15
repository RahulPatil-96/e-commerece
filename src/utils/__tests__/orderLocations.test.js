import { describe, expect, it } from 'vitest';
import { projectEquirectangular, resolveOrderCoordinates } from '../orderLocations';

describe('resolveOrderCoordinates', () => {
  it('resolves known Indian and global cities', () => {
    const blr = resolveOrderCoordinates('Bengaluru', 'Karnataka');
    expect(blr).toMatchObject({ matchedBy: 'city' });
    expect(blr.lat).toBeCloseTo(12.97, 1);
    expect(blr.lon).toBeCloseTo(77.59, 1);

    const lon = resolveOrderCoordinates('London', 'United Kingdom');
    expect(lon).toMatchObject({ matchedBy: 'city' });
    expect(lon.lat).toBeCloseTo(51.5, 1);
  });

  it('falls back to state/country when city is unknown', () => {
    const fallback = resolveOrderCoordinates('Small Town', 'Maharashtra');
    expect(fallback).toMatchObject({ matchedBy: 'state' });
    expect(fallback.lat).toBeCloseTo(19.75, 1);
  });

  it('returns null when neither city nor state matches', () => {
    expect(resolveOrderCoordinates('Unknown', '')).toBeNull();
  });
});

describe('projectEquirectangular', () => {
  it('projects prime meridian & equator to center of 1000x500 canvas', () => {
    expect(projectEquirectangular(0, 0)).toEqual({ x: 500, y: 250 });
  });
});
