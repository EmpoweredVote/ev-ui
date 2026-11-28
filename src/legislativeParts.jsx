import React from 'react';
import { colors, fonts, fontWeights, fontSizes, spacing, borderRadius } from './tokens';

export const DEFAULT_LIMIT = 25;

/**
 * Normalize a position or role string: replace underscores with spaces, title-case each word.
 */
export function normalizeText(str) {
  if (!str) return '';
  return str
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

// ─── Role badge config ────────────────────────────────────────────────────────

export const ROLE_BADGE_CONFIG = {
  chair: { label: 'Chair', bg: colors.evCoral, text: colors.textWhite },
  vice_chair: { label: 'Vice Chair', bg: colors.evTealLight, text: colors.textWhite },
  ranking_member: { label: 'Ranking Member', bg: colors.evTeal, text: colors.textWhite },
  ex_officio: { label: 'Ex Officio', bg: colors.textMuted, text: colors.textWhite },
  member: { label: 'Member', bg: colors.borderMedium, text: colors.textSecondary },
};

export function getRoleBadge(role) {
  const key = (role || 'member').toLowerCase().replace(/\s+/g, '_');
  return ROLE_BADGE_CONFIG[key] || ROLE_BADGE_CONFIG.member;
}

export function Badge({ label, bg, text }) {
  return (
    <span style={{
      display: 'inline-block',
      background: bg,
      color: text,
      borderRadius: borderRadius.full,
      fontSize: fontSizes.xs,
      fontWeight: fontWeights.semibold,
      fontFamily: fonts.primary,
      padding: `${spacing[1]} ${spacing[3]}`,
      whiteSpace: 'nowrap',
    }}>
      {label}
    </span>
  );
}

export function SectionHeader({ title, yearFilter, years, onYearChange }) {
  return (
    <div style={{
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: spacing[4],
    }}>
      <h2 style={{
        fontFamily: fonts.primary,
        fontSize: fontSizes.xl,
        fontWeight: fontWeights.bold,
        color: colors.evTeal,
        margin: 0,
      }}>
        {title}
      </h2>
      {years && years.length > 0 && (
        <select
          value={yearFilter}
          onChange={(e) => onYearChange(e.target.value)}
          style={{
            fontFamily: fonts.primary,
            fontSize: fontSizes.sm,
            color: colors.textSecondary,
            border: `1px solid ${colors.borderLight}`,
            borderRadius: borderRadius.md,
            padding: `${spacing[1]} ${spacing[2]}`,
            background: colors.bgWhite,
            cursor: 'pointer',
          }}
        >
          <option value="All">All years</option>
          {years.map((y) => (
            <option key={y} value={y}>{y}</option>
          ))}
        </select>
      )}
    </div>
  );
}

export function ShowAllLink({ totalCount, visibleCount, onClick }) {
  if (totalCount <= visibleCount) return null;
  return (
    <div style={{ textAlign: 'center', marginTop: spacing[3] }}>
      <button
        type="button"
        onClick={onClick}
        style={{
          background: 'none',
          border: 'none',
          color: colors.evTeal,
          fontSize: fontSizes.sm,
          fontFamily: fonts.primary,
          fontWeight: fontWeights.medium,
          cursor: 'pointer',
          padding: `${spacing[1]} ${spacing[2]}`,
        }}
        onMouseEnter={(e) => { e.currentTarget.style.textDecoration = 'underline'; }}
        onMouseLeave={(e) => { e.currentTarget.style.textDecoration = 'none'; }}
      >
        Show all {totalCount} items
      </button>
    </div>
  );
}

export function EmptyState({ message }) {
  return (
    <p style={{
      fontFamily: fonts.primary,
      fontSize: fontSizes.sm,
      color: colors.textMuted,
      fontStyle: 'italic',
      margin: 0,
      padding: `${spacing[3]} 0`,
    }}>
      {message}
    </p>
  );
}
