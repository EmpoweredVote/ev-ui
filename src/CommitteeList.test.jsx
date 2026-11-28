import { describe, it, expect, afterEach, beforeEach } from 'vitest';
import { render, cleanup, screen } from '@testing-library/react';
import React from 'react';
import CommitteeList from './CommitteeList.jsx';
import LegislativeRecord from './LegislativeRecord.jsx';

afterEach(cleanup);

beforeEach(() => {
  window.matchMedia = (query) => ({
    matches: false,
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  });
});

const EMPTY = 'Committee information is not available for this office.';

describe('CommitteeList', () => {
  it('renders the title as an h2 and one row per committee with its role badge', () => {
    const { container } = render(
      <CommitteeList
        title="Committees"
        committees={[
          { committee_name: 'Committee A', role: 'chair' },
          { committee_name: 'Committee B', role: 'member' },
        ]}
      />
    );
    expect(screen.getByRole('heading', { level: 2, name: 'Committees' })).toBeTruthy();
    const text = container.textContent;
    expect(text).toContain('Committee A');
    expect(text).toContain('Chair');
    expect(text).toContain('Committee B');
    expect(text).toContain('Member');
  });

  it('renders nothing for null committees, leadership and emptyMessage', () => {
    const { container } = render(<CommitteeList committees={null} leadership={null} emptyMessage={null} />);
    expect(container.firstChild).toBeNull();
  });

  it('renders nothing when empty and emptyMessage is null', () => {
    const { container } = render(<CommitteeList emptyMessage={null} />);
    expect(container.innerHTML).toBe('');
  });

  it('shows the empty message by default', () => {
    render(<CommitteeList />);
    expect(screen.getByText(EMPTY)).toBeTruthy();
  });
});

describe('LegislativeRecord committees', () => {
  it('still shows Committees & Leadership and its empty message', () => {
    render(<LegislativeRecord loading={false} />);
    expect(screen.getByRole('heading', { level: 2, name: 'Committees & Leadership' })).toBeTruthy();
    expect(screen.getByText(EMPTY)).toBeTruthy();
  });
});
