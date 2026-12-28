import React, { useState, useEffect } from 'react';
import { colors, colorScales, fonts, fontWeights, fontSizes, spacing, borderRadius, shadows } from './tokens';
import useMediaQuery from './useMediaQuery';
import SocialLinks from './SocialLinks.jsx';
import RestrictedPortraitFigure from './RestrictedPortraitFigure.jsx';
import CommitteeTable from './CommitteeTable.jsx';
import LegislativeInlineSummary from './LegislativeInlineSummary.jsx';
import JudicialScorecard from './JudicialScorecard.jsx';

// ── Helpers ──────────────────────────────────────────────────────────

function formatTermDate(dateStr, precision) {
  if (!dateStr) return null;
  if (precision === 'year') {
    const year = parseInt(dateStr, 10);
    if (!isNaN(year) && year > 1900 && year < 2100) return String(year);
  }
  // Take year and month from the string itself. `new Date('2026-12-01')` is UTC midnight, which is
  // still November 30 in US time zones, so first-of-the-month dates printed the month before.
  const iso = /^(\d{4})-(\d{2})/.exec(dateStr);
  const d = iso ? new Date(Number(iso[1]), Number(iso[2]) - 1, 1) : new Date(dateStr);
  if (isNaN(d.getTime()) || (iso && d.getMonth() !== Number(iso[2]) - 1)) return null;
  return d.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
}

function getTermLine(pol) {
  // `office_since` is when they first took this office, across re-elections; '' means not known.
  // When the API sends it, never fall back to term_start: that is only the newest term's start.
  if (typeof pol.office_since === 'string') {
    const since = formatTermDate(pol.office_since, pol.office_since_precision);
    return since ? `Since ${since}` : null;
  }
  const precision = pol.term_date_precision;
  const start = formatTermDate(pol.term_start, precision);
  if (!start) return null;
  const end = formatTermDate(pol.term_end, precision);
  if (!end) return `Since ${start}`;
  return `${start} \u2013 ${end}`;
}

function stripRetain(s) {
  return (s || '').replace(/\s*\(Retain\s+.+?\?\)/, '');
}

function qualifyLocalTitle(baseTitle, pol) {
  if (!baseTitle) return baseTitle;
  const dt = pol.district_type || '';
  if (!dt.startsWith('LOCAL') && dt !== 'COUNTY') return baseTitle;
  // Use government_name if set; fall back to representing_city for loaders that
  // don't create a chamber→government record (e.g. Utah at-large city councils).
  const govRaw = pol.government_name || pol.representing_city || '';
  if (!govRaw) return baseTitle;
  const gov = govRaw.split(',')[0].trim();
  const govCore = gov.replace(/^City of\s+/i, '').replace(/\s+County$/i, '').trim();
  if (govCore && baseTitle.toLowerCase().includes(govCore.toLowerCase())) return baseTitle;
  let prefix = dt === 'COUNTY' ? gov : gov.replace(/^City of\s+/i, '');
  if (prefix.endsWith('County') && baseTitle.startsWith('County'))
    prefix = prefix.replace(/\s+County$/, '');
  return `${prefix} ${baseTitle}`;
}

/**
 * Derive a card subtitle from the seat designation embedded in the office title,
 * scoped to local offices. Returns "Ward N" | "District N" | "At-Large" | null.
 * Keeps each jurisdiction's own term (e.g. SLC councils say "Ward", Ogden says
 * "District") rather than normalizing, and surfaces at-large seats that carry the
 * marker in their title (e.g. "Council At-Large Seat A") regardless of district_id.
 */
function deriveSeatSubtitle(pol, cleanTitle) {
  const dt = pol.district_type || '';
  if (!dt.startsWith('LOCAL') && dt !== 'COUNTY') return null;
  const t = cleanTitle || '';
  if (/\bat[- ]large\b/i.test(t)) return 'At-Large';
  let m = t.match(/\bward\s+(\d+)/i);
  if (m) return `Ward ${m[1]}`;
  m = t.match(/\bdistrict\s+(\d+)/i);
  if (m) return `District ${m[1]}`;
  return null;
}

