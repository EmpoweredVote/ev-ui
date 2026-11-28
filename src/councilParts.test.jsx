import { describe, it, expect } from 'vitest';
import { sponsorLine, sponsorNames } from './councilParts.jsx';

const sp = (name, role) => ({ politician_id: name, name, role });

describe('sponsorLine', () => {
  it('is empty for a missing or empty list', () => {
    expect(sponsorLine()).toBe('');
    expect(sponsorLine([])).toBe('');
  });
  it('is empty for null', () => {
    expect(sponsorLine(null)).toBe('');
  });
  it('names the sponsor', () => {
    expect(sponsorLine([sp('Member A', 'sponsor')])).toBe('Sponsored by Member A');
  });
  it('adds co-sponsors', () => {
    expect(sponsorLine([sp('Member A', 'sponsor'), sp('Member B', 'cosponsor'), sp('Member C', 'cosponsor')]))
      .toBe('Sponsored by Member A, co-sponsored by Member B and Member C');
  });
  it('reads Co-sponsored by when there is no sponsor', () => {
    expect(sponsorLine([sp('Member B', 'cosponsor')])).toBe('Co-sponsored by Member B');
  });
});

describe('sponsorNames', () => {
  it('returns an empty string for null', () => {
    expect(sponsorNames(null)).toBe('');
  });
});
