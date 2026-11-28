import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import React from 'react';
import { sponsorLine, sponsorNames, DocLink } from './councilParts.jsx';

afterEach(cleanup);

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

describe('sponsorLine unknown roles', () => {
  it('names an entry with an unknown role under Sponsored by', () => {
    expect(sponsorLine([sp('Member A', 'lead')])).toBe('Sponsored by Member A');
    expect(sponsorLine([{ name: 'Member A' }, sp('Member B', 'cosponsor')])).toBe('Sponsored by Member A, co-sponsored by Member B');
  });
});

describe('sponsorNames', () => {
  it('returns an empty string for null', () => {
    expect(sponsorNames(null)).toBe('');
  });
});

describe('DocLink', () => {
  it('shows an icon, not words', () => {
    render(<DocLink href="https://x/d" label="Minutes for Ord 1" kind="Minutes" />);
    const link = screen.getByRole('link', { name: 'Minutes for Ord 1 (opens in a new tab)' });
    expect(link.getAttribute('href')).toBe('https://x/d');
    expect(link.getAttribute('title')).toBe('Minutes');
    expect(link.textContent).toBe('');
    expect(link.querySelector('svg').getAttribute('aria-hidden')).toBe('true');
  });
  it('dims on hover and restores on leave', () => {
    render(<DocLink href="https://x/d" label="Minutes for Ord 1" kind="Minutes" />);
    const link = screen.getByRole('link', { name: 'Minutes for Ord 1 (opens in a new tab)' });
    fireEvent.mouseEnter(link);
    expect(link.style.opacity).toBe('0.7');
    expect(link.style.textDecoration).not.toBe('underline');
    fireEvent.mouseLeave(link);
    expect(link.style.opacity).toBe('1');
  });
});