function buildTitleAndSubtitle(pol) {
  const cleanTitle = stripRetain(pol.office_title);
  const cleanChamber = stripRetain(pol.chamber_name);
  const dashIdx = cleanTitle.lastIndexOf(' - ');

  const title = (() => {
    if (dashIdx > 0) return qualifyLocalTitle(cleanTitle.slice(0, dashIdx), pol);
    // NATIONAL_JUDICIAL: show role as title (e.g. "Chief Justice"), chamber as subtitle
    if (pol.district_type === 'NATIONAL_JUDICIAL')
      return cleanTitle || cleanChamber;
    if (pol.district_type === 'SCHOOL' && pol.government_name) {
      const schoolName = pol.government_name.split(',')[0];
      return cleanChamber ? `${schoolName} ${cleanChamber}` : schoolName;
    }
    if (/(_EXEC)$/.test(pol.district_type) || pol.district_type === 'COUNTY')
      return qualifyLocalTitle(cleanTitle || cleanChamber, pol);
    return qualifyLocalTitle(cleanChamber || cleanTitle, pol);
  })();

  const subtitle = (() => {
    if (dashIdx > 0) return normalizeDistrictSubtitle(cleanTitle.slice(dashIdx + 3));
    // NATIONAL_JUDICIAL: show court name as subtitle (e.g. "Supreme Court of the United States")
    if (pol.district_type === 'NATIONAL_JUDICIAL')
      return cleanChamber || null;
    // Seat designation embedded in the office title takes priority for local offices,
    // so each jurisdiction's own term wins (SLC "Ward 3", Ogden "District 2", at-large
    // seats "At-Large") even when district_id is null or shared across seats.
    const seatFromTitle = deriveSeatSubtitle(pol, cleanTitle);
    if (seatFromTitle) return seatFromTitle;
    if (pol.district_id && /^[1-9]\d*$/.test(pol.district_id))
      return `District ${pol.district_id}`;
    if (pol.district_id === '0' && !/(_EXEC)$/.test(pol.district_type))
      return 'At-Large';
    return null;
  })();

  return { title, subtitle };
}

/** Map district_type prefix to tier label */
function getTierLabel(districtType, officeTitle) {
  if (!districtType) return null;
  if (districtType.startsWith('NATIONAL')) return 'FEDERAL';
  if (districtType.startsWith('STATE')) return 'STATE';
  // Judicial districts: classify by court level
  if (districtType === 'JUDICIAL' && officeTitle) {
    const t = officeTitle.toLowerCase();
    if (t.includes('supreme court') || t.includes('appeals') || t.includes('tax court')) return 'STATE';
  }
  return 'LOCAL';
}

/** Tier badge colors */
function getTierColors(tier, darkMode) {
  if (darkMode) {
    switch (tier) {
      case 'FEDERAL': return { bg: 'rgba(30,64,175,0.25)', text: '#93c5fd' };
      case 'STATE':   return { bg: 'rgba(22,101,52,0.25)', text: '#86efac' };
      default:        return { bg: 'rgba(126,34,206,0.25)', text: '#d8b4fe' };
    }
  }
  switch (tier) {
    case 'FEDERAL': return { bg: '#EFF6FF', text: '#1E40AF' };
    case 'STATE':   return { bg: '#F0FDF4', text: '#166534' };
    default:        return { bg: '#FDF4FF', text: '#7E22CE' };
  }
}

/** Check if a URL is LinkedIn */
function isLinkedInUrl(url) {
  if (!url) return false;
  try {
    const hostname = new URL(url).hostname.toLowerCase();
    return hostname.includes('linkedin.com');
  } catch {
    return url.toLowerCase().includes('linkedin.com');
  }
}

/** Social platform detection */
const SOCIAL_PLATFORMS = [
  { test: /facebook\.com/i,  platform: 'facebook' },
  { test: /twitter\.com|x\.com/i, platform: 'twitter' },
  { test: /instagram\.com/i, platform: 'instagram' },
  { test: /linkedin\.com/i,  platform: 'linkedin' },
  { test: /youtube\.com|youtu\.be/i, platform: 'youtube' },
];

function detectSocialPlatform(url) {
  if (!url) return null;
  for (const { test, platform } of SOCIAL_PLATFORMS) {
    if (test.test(url)) return platform;
  }
  return null;
}

/** Extract just the domain from a URL for display */
function extractDomain(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url.replace(/^https?:\/\/(www\.)?/, '').split('/')[0];
  }
}

/** Extract LinkedIn URL from politician data, and return non-LinkedIn websites */
function extractLinkedIn(pol) {
  let linkedinUrl = null;
  const websites = [];

  // Check urls[] (person-level from BallotReady)
  (pol.urls || []).forEach(url => {
    if (isLinkedInUrl(url)) {
      if (!linkedinUrl) linkedinUrl = url;
    } else {
      websites.push(url);
    }
  });

  // Check contacts[].website_url
  (pol.contacts || []).forEach(c => {
    if (c.website_url && c.website_url.trim()) {
      if (isLinkedInUrl(c.website_url)) {
        if (!linkedinUrl) linkedinUrl = c.website_url;
      }
      // websites from contacts are handled separately in contact section
    }
  });

  return { linkedinUrl, personWebsites: websites };
}

/** Format an address object for display */
/** Capitalize first letter of each word (for contact_type display) */
function capitalize(str) {
  if (!str) return str;
  return str.replace(/\b\w/g, c => c.toUpperCase());
}

/** Normalize district subtitle for consistent display
 *  e.g. "Indiana 9th Congressional District" → "District 9" */
function normalizeDistrictSubtitle(raw) {
  if (!raw) return raw;
  // Match patterns like "Indiana 9th Congressional District" or "California 33rd Congressional District"
  const match = raw.match(/(\d+)(?:st|nd|rd|th)\s+Congressional\s+District/i);
  if (match) return `District ${match[1]}`;
  return raw;
}

