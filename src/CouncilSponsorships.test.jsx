import { describe, it, expect, afterEach } from 'vitest';
import { render, cleanup, screen, fireEvent, within } from '@testing-library/react';
import React from 'react';
import CouncilSponsorships from './CouncilSponsorships.jsx';
import { sponsorNames, statusWord } from './councilParts.jsx';

afterEach(cleanup);

const item = (over = {}) => ({
  bill_id: 'b1',
  number: 'Ord 1',
  title: 'Test ordinance one',
  url: 'https://x/1',
  amendment_label: null,
  role: 'sponsor',
  co_sponsors: [],
  sentence: null,
  document_url: null,
  status: 'passed',
  ...over,
});

describe('CouncilSponsorships', () => {
  it('renders the heading and items in the order given', () => {
    const items = [item(), item({ bill_id: 'b2', number: 'Ord 2', title: 'Test ordinance two' })];
    const { container } = render(<CouncilSponsorships items={items} />);
    expect(screen.getByRole('heading', { name: 'Authored and co-sponsored' })).toBeTruthy();
    const text = container.textContent;
    expect(text.indexOf('Ord 1')).toBeLessThan(text.indexOf('Ord 2'));
    const link = screen.getByRole('link', { name: 'Legislation page for Ord 1 (opens in a new tab)' });
    expect(link.getAttribute('href')).toBe('https://x/1');
  });

  it('shows the amendment label, role and other sponsors', () => {
    const items = [item({
      amendment_label: 'Amendment 01',
      role: 'cosponsor',
      co_sponsors: [{ name: 'Member B', role: 'sponsor' }, { name: 'Member C', role: 'cosponsor' }],
    })];
    const { container } = render(<CouncilSponsorships items={items} />);
    expect(container.textContent).toContain('Amendment 01');
    expect(container.textContent).toContain('Co-sponsor, with Member B and Member C');
  });

  it('reads Adopted for a passed item, Passed for a passed amendment, and passes other statuses through', () => {
    const items = [
      item({ bill_id: 'a', status: 'passed' }),
      item({ bill_id: 'am', number: 'Ord 9', amendment_label: 'Amendment 01', status: 'passed' }),
      item({ bill_id: 'b', number: 'Ord 2', status: 'failed' }),
      item({ bill_id: 'c', number: 'Ord 3', status: 'Withdrawn' }),
      item({ bill_id: 'd', number: 'Ord 4', status: 'No recorded vote' }),
      item({ bill_id: 'e', number: 'Ord 5', status: null }),
    ];
    render(<CouncilSponsorships items={items} />);
    const statusOf = (n) => within(screen.getByText(n).closest('[data-testid="sponsorship"]')).queryByTestId('status')?.textContent;
    expect(statusOf('Ord 1')).toBe('Adopted');
    expect(statusOf('Ord 9')).toBe('Passed');
    expect(statusOf('Ord 2')).toBe('Failed');
    expect(statusOf('Ord 3')).toBe('Withdrawn');
    expect(statusOf('Ord 4')).toBe('No recorded vote');
    expect(statusOf('Ord 5')).toBeUndefined();
    expect(screen.getAllByTestId('status')).toHaveLength(5);
  });

  it('quotes the sentence and links the city document', () => {
    const items = [item({
      amendment_label: 'Amendment 01',
      sentence: 'This amendment, sponsored by Councilmember B, does a thing.',
      document_url: 'https://x/doc',
    })];
    const { container } = render(<CouncilSponsorships items={items} />);
    const link = screen.getByRole('link', { name: 'City document for Ord 1 Amendment 01 (opens in a new tab)' });
    expect(link.textContent).toBe('');
    expect(link.getAttribute('href')).toBe('https://x/doc');
    expect(container.textContent).toContain('“This amendment, sponsored by Councilmember B, does a thing.”');
  });

  it('shows the empty copy with the member\'s name', () => {
    render(<CouncilSponsorships items={[]} memberName="Member A" />);
    expect(screen.getByRole('heading', { name: 'Authored and co-sponsored' })).toBeTruthy();
    expect(screen.getByText("The city's records since December 2020 do not name Member A as a sponsor. Most items are brought by the mayor's office or city staff.")).toBeTruthy();
  });

  it('treats null items as empty', () => {
    render(<CouncilSponsorships items={null} memberName="Member A" />);
    expect(screen.getByText("The city's records since December 2020 do not name Member A as a sponsor. Most items are brought by the mayor's office or city staff.")).toBeTruthy();
  });

  it('says "this member" when the name is empty', () => {
    render(<CouncilSponsorships items={[]} />);
    expect(screen.getByText("The city's records since December 2020 do not name this member as a sponsor. Most items are brought by the mayor's office or city staff.")).toBeTruthy();
  });

  it('reads Sponsor for an unknown role', () => {
    const { container } = render(<CouncilSponsorships items={[item({ role: 'lead' })]} />);
    expect(container.textContent).toContain('Sponsor');
    expect(container.textContent).not.toContain('Co-sponsor');
  });

  it('shows the failure copy instead of the empty copy', () => {
    const { container } = render(<CouncilSponsorships items={[]} memberName="Member A" failed />);
    expect(screen.getByText('Sponsorships could not be loaded.')).toBeTruthy();
    expect(container.textContent).not.toContain('do not name');
  });

  it('wraps a long quote', () => {
    const items = [item({ sentence: 'x'.repeat(700) })];
    render(<CouncilSponsorships items={items} />);
    const quote = screen.getByText(/^“x+”/);
    expect(quote.style.overflowWrap).toBe('anywhere');
  });

  it('shows 25 items then the rest on request', () => {
    const items = Array.from({ length: 30 }, (_, i) => item({ bill_id: `b${i}`, number: `Ord ${i}` }));
    render(<CouncilSponsorships items={items} />);
    expect(screen.getAllByTestId('sponsorship')).toHaveLength(25);
    fireEvent.click(screen.getByRole('button', { name: 'Show all 30 items' }));
    expect(screen.getAllByTestId('sponsorship')).toHaveLength(30);
  });

  it('shows the loading state', () => {
    const { container } = render(<CouncilSponsorships items={[item()]} memberName="Member A" loading />);
    expect(screen.getByRole('heading', { name: 'Authored and co-sponsored' })).toBeTruthy();
    expect(container.textContent).not.toContain('Ord 1');
    expect(container.textContent).not.toContain('do not name');
    expect(container.textContent).not.toContain('could not be loaded');
  });

  it('never shows party text', () => {
    const items = [item({
      role: 'cosponsor',
      co_sponsors: [{ name: 'Member B', role: 'sponsor' }],
      sentence: 'A sentence.',
      document_url: 'https://x/doc',
    })];
    const { container } = render(<CouncilSponsorships items={items} />);
    expect(container.textContent).not.toMatch(/democrat|republican|\bparty\b|\(D\)|\(R\)/i);
  });
});

describe('sponsorNames', () => {
  it('joins names in plain English', () => {
    expect(sponsorNames([{ name: 'A' }])).toBe('A');
    expect(sponsorNames([{ name: 'A' }, { name: 'B' }])).toBe('A and B');
    expect(sponsorNames([{ name: 'A' }, { name: 'B' }, { name: 'C' }])).toBe('A, B and C');
    expect(sponsorNames([])).toBe('');
  });
});

describe('statusWord', () => {
  it('maps outcomes and passes other text through', () => {
    expect(statusWord('vetoed')).toBe('Vetoed');
    expect(statusWord('Pending')).toBe('Pending');
    expect(statusWord(null)).toBe('');
  });
});
