// Month names for date formatting and filtering
export const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

// Standard change types ordered by alert severity (single source of truth for edition badges and inline alerts)
export const ALL_TYPES = [
  { key: 'breaking', label: 'Breaking', icon: 'breaking', editionColor: 'red', alertVariant: 'error' },
  { key: 'removed', label: 'Removed', icon: 'removed', editionColor: 'red', alertVariant: 'error' },
  { key: 'deprecated', label: 'Deprecated', icon: 'deprecated', editionColor: 'red', alertVariant: 'warning' },
  { key: 'new', label: 'New', icon: 'new', editionColor: 'blue', alertVariant: 'info' },
  { key: 'improved', label: 'Improved', icon: 'improved', editionColor: 'blue', alertVariant: 'info' },
  { key: 'fixed', label: 'Fixed', icon: 'fixed', editionColor: 'green', alertVariant: 'success' },
  { key: 'docs', label: 'Docs', icon: 'docs', editionColor: 'gray', alertVariant: 'neutral' },
];

// Function to get inline SVG icons for change types and UI elements
export function getIconSvg(changeType) {
  const iconSvgs = {
    breaking: '<svg class="changelog-type-icon icon-breaking" viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" d="M8 1.5l6.5 6.5L8 14.5 1.5 8z"/><path fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" d="M8 5v3.5"/><circle cx="8" cy="11" r="0.9" fill="currentColor"/></svg>',
    removed: '<svg class="changelog-type-icon icon-removed" viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><circle cx="8" cy="8" r="6" fill="none" stroke="currentColor" stroke-width="1.5"/><path fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" d="M5.25 8h5.5"/></svg>',
    deprecated: '<svg class="changelog-type-icon icon-deprecated" viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" d="M8 2.1l6.4 11.4H1.6z"/><path fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" d="M8 6.2v3.3"/><circle cx="8" cy="11.6" r="0.85" fill="currentColor"/></svg>',
    new: '<svg class="changelog-type-icon icon-new" viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><circle cx="8" cy="8" r="6" fill="none" stroke="currentColor" stroke-width="1.5"/><path fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" d="M8 5.25v5.5M5.25 8h5.5"/></svg>',
    improved: '<svg class="changelog-type-icon icon-improved" viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round" d="M8 1.6l1.95 4.05 4.45.62-3.24 3.12.78 4.41L8 11.7l-3.94 2.1.78-4.41L1.6 6.27l4.45-.62z"/></svg>',
    fixed: '<svg class="changelog-type-icon icon-fixed" viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" d="M3 8.5l3.5 3.5 6.5-7"/></svg>',
    docs: '<svg class="changelog-type-icon icon-docs" viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" d="M4 2h5.5L13 5.5V14a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V3a1 1 0 0 1 1-1z"/><path fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" d="M9 2v4h4"/></svg>',
    chevron: '<svg class="changelog-chevron-icon" viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M4 6l4 4 4-4"/></svg>',
    close: '<svg class="changelog-tag-close-icon" viewBox="0 0 36 36" width="9" height="9" aria-hidden="true" fill="currentColor"><path d="M26.485 6.686L18 15.172 9.515 6.686a1 1 0 0 0-1.414 0L6.686 8.1a1 1 0 0 0 0 1.414L15.172 18l-8.486 8.485a1 1 0 0 0 0 1.414L8.1 29.314a1 1 0 0 0 1.414 0L18 20.828l8.485 8.486a1 1 0 0 0 1.414 0l1.415-1.414a1 1 0 0 0 0-1.414L20.828 18l8.486-8.485a1 1 0 0 0 0-1.414L27.9 6.686a1 1 0 0 0-1.415 0z"/></svg>',
    filter: '<svg class="changelog-filters-header-icon" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><polygon points="2,3 14,3 9.5,8.5 9.5,13 6.5,14 6.5,8.5"/></svg>',
    layers: '<svg class="changelog-label-icon" viewBox="0 0 16 16" width="15" height="15" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M8 1.5l6 3.5-6 3.5-6-3.5 6-3.5z"/><path d="M2 8.5l6 3.5 6-3.5"/><path d="M2 12l6 3.5 6-3.5"/></svg>',
    calendar: '<svg class="changelog-label-icon" viewBox="0 0 16 16" width="15" height="15" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="3.5" width="12" height="10.5" rx="2"/><path d="M2 7h12"/><path d="M5 2v3"/><path d="M11 2v3"/></svg>',
    tag: '<svg class="changelog-label-icon" viewBox="0 0 16 16" width="15" height="15" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M1.5 8.5V2.5a1 1 0 0 1 1-1H8.5l6.5 6.5a1 1 0 0 1 0 1.41l-5.59 5.59a1 1 0 0 1-1.41 0L1.5 8.5z"/><circle cx="5" cy="5" r="1" fill="currentColor"/></svg>',
    search: '<svg class="changelog-search-icon" viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="6.5" cy="6.5" r="4.5"/><path d="M10 10l4 4"/></svg>',
  };
  return iconSvgs[changeType] || '<svg class="changelog-type-icon icon-default" viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" d="M2 2h5.5l6.5 6.5-5.5 5.5L2 7.5V2z"/><circle cx="5" cy="5" r="1" fill="currentColor"/></svg>';
}

// Function to split raw change type string into tokens
function splitRawTypeTokens(rawType) {
  if (!rawType) return [];
  const list = Array.isArray(rawType) ? rawType : String(rawType).split(',');
  return list.map((item) => String(item).trim()).filter(Boolean);
}

// Function to normalize a type token to lowercase trimmed string
export function normalizeTypeKey(token) {
  return String(token || '').trim().toLowerCase();
}

// Function to parse change types into deduplicated normalized keys
export function parseChangeTypes(rawType) {
  const keys = splitRawTypeTokens(rawType).map(normalizeTypeKey).filter(Boolean);
  return Array.from(new Set(keys));
}

// Function to format a type key into a human-readable display label
export function formatTypeLabel(typeKey, rawToken = '') {
  if (rawToken && rawToken !== rawToken.toLowerCase()) return rawToken;
  return typeKey.split(/[-_\s]+/).filter(Boolean).map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
}

// Function to escape HTML characters
export function escapeHtml(text) {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// Function to parse date strings into structured date metadata
export function parseDate(dateString) {
  const trimmed = String(dateString || '').trim();
  if (!trimmed) return { year: '', monthName: '', displayDate: '', rawDate: '' };

  const isoMatch = trimmed.match(/^(\d{4})(?:-(\d{2})(?:-(\d{2}))?)?$/);
  if (isoMatch) {
    const [, y, m, d] = isoMatch;
    const mIdx = m ? parseInt(m, 10) - 1 : -1;
    const monthName = mIdx >= 0 ? MONTH_NAMES[mIdx] || '' : '';
    const displayDate = d
      ? `${monthName.slice(0, 3)} ${parseInt(d, 10)}, ${y}`
      : (monthName ? `${monthName} ${y}` : y);
    return { year: y, monthName, displayDate, rawDate: trimmed };
  }

  const d = new Date(trimmed);
  if (!isNaN(d.getTime())) {
    const y = String(d.getUTCFullYear());
    const monthName = MONTH_NAMES[d.getUTCMonth()] || '';
    return {
      year: y,
      monthName,
      displayDate: `${monthName.slice(0, 3)} ${d.getUTCDate()}, ${y}`,
      rawDate: trimmed,
    };
  }

  return { year: '', monthName: '', displayDate: trimmed, rawDate: trimmed };
}