function formatAddress(addr) {
  const lines = [addr.address_1, addr.address_2, addr.address_3].filter(Boolean);
  const cityState = [addr.city, addr.state].filter(Boolean).join(', ');
  const cityStateZip = [cityState, addr.postal_code].filter(Boolean).join(' ');
  if (cityStateZip) lines.push(cityStateZip);
  return lines;
}

// ── SVG Icons ────────────────────────────────────────────────────────

const CalendarIcon = ({ size = 16 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
    <line x1="16" y1="2" x2="16" y2="6" />
    <line x1="8" y1="2" x2="8" y2="6" />
    <line x1="3" y1="10" x2="21" y2="10" />
  </svg>
);

const ClockIcon = ({ size = 16 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="12" cy="12" r="10" />
    <polyline points="12 6 12 12 16 14" />
  </svg>
);

const MapPinIcon = ({ size = 16 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0118 0z" />
    <circle cx="12" cy="10" r="3" />
  </svg>
);

const PhoneIcon = ({ size = 16 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M22 16.92v3a2 2 0 01-2.18 2 19.79 19.79 0 01-8.63-3.07A19.5 19.5 0 013.07 10.8 19.79 19.79 0 01.07 2.18 2 2 0 012.02 0h3a2 2 0 012 1.72c.127.96.361 1.903.7 2.81a2 2 0 01-.45 2.11L6.09 7.91a16 16 0 006 6l1.27-1.27a2 2 0 012.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0122 16.92z" />
  </svg>
);

const MailIcon = ({ size = 16 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M4 4H20C21.1 4 22 4.9 22 6V18C22 19.1 21.1 20 20 20H4C2.9 20 2 19.1 2 18V6C2 4.9 2.9 4 4 4Z" />
    <path d="M22 6L12 13L2 6" />
  </svg>
);

const GlobeIcon = ({ size = 16 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="12" cy="12" r="10" />
    <path d="M2 12H22M12 2C14.5 4.5 16 8 16 12C16 16 14.5 19.5 12 22C9.5 19.5 8 16 8 12C8 8 9.5 4.5 12 2Z" />
  </svg>
);

const DollarIcon = ({ size = 20 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <line x1="12" y1="1" x2="12" y2="23" />
    <path d="M17 5H9.5a3.5 3.5 0 000 7h5a3.5 3.5 0 010 7H6" />
  </svg>
);

const ExternalLinkIcon = ({ size = 16 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M18 13v6a2 2 0 01-2 2H5a2 2 0 01-2-2V8a2 2 0 012-2h6" />
    <polyline points="15 3 21 3 21 9" />
    <line x1="10" y1="14" x2="21" y2="3" />
  </svg>
);

/**
 * A tinted circular chip behind a contact icon. Rendered only under the
 * `contactBadges` opt-in.
 *
 * The background is the icon colour at a low alpha, appended as a hex pair, so
 * the chip tracks whatever colour the icon uses without a second token. Dark
 * mode gets `2e` rather than `1f` because the same alpha over a dark surface
 * reads as roughly half the contrast it does over a light one.
 *
 * `kind` is emitted as a modifier class (`ev-contact-badge--phone`) so a
 * consumer can restyle one badge without reaching for :nth-child.
 */
const ContactIconBadge = ({ kind, light, dark, darkMode, size = 26, children }) => {
  const color = darkMode ? dark : light;
  return (
    <span
      className={`ev-contact-badge ev-contact-badge--${kind}`}
      style={{
        flexShrink: 0,
        width: size,
        height: size,
        borderRadius: '50%',
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        color,
        backgroundColor: `${color}${darkMode ? '2e' : '1f'}`,
      }}
    >
      {children}
    </span>
  );
};

// The contact badge palette. Muted Blue on light, Light Blue on dark — both
// already in the scale, rather than re-stating the hexes here.
const BADGE_LIGHT = colorScales.teal['500'];     // #00657C — 6.66:1 on white
const BADGE_DARK = colorScales.skyblue['500'];   // #59B0C4

// ── Component ────────────────────────────────────────────────────────

/**
 * PoliticianProfile - Reusable politician profile layout component.
 *
 * Two opt-in presentation flags, both default false so existing consumers render
 * exactly as before:
 *   contactBadges — draw each contact icon in a tinted circular chip, and add a
 *                   badged "Contact Information" heading.
 *   brandMarks    — forwarded to SocialLinks; official brand marks in place of
 *                   stroked glyphs.
 *
 * Independent of either flag, the markup carries stable hooks for consumers that
 * need to restyle it: `ev-role-line`, `ev-contact-label`, `ev-contact-divider`,
 * and `ev-contact-badge` / `ev-contact-badge--<kind>` on the chips. The tier badge
 * above the name carries `ev-tier-badge` plus `data-tier="local|state|federal"`, and
 * the term / years-in-office row carries `ev-term-row`, with
 * `ev-term-row__item--term` and `ev-term-row__item--years` on its two items.
 */
export default function PoliticianProfile({
  politician = {},
  onBack,
  backLabel,
  children,
  banner,        // slot for injecting content inside the card after heroRow
  style = {},
  legislativeSummary,
  judicialRecord,
  politicianId,
  onNavigateToRecord,
  imageFocalPoint,
  darkMode = false,
  contactBadges = false,
  brandMarks = false,
}) {
  const isMobile = useMediaQuery('(max-width: 768px)');
  const pol = politician;

  // ── Derived data ───────────────────────────────────────────────────

  const displayName = pol.full_name ||
    [pol.first_name, pol.last_name].filter(Boolean).join(' ') ||
    'Unknown';

  const label = backLabel || displayName;

  const profileImageUrl = (() => {
    if (pol.images && pol.images.length > 0) {
      const defaultImg = pol.images.find(img => img.type === 'default');
      return defaultImg ? defaultImg.url : pol.images[0].url;
    }
    return pol.photo_origin_url;
  })();

  const initials = [pol.first_name, pol.last_name]
    .filter(Boolean)
    .map((n) => n[0])
    .join('');

  // Non-null when a portrait of this person EXISTS and its publisher has reserved its use.
  // Served by the API out of essentials.photo_restrictions — see backend/src/lib/photoRestriction.ts.
  // Only consulted when there is no image to show, so a member who later grants permission
  // simply gets their photograph and this disappears with no other change.
  const photoRestriction = pol.photo_restriction || null;

  // The credit this portrait owes. Served by the API out of the stored licence and origin — see
  // backend/src/lib/photoCredit.ts. 🔴 NOT `photo_origin_url`, which despite its name is the
  // image to display (a COALESCE over photo_custom_url) and is already the <img src> below.
  //
  // Shown only when a portrait is actually on screen: a credit under a placeholder would be
  // crediting a photograph nobody can see. The source is a link when we hold one; when the
  // licence requires attribution and we hold none, the licence is still named, because saying
  // less would hide the gap rather than close it.
  const photoCredit = (() => {
    const c = pol.photo_credit;
    if (!c) return null;
    const label = c.label || '';
    const source = c.source_url || '';
    if (!label && !source) return null;
    return { label, source, required: !!c.attribution_required };
  })();

  const [imgError, setImgError] = useState(false);
  useEffect(() => { setImgError(false); }, [profileImageUrl]);

  // Social handles
  const getSocialHandle = (type) => {
    const identifier = pol.identifiers?.find(
      (i) => i.identifier_type?.toUpperCase() === type.toUpperCase()
    );
    return identifier?.identifier_value;
  };

  const twitter = getSocialHandle('TWITTER');
  const facebook = getSocialHandle('FACEBOOK');
  const instagram = getSocialHandle('INSTAGRAM');

  // LinkedIn detection
  const { linkedinUrl, personWebsites } = extractLinkedIn(pol);

  // Tier badge
  const tier = getTierLabel(pol.district_type, pol.office_title);
  const tierColors = tier ? getTierColors(tier, darkMode) : null;

  // Title & subtitle (no party)
  const { title: roleTitle, subtitle: roleSubtitle } = buildTitleAndSubtitle(pol);
  const roleLine = [roleTitle, roleSubtitle].filter(Boolean).join(' \u2013 ');

  // Term
  const termLine = getTermLine(pol);

  // Committees
  const committees = (pol.committees || []).map((c) => ({
    name: c.name,
    position: c.position,
    url: c.urls?.[0],
  }));

  // ── Contact data (grouped by type) ────────────────────────────────

  // Group addresses
  const addresses = (pol.addresses || []).map(addr => ({
    type: capitalize(addr.contact_type || addr.type || 'office'),
    lines: formatAddress(addr),
  })).filter(a => a.lines.length > 0);

  // Group phones, emails, websites by contact_type
  const phonesByType = {};
  const emailsByType = {};
  const allWebsites = [];        // non-social websites only
  const socialWebsiteUrls = [];  // social platform URLs detected from websites list

  (pol.contacts || []).forEach(c => {
    const cType = capitalize(c.contact_type || 'office');
    if (c.phone && c.phone.trim()) {
      if (!phonesByType[cType]) phonesByType[cType] = [];
      phonesByType[cType].push(c.phone.trim());
    }
    if (c.email && c.email.trim()) {
      if (!emailsByType[cType]) emailsByType[cType] = [];
      emailsByType[cType].push(c.email.trim());
    }
    if (c.website_url && c.website_url.trim() && !isLinkedInUrl(c.website_url)) {
      const url = c.website_url.trim();
      if (detectSocialPlatform(url)) {
        if (!socialWebsiteUrls.includes(url)) socialWebsiteUrls.push(url);
      } else {
        allWebsites.push(url);
      }
    }
  });

  // Add BallotReady person-level emails
  (pol.email_addresses || []).forEach(email => {
    if (email && email.trim()) {
      if (!emailsByType['General']) emailsByType['General'] = [];
      if (!Object.values(emailsByType).flat().includes(email.trim())) {
        emailsByType['General'].push(email.trim());
      }
    }
  });

  // Add person-level websites (non-LinkedIn), deduplicated, splitting social vs plain
  personWebsites.forEach(url => {
    if (detectSocialPlatform(url)) {
      if (!socialWebsiteUrls.includes(url)) socialWebsiteUrls.push(url);
    } else {
      if (!allWebsites.includes(url)) allWebsites.push(url);
    }
  });

  const hasAddresses = addresses.length > 0;
  const hasPhones = Object.keys(phonesByType).length > 0;
  const hasEmails = Object.values(emailsByType).some(emails => emails.some(e => e && e.trim()));
  const hasWebsites = allWebsites.length > 0;
  const hasWebsitesCol = hasWebsites || twitter || facebook || instagram || linkedinUrl || socialWebsiteUrls.length > 0;
  const hasContactInfo = hasAddresses || hasPhones || hasEmails || hasWebsitesCol;
  const hasSocial = twitter || facebook || instagram || linkedinUrl;

  // ── Styles ─────────────────────────────────────────────────────────

  const divider = {
    borderTop: `1px solid ${darkMode ? '#374151' : '#E5E7EB'}`,
    margin: `${spacing[6]} 0`,
  };

  const sectionHeading = {
    display: 'flex',
    alignItems: 'center',
    gap: spacing[2],
    fontFamily: fonts.primary,
    fontWeight: fontWeights.semibold,
    fontSize: '18px',
    color: darkMode ? '#f3f4f6' : '#101828',
    margin: 0,
    marginBottom: spacing[4],
  };

  // Renders a contact icon either bare (the default) or inside a tinted chip
  // (`contactBadges`). The badged icon is drawn a little larger than the bare
  // one because the chip's padding eats into its apparent size.
  const contactIcon = (kind, Icon, { badgeSize = 26, iconSize = 14, bareSize = 12 } = {}) =>
    contactBadges ? (
      <ContactIconBadge kind={kind} light={BADGE_LIGHT} dark={BADGE_DARK} darkMode={darkMode} size={badgeSize}>
        <Icon size={iconSize} />
      </ContactIconBadge>
    ) : (
      <Icon size={bareSize} />
    );

  const styles = {
    container: {
      fontFamily: fonts.primary,
      ...style,
    },
    backLink: {
      display: 'inline-flex',
      alignItems: 'center',
      gap: spacing[2],
      color: colors.evTeal,
      fontFamily: fonts.primary,
      fontWeight: fontWeights.medium,
      fontSize: fontSizes.base,
      textDecoration: 'none',
      cursor: 'pointer',
      marginBottom: spacing[6],
      background: 'none',
      border: 'none',
      padding: 0,
    },
    card: {
      background: darkMode ? '#1a2235' : colors.bgWhite,
      borderRadius: borderRadius.lg,
      boxShadow: shadows.lg,
      padding: isMobile ? spacing[4] : spacing[8],
      marginBottom: spacing[8],
    },

    // Hero row
    heroRow: {
      display: 'flex',
      flexDirection: isMobile ? 'column' : 'row',
      gap: isMobile ? spacing[4] : spacing[8],
      alignItems: isMobile ? 'center' : 'flex-start',
    },
    photoWrap: {
      width: isMobile ? '150px' : '192px',
      flexShrink: 0,
    },
    photoBox: {
      width: '100%',
      height: isMobile ? '150px' : '240px',
    },
    // The credit sits under the portrait, not over it: a licence that obliges us to name a
    // source is not decoration on the image, and text on a face is unreadable at this size.
    photoCredit: {
      fontFamily: fonts.primary,
      fontSize: '10px',
      lineHeight: 1.35,
      marginTop: spacing[1],
      color: darkMode ? '#9ca3af' : '#6A7282',
      wordBreak: 'break-word',
    },
    photoCreditLink: {
      color: 'inherit',
      textDecoration: 'underline',
      textUnderlineOffset: '2px',
    },
    photo: {
      width: '100%',
      height: '100%',
      borderRadius: borderRadius.lg,
      objectFit: 'cover',
      objectPosition: imageFocalPoint ?? 'center 20%',
      background: colors.borderLight,
    },
    // The portrait-restriction notice. Deliberately NOT an error style: nothing has gone wrong,
    // and a red box would read as a fault on the page rather than a decision made elsewhere.
    restrictionNotice: {
      background: '#FFF8E6',
      border: '1px solid #F0DCA8',
      borderLeft: '4px solid #D0A301',
      borderRadius: borderRadius.md,
      padding: `${spacing[3]} ${spacing[4]}`,
      margin: `${spacing[3]} 0`,
      textAlign: 'left',
    },
    restrictionHeadline: {
      margin: `0 0 ${spacing[2]}`,
      fontFamily: fonts.primary,
      fontWeight: fontWeights.bold,
      fontSize: fontSizes.sm,
      color: '#7B640E',
    },
    restrictionPara: {
      margin: `0 0 ${spacing[2]}`,
      fontFamily: fonts.primary,
      fontSize: fontSizes.xs,
      lineHeight: 1.55,
      color: '#5B4B10',
    },
    placeholder: {
      width: '100%',
      height: '100%',
      borderRadius: borderRadius.lg,
      background: colors.evTeal,
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      color: '#ffffff',
      fontSize: isMobile ? fontSizes.xl : fontSizes['3xl'],
      fontWeight: fontWeights.bold,
    },
    infoCol: {
      flex: 1,
      minWidth: 0,
      textAlign: isMobile ? 'center' : 'left',
    },
    tierBadge: tierColors ? {
      display: 'inline-block',
      fontFamily: fonts.primary,
      fontWeight: fontWeights.semibold,
      fontSize: '11px',
      letterSpacing: '0.05em',
      color: tierColors.text,
      background: tierColors.bg,
      padding: '3px 10px',
      borderRadius: borderRadius.full,
      marginBottom: spacing[2],
    } : null,
    name: {
      fontFamily: fonts.primary,
      fontWeight: fontWeights.bold,
      fontSize: isMobile ? fontSizes['2xl'] : '30px',
      color: darkMode ? '#f3f4f6' : '#101828',
      margin: 0,
      marginBottom: spacing[1],
      lineHeight: 1.2,
    },
    roleLine: {
      fontFamily: fonts.primary,
      fontWeight: fontWeights.regular,
      fontSize: isMobile ? fontSizes.base : fontSizes.lg,
      color: darkMode ? '#d1d5db' : '#364153',
      margin: 0,
      marginBottom: spacing[1],
    },
    officeDesc: {
      fontFamily: fonts.primary,
      fontSize: fontSizes.base,
      color: darkMode ? '#9ca3af' : '#6A7282',
      margin: 0,
      marginBottom: spacing[3],
      lineHeight: 1.5,
    },
    bioText: {
      fontFamily: fonts.primary,
      fontSize: fontSizes.sm,
      color: darkMode ? '#9ca3af' : '#6A7282',
      margin: 0,
      marginTop: spacing[1],
      marginBottom: spacing[3],
      lineHeight: 1.5,
    },
    metaRow: {
      display: 'flex',
      alignItems: 'center',
      gap: spacing[4],
      flexWrap: 'wrap',
      marginBottom: spacing[4],
      justifyContent: isMobile ? 'center' : 'flex-start',
    },
    metaItem: {
      display: 'inline-flex',
      alignItems: 'center',
      gap: spacing[1],
      fontFamily: fonts.primary,
      fontSize: fontSizes.sm,
      color: darkMode ? '#9ca3af' : '#6A7282',
    },
    submitBtn: {
      display: 'inline-flex',
      alignItems: 'center',
      gap: spacing[2],
      fontFamily: fonts.primary,
      fontWeight: fontWeights.semibold,
      fontSize: fontSizes.sm,
      color: '#ffffff',
      background: colors.evTeal,
      border: 'none',
      borderRadius: borderRadius.md,
      padding: `${spacing[2]} ${spacing[5]}`,
      cursor: 'pointer',
      textDecoration: 'none',
      transition: 'background 0.2s',
      marginBottom: spacing[3],
    },

    // Contact section
    contactGrid: {
      display: 'grid',
      gridTemplateColumns: isMobile
        ? '1fr'
        : (() => {
            const cols = [];
            if (hasAddresses) cols.push('1fr');
            if (hasPhones) cols.push('140px');
            if (hasEmails) cols.push('minmax(180px, 1fr)');
            if (hasWebsitesCol) cols.push('1fr');
            return cols.join(' ');
          })(),
      gap: isMobile ? spacing[4] : spacing[6],
    },
    contactGroup: {
      minWidth: 0,
    },
    contactLabel: {
      fontFamily: fonts.primary,
      fontWeight: fontWeights.semibold,
      fontSize: '11px',
      letterSpacing: '0.05em',
      textTransform: 'uppercase',
      color: darkMode ? '#9ca3af' : '#6A7282',
      margin: 0,
      marginBottom: spacing[1],
      display: 'flex',
      alignItems: 'center',
      gap: spacing[1],
    },
    contactValue: {
      fontFamily: fonts.primary,
      fontSize: fontSizes.sm,
      color: darkMode ? '#d1d5db' : '#364153',
      lineHeight: 1.6,
      margin: 0,
      marginBottom: spacing[2],
    },
    contactLink: {
      color: darkMode ? '#59b0c4' : '#364153',
      textDecoration: 'none',
      wordBreak: 'break-all',
    },
    contactSubLabel: {
      fontFamily: fonts.primary,
      fontWeight: fontWeights.medium,
      fontSize: '12px',
      color: darkMode ? '#6b7280' : '#9CA3AF',
      margin: 0,
      marginBottom: spacing[1],
    },

    // Coming soon
    comingSoon: {
      display: 'inline-flex',
      alignItems: 'center',
      gap: spacing[1],
      fontFamily: fonts.primary,
      fontSize: fontSizes.sm,
      color: '#6A7282',
      background: '#F3F4F6',
      padding: `${spacing[1]} ${spacing[3]}`,
      borderRadius: borderRadius.full,
    },
  };

  // ── Render ─────────────────────────────────────────────────────────

  return (
    <div style={styles.container} className="ev-politician-profile">
      {/* Back link */}
      {onBack && (
        <button
          type="button"
          style={styles.backLink}
          onClick={onBack}
          onMouseEnter={(e) => { e.currentTarget.style.textDecoration = 'underline'; }}
          onMouseLeave={(e) => { e.currentTarget.style.textDecoration = 'none'; }}
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M15 19l-7-7 7-7" />
          </svg>
          {label}
        </button>
      )}

      {/* Main card */}
      <div style={styles.card}>

        {/* ── Section 1: Hero Row ── */}
        <div style={styles.heroRow}>
          {/* Photo */}
          <div style={styles.photoWrap}>
            <div style={styles.photoBox}>
            {profileImageUrl && !imgError ? (
              <img
                src={profileImageUrl}
                alt={`${displayName} portrait`}
                style={styles.photo}
                onError={() => setImgError(true)}
              />
            ) : photoRestriction ? (
              // A portrait of this person exists and its publisher has reserved it. That is not
              // the same fact as "we have not found one", so it must not draw the same avatar —
              // see RestrictedPortraitFigure. The reason itself is stated below, in full.
              <div
                style={{ ...styles.placeholder, padding: '12%' }}
                role="img"
                aria-label={`No portrait is shown for ${displayName}. ${photoRestriction.authority} has reserved the use of this portrait.`}
              >
                <RestrictedPortraitFigure />
              </div>
            ) : (
              <div style={styles.placeholder}>{initials || '?'}</div>
            )}
            </div>
            {profileImageUrl && !imgError && photoCredit && (
              <p style={styles.photoCredit}>
                {'Photo: '}
                {photoCredit.source ? (
                  <a
                    href={photoCredit.source}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={styles.photoCreditLink}
                  >
                    {photoCredit.label || 'source'}
                  </a>
                ) : (
                  photoCredit.label
                )}
              </p>
            )}
          </div>

          {/* Info */}
          <div style={styles.infoCol}>
            {styles.tierBadge && (
              <div
                className="ev-tier-badge"
                data-tier={tier.toLowerCase()}
                style={styles.tierBadge}
              >
                {tier}
              </div>
            )}
            <h1 style={styles.name}>{displayName}</h1>
            {banner}
            <p className="ev-role-line" style={styles.roleLine}>{roleLine}</p>

            {/* Why this person has no photograph. Sits directly under the name, so a reader
                meets the reason at the same moment they meet the placeholder — never further
                down the page, and never only as hover text. */}
            {photoRestriction && (
              <div style={styles.restrictionNotice}>
                <p style={styles.restrictionHeadline}>{photoRestriction.headline}</p>
                {String(photoRestriction.body || '')
                  .split(/\n\s*\n/)
                  .filter(Boolean)
                  .map((para, i, arr) => (
                    <p
                      key={i}
                      style={i === arr.length - 1
                        ? { ...styles.restrictionPara, marginBottom: 0 }
                        : styles.restrictionPara}
                    >
                      {para}
                    </p>
                  ))}
              </div>
            )}

            {pol.office_description && (
              <p style={styles.officeDesc}>{pol.office_description}</p>
            )}

            {pol.bio_text && (
              <p style={styles.bioText}>{pol.bio_text}</p>
            )}

            {/* Term + Years in Office */}
            {(termLine || pol.total_years_in_office > 0) && (
              <div className="ev-term-row" style={styles.metaRow}>
                {termLine && (
                  <span className="ev-term-row__item ev-term-row__item--term" style={styles.metaItem}>
                    <CalendarIcon size={14} />
                    {termLine}
                  </span>
                )}
                {pol.total_years_in_office > 0 && (
                  <span className="ev-term-row__item ev-term-row__item--years" style={styles.metaItem}>
                    <ClockIcon size={14} />
                    {pol.total_years_in_office} {pol.total_years_in_office === 1 ? 'year' : 'years'} in office
                  </span>
                )}
              </div>
            )}

            {/* Submit a Message button */}
            {pol.web_form_url && (
              <a
                href={pol.web_form_url}
                target="_blank"
                rel="noopener noreferrer"
                style={styles.submitBtn}
                onMouseEnter={(e) => { e.currentTarget.style.background = colors.evTealDark; }}
                onMouseLeave={(e) => { e.currentTarget.style.background = colors.evTeal; }}
              >
                <ExternalLinkIcon size={14} />
                Submit a Message
              </a>
            )}

            {/* Social icons moved to bottom of websites column in contact section */}
          </div>
        </div>

        {/* ── Section 2: Contact Info ── */}
        {hasContactInfo && (
          <>
            <div className="ev-contact-divider" style={divider} />
            <div style={sectionHeading}>
              {contactIcon('heading', MailIcon, { badgeSize: 34, iconSize: 18, bareSize: 20 })}
              Contact Information
            </div>
            <div style={styles.contactGrid}>
              {/* Addresses column */}
              {hasAddresses && (
                <div style={styles.contactGroup}>
                  <p className="ev-contact-label" style={styles.contactLabel}>
                    {contactIcon('address', MapPinIcon)}
                    Addresses
                  </p>
                  {addresses.map((addr, i) => (
                    <div key={`addr-${i}`}>
                      <p style={{ ...styles.contactSubLabel, ...(i === 0 ? { marginTop: 0 } : { marginTop: spacing[2] }) }}>
                        {addr.type}
                      </p>
                      <p style={styles.contactValue}>
                        {addr.lines.map((line, j) => (
                          <React.Fragment key={j}>
                            {line}
                            {j < addr.lines.length - 1 && <br />}
                          </React.Fragment>
                        ))}
                      </p>
                    </div>
                  ))}
                </div>
              )}

              {/* Phones column */}
              {hasPhones && (
                <div style={styles.contactGroup}>
                  <p className="ev-contact-label" style={styles.contactLabel}>
                    {contactIcon('phone', PhoneIcon)}
                    Phone
                  </p>
                  {Object.entries(phonesByType).map(([type, phones], i) => (
                    <div key={`phone-${type}`}>
                      <p style={{ ...styles.contactSubLabel, ...(i === 0 ? { marginTop: 0 } : { marginTop: spacing[2] }) }}>
                        {type}
                      </p>
                      {phones.map((phone, j) => (
                        <p key={j} style={styles.contactValue}>
                          <a
                            href={`tel:${phone}`}
                            style={styles.contactLink}
                            onMouseEnter={(e) => { e.currentTarget.style.textDecoration = 'underline'; }}
                            onMouseLeave={(e) => { e.currentTarget.style.textDecoration = 'none'; }}
                          >
                            {phone}
                          </a>
                        </p>
                      ))}
                    </div>
                  ))}
                </div>
              )}

              {/* Emails column */}
              {hasEmails && (
                <div style={styles.contactGroup}>
                  <p className="ev-contact-label" style={styles.contactLabel}>
                    {contactIcon('email', MailIcon)}
                    Email
                  </p>
                  {Object.entries(emailsByType).filter(([, emails]) => emails.some(e => e && e.trim())).map(([type, emails], i) => (
                    <div key={`email-${type}`}>
                      <p style={{ ...styles.contactSubLabel, ...(i === 0 ? { marginTop: 0 } : { marginTop: spacing[2] }) }}>
                        {type}
                      </p>
                      {emails.filter(e => e && e.trim()).map((email, j) => (
                        <p key={j} style={styles.contactValue}>
                          <a
                            href={`mailto:${email}`}
                            style={styles.contactLink}
                            onMouseEnter={(e) => { e.currentTarget.style.textDecoration = 'underline'; }}
                            onMouseLeave={(e) => { e.currentTarget.style.textDecoration = 'none'; }}
                          >
                            {email}
                          </a>
                        </p>
                      ))}
                    </div>
                  ))}
                </div>
              )}

              {/* Websites column */}
              {hasWebsitesCol && (
                <div style={styles.contactGroup}>
                  <p className="ev-contact-label" style={styles.contactLabel}>
                    {contactIcon('website', GlobeIcon)}
                    Websites
                  </p>
                  {allWebsites.map((url, i) => (
                    <p key={i} style={styles.contactValue}>
                      <a
                        href={url}
                        target="_blank"
                        rel="noopener noreferrer"
                        style={styles.contactLink}
                        onMouseEnter={(e) => { e.currentTarget.style.textDecoration = 'underline'; }}
                        onMouseLeave={(e) => { e.currentTarget.style.textDecoration = 'none'; }}
                      >
                        {extractDomain(url)}
                      </a>
                    </p>
                  ))}
                  {/* Social icon-only links at bottom of websites column */}
                  {(hasSocial || socialWebsiteUrls.length > 0) && (
                    <SocialLinks
                      twitter={twitter}
                      facebook={facebook}
                      instagram={instagram}
                      linkedin={linkedinUrl}
                      extraLinks={socialWebsiteUrls}
                      size="sm"
                      darkMode={darkMode}
                      brandMarks={brandMarks}
                      style={{ marginTop: allWebsites.length > 0 ? '8px' : 0 }}
                    />
                  )}
                </div>
              )}
            </div>
          </>
        )}

        {/* ── Section 3: Committee Memberships ── */}
        {committees.length > 0 && (
          <>
            <div style={divider} />
            <CommitteeTable committees={committees} />
          </>
        )}

        {/* ── Section 4: Who is Funding? ── (commented out until ready)
        <div style={divider} />
        <div style={sectionHeading}>
          <DollarIcon size={20} />
          Who is Funding?
        </div>
        <div style={styles.comingSoon}>
          Coming soon
        </div>
        */}

        {/* ── Section 5: Legislative Summary / Judicial Scorecard ── */}
        {pol.is_judicial ? (
          <JudicialScorecard
            judicialRecord={judicialRecord}
            politicianId={politicianId}
            onNavigateToRecord={onNavigateToRecord}
          />
        ) : (
          <LegislativeInlineSummary
            summary={legislativeSummary}
            politicianId={politicianId}
            onNavigateToRecord={onNavigateToRecord}
          />
        )}
      </div>

      {/* Children slot (compass/radar chart section) */}
      {children}
    </div>
  );
}
