import React, { useState } from 'react';
import { colors, fonts, fontWeights, fontSizes, spacing, borderRadius } from './tokens';
import {
  DEFAULT_LIMIT,
  Badge,
  SectionHeader,
  ShowAllLink,
  EmptyState,
  getRoleBadge,
} from './legislativeParts.jsx';

export default function CommitteeList({
  committees: committeesProp = [],
  leadership: leadershipProp = [],
  title = 'Committees & Leadership',
  emptyMessage = 'Committee information is not available for this office.',
}) {
  const [showAll, setShowAll] = useState(false);
  const committees = committeesProp || [];
  const leadership = leadershipProp || [];

  if (committees.length === 0 && leadership.length === 0 && emptyMessage === null) {
    return null;
  }

  const visible = showAll ? committees : committees.slice(0, DEFAULT_LIMIT);

  return (
    <div style={{ marginBottom: spacing[8] }}>
      <SectionHeader title={title} />

      {/* Leadership badges */}
      {leadership && leadership.length > 0 && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: spacing[2], marginBottom: spacing[4] }}>
          {leadership.map((role, i) => (
            <div key={i} style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: spacing[1],
              background: colors.evCoral,
              color: colors.textWhite,
              borderRadius: borderRadius.md,
              padding: `${spacing[1]} ${spacing[3]}`,
              fontFamily: fonts.primary,
              fontSize: fontSizes.sm,
              fontWeight: fontWeights.semibold,
            }}>
              {role.title}
              {role.chamber && (
                <span style={{ fontWeight: fontWeights.regular, opacity: 0.85 }}>
                  ({role.chamber})
                </span>
              )}
            </div>
          ))}
        </div>
      )}

      {committees.length === 0 ? (
        emptyMessage !== null && <EmptyState message={emptyMessage} />
      ) : (
        <>
          <div>
            {visible.map((c, i) => {
              const badge = getRoleBadge(c.role);
              return (
                <div key={i} style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: `${spacing[3]} 0`,
                  borderBottom: `1px solid ${colors.borderLight}`,
                  gap: spacing[3],
                }}>
                  <span style={{
                    fontFamily: fonts.primary,
                    fontSize: fontSizes.sm,
                    color: colors.textSecondary,
                    flex: 1,
                    minWidth: 0,
                  }}>
                    {c.committee_name}
                    {c.parent_name && (
                      <span style={{ color: colors.textMuted, marginLeft: spacing[1] }}>
                        ({c.parent_name})
                      </span>
                    )}
                  </span>
                  <Badge label={badge.label} bg={badge.bg} text={badge.text} />
                </div>
              );
            })}
          </div>
          {!showAll && (
            <ShowAllLink
              totalCount={committees.length}
              visibleCount={DEFAULT_LIMIT}
              onClick={() => setShowAll(true)}
            />
          )}
        </>
      )}
    </div>
  );
}
