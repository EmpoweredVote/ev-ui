import React from 'react';
import { DocumentIcon } from './icons.jsx';
import { colors, fonts, fontSizes, spacing, borderRadius } from './tokens';

// Parts shared by the council sections (CouncilVoteRecord, CouncilSponsorships).

export const OUTCOME_WORDS = { passed: 'Passed', failed: 'Failed', vetoed: 'Vetoed' };

// The API mixes lowercase outcomes with display text ("Pending", "Withdrawn"):
// map the outcomes, pass anything else through.
export function statusWord(status) {
  if (!status) return '';
  return OUTCOME_WORDS[status] || status;
}

// "A", "A and B", "A, B and C".
export function sponsorNames(list) {
  const names = (list || []).map((p) => p.name).filter(Boolean);
  if (names.length <= 1) return names.join('');
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

// Role rule: 'cosponsor' is a co-sponsor; any other value (or none) is a sponsor.
// "Sponsored by A, co-sponsored by B and C"; "Co-sponsored by B" when no sponsor; '' when none.
export function sponsorLine(list) {
  const l = list || [];
  const sponsors = sponsorNames(l.filter((p) => p.role !== 'cosponsor'));
  const cosponsors = sponsorNames(l.filter((p) => p.role === 'cosponsor'));
  if (sponsors && cosponsors) return `Sponsored by ${sponsors}, co-sponsored by ${cosponsors}`;
  if (sponsors) return `Sponsored by ${sponsors}`;
  if (cosponsors) return `Co-sponsored by ${cosponsors}`;
  return '';
}

export const linkStyle = {
  fontFamily: fonts.primary,
  fontSize: fontSizes.xs,
  color: colors.evTeal,
  textDecoration: 'none',
};
const hoverOn = (e) => { e.currentTarget.style.textDecoration = 'underline'; };
const hoverOff = (e) => { e.currentTarget.style.textDecoration = 'none'; };

const dimOn = (e) => { e.currentTarget.style.opacity = '0.7'; };
const dimOff = (e) => { e.currentTarget.style.opacity = '1'; };

export function ExtLink({ href, label, children }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" aria-label={`${label} (opens in a new tab)`} style={linkStyle} onMouseEnter={hoverOn} onMouseLeave={hoverOff}>
      {children}
    </a>
  );
}

// A source-document link shown as an icon; the accessible name stays the full label.
export function DocLink({ href, label, kind }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`${label} (opens in a new tab)`}
      title={kind}
      style={{ ...linkStyle, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', minWidth: '24px', minHeight: '24px' }}
      onMouseEnter={dimOn}
      onMouseLeave={dimOff}
    >
      <DocumentIcon size={16} />
    </a>
  );
}

export function Spinner() {
  return (
    <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', padding: spacing[10] }}>
      <div style={{
        width: '40px',
        height: '40px',
        borderRadius: borderRadius.full,
        border: `3px solid ${colors.borderLight}`,
        borderTopColor: colors.evTeal,
        animation: 'ev-spin 0.8s linear infinite',
      }} />
      <style>{`@keyframes ev-spin { to { transform: rotate(360deg); } }`}</style>
    </div>
  );
}
