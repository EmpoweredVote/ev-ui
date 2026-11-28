import React, { useState } from 'react';
import { colors, fonts, fontWeights, fontSizes, spacing } from './tokens';
import { ExtLink, DocLink, Spinner, statusWord, sponsorNames } from './councilParts.jsx';

const DEFAULT_LIMIT = 25;

const noteStyle = {
  fontFamily: fonts.primary,
  fontSize: fontSizes.sm,
  color: colors.textMuted,
  fontStyle: 'italic',
  margin: 0,
  padding: `${spacing[3]} 0`,
};

function roleText(item) {
  const base = item.role === 'cosponsor' ? 'Co-sponsor' : 'Sponsor';
  const others = sponsorNames(item.co_sponsors || []);
  return others ? `${base}, with ${others}` : base;
}

// The city says an ordinance or resolution is "Adopted"; its amendments are "Passed".
function itemStatus(item) {
  if (!item.amendment_label && item.status === 'passed') return 'Adopted';
  return statusWord(item.status);
}

function SponsorshipBlock({ item }) {
  const status = itemStatus(item);
  const docLabel = `${item.number}${item.amendment_label ? ` ${item.amendment_label}` : ''}`;
  const hasLinks = item.document_url || item.url;
  return (
    <div data-testid="sponsorship" style={{ padding: `${spacing[3]} 0`, borderBottom: `1px solid ${colors.borderLight}` }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', gap: spacing[2], marginBottom: spacing[1] }}>
        <span style={{ fontFamily: fonts.primary, fontSize: fontSizes.xs, fontWeight: fontWeights.bold, color: colors.textSecondary }}>
          {item.number}
        </span>
        {item.amendment_label && (
          <span style={{ fontFamily: fonts.primary, fontSize: fontSizes.xs, color: colors.textSecondary }}>{item.amendment_label}</span>
        )}
        <span style={{ flex: 1, minWidth: 0, fontFamily: fonts.primary, fontSize: fontSizes.xs, color: colors.textMuted }}>
          {roleText(item)}
        </span>
        {status && (
          <span data-testid="status" style={{ fontFamily: fonts.primary, fontSize: fontSizes.xs, color: colors.textMuted }}>{status}</span>
        )}
      </div>
      <div style={{ fontFamily: fonts.primary, fontSize: fontSizes.sm, color: colors.textSecondary }}>{item.title}</div>
      {(item.sentence || hasLinks) && (
        <div style={{ marginTop: spacing[1] }}>
          {item.sentence && (
            <span style={{ fontFamily: fonts.primary, fontSize: fontSizes.sm, color: colors.textMuted, fontStyle: 'italic', overflowWrap: 'anywhere' }}>
              {`“${item.sentence}”`}
            </span>
          )}
          {item.document_url && (
            <span style={{ marginLeft: spacing[2] }}>
              <DocLink href={item.document_url} label={`City document for ${docLabel}`} kind="City document" />
            </span>
          )}
          {item.url && (
            <span style={{ marginLeft: spacing[2] }}>
              <ExtLink href={item.url} label={`Legislation page for ${item.number}`}>Legislation page</ExtLink>
            </span>
          )}
        </div>
      )}
    </div>
  );
}

/**
 * CouncilSponsorships - what a city council member authored or co-sponsored.
 * Headless: no data fetching. `items` is the API response's items array.
 */
export default function CouncilSponsorships({ items: itemsProp = [], loading = false, memberName = '', failed = false }) {
  const items = itemsProp || [];
  const [showAll, setShowAll] = useState(false);
  const visible = showAll ? items : items.slice(0, DEFAULT_LIMIT);

  let body;
  if (loading) {
    body = <Spinner />;
  } else if (failed) {
    body = <p style={noteStyle}>Sponsorships could not be loaded.</p>;
  } else if (items.length === 0) {
    body = (
      <p style={noteStyle}>
        {`The city's records since December 2020 do not name ${memberName || 'this member'} as a sponsor. Most items are brought by the mayor's office or city staff.`}
      </p>
    );
  } else {
    body = (
      <>
        {visible.map((item) => (
          <SponsorshipBlock key={`${item.bill_id}|${item.amendment_label ?? ''}`} item={item} />
        ))}
        {!showAll && items.length > DEFAULT_LIMIT && (
          <div style={{ textAlign: 'center', marginTop: spacing[3] }}>
            <button
              type="button"
              onClick={() => setShowAll(true)}
              style={{ background: 'none', border: 'none', color: colors.evTeal, fontSize: fontSizes.sm, fontFamily: fonts.primary, fontWeight: fontWeights.medium, cursor: 'pointer', padding: `${spacing[1]} ${spacing[2]}` }}
            >
              Show all {items.length} items
            </button>
          </div>
        )}
      </>
    );
  }

  return (
    <div style={{ fontFamily: fonts.primary, marginBottom: spacing[8] }}>
      <h2 style={{ fontFamily: fonts.primary, fontSize: fontSizes.xl, fontWeight: fontWeights.bold, color: colors.evTeal, margin: `0 0 ${spacing[4]}` }}>
        Authored and co-sponsored
      </h2>
      {body}
    </div>
  );
}
