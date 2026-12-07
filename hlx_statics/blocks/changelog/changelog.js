import {
  checkExternalLink,
  createTag,
  decorateInlineCodes,
  getResourceUrl,
} from '../../scripts/lib-adobeio.js';
import decoratePreformattedCode from '../../components/code.js';
import { loadCSS } from '../../scripts/lib-helix.js';

// Color map for standard changelog and Spectrum semantic colors
const COLOR_HEX_MAP = {
  red: '#D31510',
  orange: '#B44D00',
  yellow: '#9A6300',
  green: '#0A7C52',
  blue: '#0265DC',
  navy: '#001F5C',
  gray: '#6E6E6E',
  grey: '#6E6E6E',
};

// Month names for date formatting and filtering
const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

// Function to resolve authored color names or hex codes
function resolveColorHex(colorValue, fallbackHex = COLOR_HEX_MAP.blue) {
  if (!colorValue) return fallbackHex;
  const normalized = String(colorValue).trim().toLowerCase();
  if (COLOR_HEX_MAP[normalized]) return COLOR_HEX_MAP[normalized];
  if (/^#|^rgb|^hsl/i.test(normalized)) return colorValue;
  if (/^[a-z]+$/i.test(normalized)) return normalized;
  return fallbackHex;
}

// Standard change types ordered by alert severity (single source of truth for badges and inline alerts)
const ALL_TYPES = [
  { key: 'breaking', label: 'Breaking', icon: 'breaking', color: 'red', variant: 'negative', alertVariant: 'error' },
  { key: 'removed', label: 'Removed', icon: 'removed', color: 'red', variant: 'negative', alertVariant: 'error' },
  { key: 'deprecated', label: 'Deprecated', icon: 'deprecated', color: 'orange', variant: 'notice', alertVariant: 'warning' },
  { key: 'new', label: 'New', icon: 'new', color: 'blue', variant: 'informative', alertVariant: 'info' },
  { key: 'improved', label: 'Improved', icon: 'improved', color: 'blue', variant: 'informative', alertVariant: 'info' },
  { key: 'fixed', label: 'Fixed', icon: 'fixed', color: 'green', variant: 'positive', alertVariant: 'success' },
  { key: 'docs', label: 'Docs', icon: 'docs', color: 'grey', variant: 'neutral', alertVariant: 'neutral' },
];

// Function to get inline SVG icons for change types and UI elements
function getIconSvg(changeType, customColor) {
  const defaultType = ALL_TYPES.find((t) => t.key === changeType || t.icon === changeType);
  const color = customColor || resolveColorHex(defaultType?.color, '#505050');

  const iconSvgs = {
    breaking: `<svg class="changelog-type-icon icon-breaking" viewBox="0 0 16 16" width="12" height="12" aria-hidden="true"><path fill="${color}" d="M8 1.5l6.5 6.5L8 14.5 1.5 8z"/></svg>`,
    removed: `<svg class="changelog-type-icon icon-removed" viewBox="0 0 16 16" width="12" height="12" aria-hidden="true"><path fill="none" stroke="${color}" stroke-width="2" d="M8 2.5l5.5 5.5-5.5 5.5-5.5-5.5z"/></svg>`,
    deprecated: `<svg class="changelog-type-icon icon-deprecated" viewBox="0 0 16 16" width="12" height="12" aria-hidden="true"><path fill="${color}" d="M8 2l6.5 11.5h-13z"/></svg>`,
    new: `<svg class="changelog-type-icon icon-new" viewBox="0 0 16 16" width="12" height="12" aria-hidden="true"><circle cx="8" cy="8" r="5" fill="${color}"/></svg>`,
    improved: `<svg class="changelog-type-icon icon-improved" viewBox="0 0 16 16" width="12" height="12" aria-hidden="true"><circle cx="8" cy="8" r="5" fill="none" stroke="${color}" stroke-width="2"/></svg>`,
    fixed: `<svg class="changelog-type-icon icon-fixed" viewBox="0 0 16 16" width="12" height="12" aria-hidden="true"><path fill="none" stroke="${color}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" d="M3 8.5l3.5 3.5 6.5-7"/></svg>`,
    docs: `<svg class="changelog-type-icon icon-docs" viewBox="0 0 16 16" width="12" height="12" aria-hidden="true"><path fill="none" stroke="${color}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" d="M4 2h5.5L13 5.5V14a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V3a1 1 0 0 1 1-1z"/><path fill="none" stroke="${color}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" d="M9 2v4h4"/></svg>`,
    chevron: '<svg class="changelog-chevron-icon" viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M4 6l4 4 4-4"/></svg>',
    close: '<svg class="changelog-tag-close-icon" viewBox="0 0 36 36" width="9" height="9" aria-hidden="true" fill="currentColor"><path d="M26.485 6.686L18 15.172 9.515 6.686a1 1 0 0 0-1.414 0L6.686 8.1a1 1 0 0 0 0 1.414L15.172 18l-8.486 8.485a1 1 0 0 0 0 1.414L8.1 29.314a1 1 0 0 0 1.414 0L18 20.828l8.485 8.486a1 1 0 0 0 1.414 0l1.415-1.414a1 1 0 0 0 0-1.414L20.828 18l8.486-8.485a1 1 0 0 0 0-1.414L27.9 6.686a1 1 0 0 0-1.415 0z"/></svg>',
    filter: '<svg class="changelog-filters-header-icon" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" fill="currentColor"><path d="M1.5 2.5h13a.5.5 0 0 1 .38.82l-5.38 6.18V13.5a.5.5 0 0 1-.72.45l-2-1A.5.5 0 0 1 6.5 12.5V9.5L1.12 3.32a.5.5 0 0 1 .38-.82z"/></svg>',
    layers: '<svg class="changelog-label-icon" viewBox="0 0 16 16" width="15" height="15" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M8 1.5l6 3.5-6 3.5-6-3.5 6-3.5z"/><path d="M2 8.5l6 3.5 6-3.5"/><path d="M2 12l6 3.5 6-3.5"/></svg>',
    calendar: '<svg class="changelog-label-icon" viewBox="0 0 16 16" width="15" height="15" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="3.5" width="12" height="10.5" rx="2"/><path d="M2 7h12"/><path d="M5 2v3"/><path d="M11 2v3"/></svg>',
    tag: '<svg class="changelog-label-icon" viewBox="0 0 16 16" width="15" height="15" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M1.5 8.5V2.5a1 1 0 0 1 1-1H8.5l6.5 6.5a1 1 0 0 1 0 1.41l-5.59 5.59a1 1 0 0 1-1.41 0L1.5 8.5z"/><circle cx="5" cy="5" r="1" fill="currentColor"/></svg>',
    clock: '<svg class="changelog-badge-icon" viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="8" cy="8" r="6.25"/><path d="M8 4.5V8l2.5 1.5"/></svg>',
    search: '<svg class="changelog-search-icon" viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="6.5" cy="6.5" r="4.5"/><path d="M10 10l4 4"/></svg>',
  };
  return iconSvgs[changeType] || `<svg class="changelog-type-icon icon-default" viewBox="0 0 16 16" width="12" height="12" aria-hidden="true"><path fill="none" stroke="${color}" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" d="M2 2h5.5l6.5 6.5-5.5 5.5L2 7.5V2z"/><circle cx="5" cy="5" r="1" fill="${color}"/></svg>`;
}

// Function to split raw change type string into tokens
function splitRawTypeTokens(rawType) {
  if (!rawType) return [];
  const list = Array.isArray(rawType) ? rawType : String(rawType).split(',');
  return list.map((item) => String(item).trim()).filter(Boolean);
}

// Function to normalize a type token to lowercase trimmed string
function normalizeTypeKey(token) {
  return String(token || '').trim().toLowerCase();
}

// Function to parse change types into deduplicated normalized keys
function parseChangeTypes(rawType) {
  const keys = splitRawTypeTokens(rawType).map(normalizeTypeKey).filter(Boolean);
  return Array.from(new Set(keys));
}

// Function to format a type key into a human-readable display label
function formatTypeLabel(typeKey, rawToken = '') {
  if (rawToken && rawToken !== rawToken.toLowerCase()) return rawToken;
  return typeKey.split(/[-_\s]+/).filter(Boolean).map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
}

// Function to escape HTML characters
function escapeHtml(text) {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function cleanMarkdownPath(pathName) {
  return pathName
    .replace(/^\/src\/pages(\/|$)/, '/')
    .replace(/\/index\.md\/?$/i, '/')
    .replace(/(^|\/)index\.md\/?$/i, '$1')
    .replace(/\.md\/?$/i, '');
}

function normalizeInternalPath(pathPart) {
  const isMarkdownPath = /(?:^|\/)index\.md\/?$/i.test(pathPart) || /\.md\/?$/i.test(pathPart);
  let normalizedPath = cleanMarkdownPath(pathPart);

  if (isMarkdownPath && pathPart.startsWith('/')) {
    const rawPrefix = document.head?.querySelector('meta[name="pathprefix"]')?.content || '';
    const pathPrefix = rawPrefix.replace(/^\/|\/$/g, '');
    if (pathPrefix && !normalizedPath.startsWith(`/${pathPrefix}/`) && normalizedPath !== `/${pathPrefix}`) {
      normalizedPath = normalizedPath === '/' ? `/${pathPrefix}/` : `/${pathPrefix}${normalizedPath}`;
    }
  }

  if (normalizedPath === '' && pathPart !== '') {
    normalizedPath = pathPart.startsWith('/') ? '/' : './';
  }
  return normalizedPath;
}

// Apply site external-link handling and normalize internal .md links to rendered doc routes
function normalizeChangelogLinks(container) {
  if (!container) return;
  checkExternalLink(container);

  container.querySelectorAll('a[href]').forEach((anchor) => {
    const rawHref = (anchor.getAttribute('href') || '').trim();
    if (!rawHref || rawHref.startsWith('#') || /^(mailto|tel|javascript):/i.test(rawHref)) return;

    const isForcedExternal = anchor.target === '_blank' && !anchor.search.includes('aio_external');
    if (isForcedExternal) return;

    if (/^https?:\/\//i.test(rawHref) || rawHref.startsWith('//')) {
      try {
        const parsed = new URL(anchor.href);
        parsed.pathname = normalizeInternalPath(parsed.pathname) || '/';
        anchor.setAttribute('href', parsed.toString());
      } catch {
        // Leave malformed URLs unchanged
      }
      return;
    }

    const match = rawHref.match(/^([^?#]*)(\?[^#]*)?(#.*)?$/);
    const pathPart = match?.[1] || '';
    const searchPart = match?.[2] || '';
    const hashPart = match?.[3] || '';
    const normalizedPath = normalizeInternalPath(pathPart);

    anchor.setAttribute('href', `${normalizedPath}${searchPart}${hashPart}`);
  });
}

// Function to format inline markdown prose (links, code, emphasis, line breaks)
function formatMarkdownProse(proseText) {
  if (!proseText) return '';

  const codeBlocks = [];
  // 1. Protect inline code `code`
  let s = String(proseText).replace(/`([^`]+)`/g, (_, codeContent) => {
    codeBlocks.push(`<code>${escapeHtml(codeContent)}</code>`);
    return `\uE000CODE${codeBlocks.length - 1}\uE001`;
  });

  // 2. Protect and convert markdown links: [label](url)
  const linkBlocks = [];
  s = s.replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_, linkLabel, linkUrl) => {
    const safeHref = String(linkUrl || '').trim().replace(/"/g, '&quot;');
    let formattedLabel = linkLabel
      .replace(/&lt;br\s*\/?&gt;/gi, '<br>')
      .replace(/<br\s*\/?>/gi, '<br>')
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
      .replace(/__([^_]+)__/g, '<strong>$1</strong>')
      .replace(/\*([^*]+)\*/g, '<em>$1</em>')
      .replace(/(^|[^\w])_([^_]+)_(?=[^\w]|$)/g, '$1<em>$2</em>');
    linkBlocks.push(`<a href="${safeHref}">${formattedLabel}</a>`);
    return `\uE000LINK${linkBlocks.length - 1}\uE001`;
  });

  // 3. Normalize line breaks and apply emphasis across the text
  s = s
    .replace(/&lt;br\s*\/?&gt;/gi, '<br>')
    .replace(/<br\s*\/?>/gi, '<br>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/__([^_]+)__/g, '<strong>$1</strong>')
    .replace(/\*([^*]+)\*/g, '<em>$1</em>')
    .replace(/(^|[^\w])_([^_]+)_(?=[^\w]|$)/g, '$1<em>$2</em>');

  // 4. Restore link blocks (so links wrapped in **[link](url)** get properly wrapped in <strong>)
  s = s.replace(/\uE000LINK(\d+)\uE001/g, (_, idx) => linkBlocks[Number(idx)] || '');

  // 5. Restore code blocks (both in main text and inside links)
  s = s.replace(/\uE000CODE(\d+)\uE001/g, (_, idx) => codeBlocks[Number(idx)] || '');

  return s;
}

// Function to format markdown blocks including unordered lists
function formatMarkdownBlock(blockText) {
  const lines = blockText.split(/\r?\n/);
  const output = [];
  let listItems = [];

  function flushList() {
    if (listItems.length === 0) return;
    const itemsHtml = listItems.map((item) => `<li>${formatMarkdownProse(item)}</li>`).join('');
    output.push(`<ul class="changelog-markdown-list">${itemsHtml}</ul>`);
    listItems = [];
  }

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    const bulletMatch = line.match(/^\s*[-*+]\s+(.*)$/);

    if (bulletMatch) {
      listItems.push(bulletMatch[1]);
    } else {
      flushList();
      if (line.trim()) {
        output.push(`<p>${formatMarkdownProse(line)}</p>`);
      }
    }
  }
  flushList();
  return output.join('');
}

// Function to render markdown text with paragraphs and lists
function renderMarkdown(markdownText) {
  if (!markdownText) return '';

  const rawText = String(markdownText).trim();
  const paragraphs = rawText.split(/\r?\n{2,}/);

  if (paragraphs.length === 1 && !/^\s*[-*+]\s+/m.test(rawText)) {
    return formatMarkdownProse(rawText).replace(/\r?\n/g, '<br>');
  }

  return paragraphs
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => {
      if (/^\s*[-*+]\s+/m.test(p)) {
        return formatMarkdownBlock(p);
      }
      return `<p>${formatMarkdownProse(p).replace(/\r?\n/g, '<br>')}</p>`;
    })
    .join('');
}

// Function to parse date strings into structured date metadata
function parseDate(dateString) {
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

// Function to find matching archive group for a release
function findMatchingArchiveGroup(releaseItem, archiveGroupsList) {
  if (!archiveGroupsList || !Array.isArray(archiveGroupsList) || archiveGroupsList.length === 0) {
    return null;
  }

  const { year: parsedYearString } = parseDate(releaseItem.date);
  const releaseYear = parsedYearString ? parseInt(parsedYearString, 10) : (releaseItem.date ? parseInt(String(releaseItem.date).slice(0, 4), 10) : null);

  for (let i = 0; i < archiveGroupsList.length; i += 1) {
    const groupDef = archiveGroupsList[i];
    const applies = groupDef?.applies_to;
    if (!applies) continue;

    if (applies.before_year && releaseYear !== null && !isNaN(releaseYear)) {
      if (releaseYear < parseInt(applies.before_year, 10)) {
        return groupDef;
      }
    }
  }

  return null;
}

// Lightweight YAML parser supporting mappings, lists, scalar blocks, flow arrays, and comments
function parseYaml(yamlText) {
  if (!yamlText || typeof yamlText !== 'string') return null;

  const rawLines = yamlText.split(/\r?\n/);
  let currentLineIndex = 0;

  function getStructuralLineInfo(rawLine) {
    let inSingleQuote = false;
    let inDoubleQuote = false;
    let commentIndex = -1;

    for (let charIndex = 0; charIndex < rawLine.length; charIndex += 1) {
      const currentChar = rawLine[charIndex];
      if (currentChar === "'" && !inDoubleQuote) {
        inSingleQuote = !inSingleQuote;
      } else if (currentChar === '"' && !inSingleQuote) {
        let backslashCount = 0;
        for (let b = charIndex - 1; b >= 0 && rawLine[b] === '\\'; b -= 1) {
          backslashCount += 1;
        }
        if (backslashCount % 2 === 0) {
          inDoubleQuote = !inDoubleQuote;
        }
      } else if (currentChar === '#' && !inSingleQuote && !inDoubleQuote && (charIndex === 0 || /\s/.test(rawLine[charIndex - 1]))) {
        commentIndex = charIndex;
        break;
      }
    }

    const lineWithoutComment = commentIndex >= 0 ? rawLine.slice(0, commentIndex) : rawLine;
    const trimmed = lineWithoutComment.trim();
    if (trimmed.length === 0) return null;

    return {
      indent: lineWithoutComment.search(/\S/),
      content: trimmed,
      raw: lineWithoutComment,
    };
  }

  function peekStructuralLine() {
    while (currentLineIndex < rawLines.length) {
      const info = getStructuralLineInfo(rawLines[currentLineIndex]);
      if (info) return info;
      currentLineIndex += 1;
    }
    return null;
  }

  function parseValue(rawValueString) {
    if (rawValueString === undefined || rawValueString === null) return null;
    const trimmedValue = rawValueString.trim();
    if (trimmedValue === '') return null;

    // Flow array: [item1, item2]
    if (trimmedValue.startsWith('[') && trimmedValue.endsWith(']')) {
      const arrayContent = trimmedValue.slice(1, -1).trim();
      if (!arrayContent) return [];
      const arrayItems = [];
      let currentItemString = '';
      let insideSingleQuotes = false;
      let insideDoubleQuotes = false;
      for (let charIndex = 0; charIndex < arrayContent.length; charIndex += 1) {
        const char = arrayContent[charIndex];
        if (char === "'" && !insideDoubleQuotes) insideSingleQuotes = !insideSingleQuotes;
        else if (char === '"' && !insideSingleQuotes) insideDoubleQuotes = !insideDoubleQuotes;
        else if (char === ',' && !insideSingleQuotes && !insideDoubleQuotes) {
          arrayItems.push(parseValue(currentItemString));
          currentItemString = '';
          continue;
        }
        currentItemString += char;
      }
      if (currentItemString.trim()) arrayItems.push(parseValue(currentItemString));
      return arrayItems;
    }

    // Quoted string
    if ((trimmedValue.startsWith('"') && trimmedValue.endsWith('"')) || (trimmedValue.startsWith("'") && trimmedValue.endsWith("'"))) {
      return trimmedValue.slice(1, -1).replace(/\\"/g, '"').replace(/\\'/g, "'").replace(/\\n/g, '\n').replace(/\\\\/g, '\\');
    }

    // Boolean
    if (trimmedValue.toLowerCase() === 'true') return true;
    if (trimmedValue.toLowerCase() === 'false') return false;
    if (trimmedValue.toLowerCase() === 'null' || trimmedValue === '~') return null;

    // Number
    if (/^-?\d+(\.\d+)?$/.test(trimmedValue)) return Number(trimmedValue);

    return trimmedValue;
  }

  function readBlockScalar(valStr, minIndent) {
    const headerMatch = valStr.match(/^([|>])(?:([+-])(\d+)?|(\d+)([+-])?)?$/);
    const style = headerMatch ? headerMatch[1] : '|';
    const chomp = headerMatch ? (headerMatch[2] || headerMatch[5] || '') : '';
    const explicitIndent = headerMatch && (headerMatch[3] || headerMatch[4])
      ? parseInt(headerMatch[3] || headerMatch[4], 10)
      : null;
    const isFolded = style === '>';

    let blockIndent = explicitIndent !== null ? minIndent + explicitIndent : -1;
    if (blockIndent === -1) {
      let scanIndex = currentLineIndex;
      while (scanIndex < rawLines.length) {
        const candidate = rawLines[scanIndex];
        if (candidate.trim().length === 0) {
          scanIndex += 1;
          continue;
        }
        const candidateIndent = candidate.search(/\S/);
        if (candidateIndent > minIndent) {
          blockIndent = candidateIndent;
        }
        break;
      }
    }

    if (blockIndent === -1) {
      return '';
    }

    const collected = [];
    while (currentLineIndex < rawLines.length) {
      const rawLine = rawLines[currentLineIndex];
      if (rawLine.trim().length === 0) {
        collected.push({
          isBlank: true,
          text: rawLine.length > blockIndent ? rawLine.slice(blockIndent) : '',
        });
        currentLineIndex += 1;
      } else {
        const lineIndent = rawLine.search(/\S/);
        if (lineIndent >= blockIndent) {
          collected.push({
            isBlank: false,
            text: rawLine.slice(blockIndent),
          });
          currentLineIndex += 1;
        } else {
          break;
        }
      }
    }

    if (chomp !== '+') {
      while (collected.length > 0 && collected[collected.length - 1].isBlank) {
        collected.pop();
      }
    }

    if (!isFolded) {
      return collected.map((entry) => entry.text).join('\n');
    }

    let foldedOutput = '';
    let currentParagraph = [];
    let pendingBlankCount = 0;

    const flushParagraph = () => {
      if (currentParagraph.length === 0) return;
      const joined = currentParagraph.join(' ');
      if (foldedOutput === '') {
        foldedOutput = joined;
      } else {
        foldedOutput += `${'\n'.repeat(pendingBlankCount + 1)}${joined}`;
      }
      currentParagraph = [];
      pendingBlankCount = 0;
    };

    collected.forEach((entry) => {
      if (entry.isBlank) {
        flushParagraph();
        pendingBlankCount += 1;
      } else {
        currentParagraph.push(entry.text);
      }
    });
    flushParagraph();

    return foldedOutput;
  }

  function readProperty(valStr, minIndent) {
    if (/^[|>](?:[+-]\d*|\d+[+-]?)?$/.test(valStr)) {
      return readBlockScalar(valStr, minIndent);
    }
    if (valStr) return parseValue(valStr);
    const nextLine = peekStructuralLine();
    if (nextLine && nextLine.indent > minIndent) {
      return parseBlock(nextLine.indent);
    }
    return null;
  }

  function parseBlock(minimumIndent) {
    const currentLine = peekStructuralLine();
    if (!currentLine || currentLine.indent < minimumIndent) return null;

    const isListItem = currentLine.content.startsWith('- ') || currentLine.content === '-';

    if (isListItem) {
      const listItems = [];
      const listIndentLevel = currentLine.indent;
      let line = peekStructuralLine();

      while (
        line
        && line.indent === listIndentLevel
        && (line.content.startsWith('- ') || line.content === '-')
      ) {
        currentLineIndex += 1;
        const itemContent = line.content.slice(1).trim();

        if (!itemContent) {
          const nestedLine = peekStructuralLine();
          if (nestedLine && nestedLine.indent > listIndentLevel) {
            listItems.push(parseBlock(nestedLine.indent));
          } else {
            listItems.push(null);
          }
        } else if (itemContent.includes(':')) {
          const colonIndex = itemContent.indexOf(':');
          const itemKey = parseValue(itemContent.slice(0, colonIndex));
          const listItemObject = {};
          listItemObject[itemKey] = readProperty(itemContent.slice(colonIndex + 1).trim(), listIndentLevel);

          let nextPropertyLine = peekStructuralLine();
          while (
            nextPropertyLine
            && nextPropertyLine.indent > listIndentLevel
            && !nextPropertyLine.content.startsWith('- ')
          ) {
            const nextColonIndex = nextPropertyLine.content.indexOf(':');
            currentLineIndex += 1;
            if (nextColonIndex !== -1) {
              const propertyKey = parseValue(nextPropertyLine.content.slice(0, nextColonIndex));
              listItemObject[propertyKey] = readProperty(
                nextPropertyLine.content.slice(nextColonIndex + 1).trim(),
                nextPropertyLine.indent,
              );
            }
            nextPropertyLine = peekStructuralLine();
          }

          listItems.push(listItemObject);
        } else {
          listItems.push(parseValue(itemContent));
        }
        line = peekStructuralLine();
      }
      return listItems;
    }

    const mappingObject = {};
    const mappingIndentLevel = currentLine.indent;
    let line = peekStructuralLine();

    while (line && line.indent === mappingIndentLevel && !line.content.startsWith('- ')) {
      const colonIndex = line.content.indexOf(':');
      currentLineIndex += 1;
      if (colonIndex !== -1) {
        const mapKey = parseValue(line.content.slice(0, colonIndex));
        const mapValueString = line.content.slice(colonIndex + 1).trim();
        mappingObject[mapKey] = readProperty(mapValueString, mappingIndentLevel);
      }
      line = peekStructuralLine();
    }
    return mappingObject;
  }

  return parseBlock(0);
}

// Function to fetch and parse a YAML or JSON resource from a given URL
async function fetchAndParseResource(url) {
  if (!url) return null;
  try {
    const response = await fetch(url);
    if (!response.ok) {
      console.warn(`Failed to fetch resource from ${url}: status ${response.status}`);
      return null;
    }
    const text = await response.text();
    if (!text || !text.trim()) return null;

    const trimmed = text.trim();
    if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
      try {
        return JSON.parse(trimmed);
      } catch {
        // Fall back to YAML
      }
    }

    const yamlResult = parseYaml(text);
    if (yamlResult !== null && yamlResult !== undefined) {
      return yamlResult;
    }

    try {
      return JSON.parse(trimmed);
    } catch {
      return null;
    }
  } catch (error) {
    console.error(`Error fetching/parsing resource from ${url}:`, error);
    return null;
  }
}

// Function to create a Spectrum-styled multi-select picker (tags rendered externally in shared TagGroup)
function createMultiSelectDropdown({
  id,
  labelText,
  labelIcon = null,
  allLabel = 'All',
  options = [],
  selectedSet,
  entityName = 'items',
  onChange,
  onTagsChange,
}) {
  let currentOptions = [...options];
  let isOpen = false;
  const singularEntity = entityName.endsWith('s') ? entityName.slice(0, -1) : entityName;

  const group = createTag('div', { class: 'changelog-filter-group' });

  const label = createTag('label', {
    class: 'spectrum-FieldLabel spectrum-FieldLabel--sizeM changelog-filter-label',
    id: `${id}-label`,
    for: id,
  });
  if (labelIcon) {
    const labelIconSpan = createTag('span', { class: 'changelog-filter-label-icon', 'aria-hidden': 'true' });
    labelIconSpan.innerHTML = getIconSvg(labelIcon);
    label.append(labelIconSpan);
  }
  const labelTextSpan = createTag('span', { class: 'changelog-filter-label-text' });
  labelTextSpan.textContent = labelText;
  label.append(labelTextSpan);

  const wrapper = createTag('div', { class: 'changelog-multiselect-wrapper' });

  const trigger = createTag('button', {
    type: 'button',
    id,
    class: 'changelog-multiselect-trigger',
    'aria-haspopup': 'listbox',
    'aria-expanded': 'false',
    'aria-labelledby': `${id}-label ${id}-trigger-text`,
  });

  const triggerText = createTag('span', {
    class: 'changelog-multiselect-trigger-text',
    id: `${id}-trigger-text`,
  });

  let optionCheckboxes = [];

  function syncCheckboxes() {
    allCheckbox.checked = currentOptions.length > 0 && currentOptions.every((o) => selectedSet.has(o.value));
    optionCheckboxes.forEach(({ checkbox: cb, option: o }) => {
      cb.checked = selectedSet.has(o.value);
    });
  }

  function updateTriggerLabel() {
    const selectedCount = selectedSet.size;
    const isAllOrEmpty = selectedCount === 0 || selectedCount === currentOptions.length;

    if (isOpen) {
      triggerText.textContent = `${selectedCount} ${selectedCount === 1 ? singularEntity : entityName} selected`;
      trigger.setAttribute('value', Array.from(selectedSet).join(','));
      return;
    }

    if (isAllOrEmpty) {
      triggerText.textContent = allLabel;
      trigger.setAttribute('value', 'all');
      return;
    }

    triggerText.textContent = `${selectedCount} ${selectedCount === 1 ? singularEntity : entityName} selected`;
    trigger.setAttribute('value', Array.from(selectedSet).join(','));
  }

  function getActiveTags() {
    const selectedOptions = currentOptions.filter((opt) => selectedSet.has(opt.value));
    if (selectedOptions.length === 0 || selectedOptions.length === currentOptions.length) {
      return [];
    }
    return selectedOptions.map((opt) => ({
      filterId: id,
      filterLabel: labelText,
      value: opt.value,
      text: opt.text,
      remove: () => {
        selectedSet.delete(opt.value);
        syncCheckboxes();
        updateTriggerLabel();
        onChange(selectedSet);
        onTagsChange?.();
      },
      focusTrigger: () => trigger.focus(),
    }));
  }

  const triggerIcon = createTag('span', { class: 'changelog-multiselect-trigger-icon', 'aria-hidden': 'true' });
  triggerIcon.innerHTML = getIconSvg('chevron');
  trigger.append(triggerText, triggerIcon);

  const popover = createTag('div', {
    class: 'changelog-multiselect-popover',
    role: 'listbox',
    'aria-multiselectable': 'true',
    hidden: true,
  });

  const searchBox = createTag('div', { class: 'changelog-multiselect-search' });
  const searchIcon = createTag('span', { class: 'changelog-search-icon', 'aria-hidden': 'true' });
  searchIcon.innerHTML = getIconSvg('search');
  const searchInput = createTag('input', {
    type: 'text',
    class: 'spectrum-Textfield-input changelog-multiselect-search-input',
    placeholder: `Search ${entityName}`,
    'aria-label': `Search ${entityName}`,
  });
  searchBox.append(searchIcon, searchInput);
  popover.append(searchBox);

  const allOption = createTag('label', { class: 'changelog-multiselect-option changelog-multiselect-option-all' });
  const allCheckbox = createTag('input', {
    type: 'checkbox',
    class: 'changelog-multiselect-checkbox',
    value: 'all',
  });
  allCheckbox.checked = currentOptions.length > 0 && currentOptions.every((opt) => selectedSet.has(opt.value));
  const allText = createTag('span', { class: 'changelog-multiselect-option-text' });
  allText.textContent = allLabel;
  allOption.append(allCheckbox, allText);
  popover.append(allOption);

  const divider = createTag('div', { class: 'changelog-multiselect-divider', role: 'separator' });
  popover.append(divider);

  const listContainer = createTag('div', { class: 'changelog-multiselect-options-list' });
  popover.append(listContainer);

  function populateOptionsList(opts) {
    listContainer.innerHTML = '';
    optionCheckboxes = [];

    opts.forEach((opt) => {
      const optionLabel = createTag('label', { class: 'changelog-multiselect-option' });
      const checkbox = createTag('input', {
        type: 'checkbox',
        class: 'changelog-multiselect-checkbox',
        value: opt.value,
      });
      checkbox.checked = selectedSet.has(opt.value);

      const optionSpan = createTag('span', { class: 'changelog-multiselect-option-text' });
      optionSpan.textContent = opt.text;
      optionLabel.append(checkbox, optionSpan);
      listContainer.append(optionLabel);

      checkbox.addEventListener('change', () => {
        if (checkbox.checked) {
          selectedSet.add(opt.value);
        } else {
          selectedSet.delete(opt.value);
        }
        syncCheckboxes();
        updateTriggerLabel();
        onChange(selectedSet);
        onTagsChange?.();
      });

      optionCheckboxes.push({ checkbox, option: opt });
    });

    syncCheckboxes();
  }

  allCheckbox.addEventListener('change', () => {
    if (allCheckbox.checked) {
      currentOptions.forEach((opt) => selectedSet.add(opt.value));
    } else {
      selectedSet.clear();
    }
    syncCheckboxes();
    updateTriggerLabel();
    onChange(selectedSet);
    onTagsChange?.();
  });

  searchInput.addEventListener('input', () => {
    const query = searchInput.value.toLowerCase().trim();
    optionCheckboxes.forEach(({ checkbox: cb, option: opt }) => {
      const parentLabel = cb.closest('label');
      if (!parentLabel) return;
      parentLabel.hidden = query !== '' && !opt.text.toLowerCase().includes(query);
    });
  });

  function setOpen(open) {
    isOpen = open;
    trigger.setAttribute('aria-expanded', String(isOpen));
    popover.hidden = !isOpen;
    if (isOpen) {
      searchInput.value = '';
      populateOptionsList(currentOptions);
      if (typeof setTimeout !== 'undefined') {
        setTimeout(() => searchInput.focus?.(), 50);
      }
    }
    updateTriggerLabel();
  }

  let ignoreNextDocumentClick = false;

  trigger.addEventListener('click', () => {
    ignoreNextDocumentClick = true;
    setOpen(!isOpen);
  });

  if (typeof document !== 'undefined') {
    document.addEventListener('click', (e) => {
      if (ignoreNextDocumentClick) {
        ignoreNextDocumentClick = false;
        return;
      }
      if (isOpen && !group.contains(e.target)) {
        setOpen(false);
      }
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && isOpen) {
        setOpen(false);
        trigger.focus();
      }
    });
  }

  populateOptionsList(currentOptions);
  updateTriggerLabel();

  wrapper.append(trigger, popover);
  group.append(label, wrapper);

  return {
    group,
    getActiveTags,
    update(newOptions, newSelectedSet) {
      if (newOptions) currentOptions = [...newOptions];
      if (newSelectedSet) selectedSet = newSelectedSet;
      populateOptionsList(currentOptions);
      updateTriggerLabel();
      onTagsChange?.();
    },
  };
}

// Function to create the changelog header section
function createHeaderSection({ pageConfig, feedUrl, latestRelease }) {
  const header = createTag('header', { class: 'changelog-header' });
  const titleHeading = createTag('h1', { class: 'spectrum-Heading spectrum-Heading--sizeXL spectrum-Heading--light changelog-title' });
  titleHeading.textContent = pageConfig?.title;
  header.append(titleHeading);

  if (pageConfig?.description) {
    const desc = createTag('p', { class: 'spectrum-Body spectrum-Body--sizeXL changelog-description' });
    desc.innerHTML = renderMarkdown(pageConfig.description);
    header.append(desc);
  }

  const quickLinks = createTag('div', { class: 'spectrum-Body spectrum-Body--sizeXL changelog-quick-links' });
  if (feedUrl) {
    const rssLink = createTag('a', {
      class: 'spectrum-Link changelog-quick-link changelog-rss-link',
      href: feedUrl,
      target: '_blank',
      rel: 'noopener noreferrer',
      'aria-label': 'Subscribe to RSS feed',
    });
    rssLink.innerHTML = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="20" height="20"><circle cx="6.18" cy="17.82" r="2.18" fill="#eb1000"></circle><path d="M4 4.44v2.83c7.03 0 12.73 5.7 12.73 12.73h2.83c0-8.59-6.97-15.56-15.56-15.56zm0 5.66v2.83c3.9 0 7.07 3.17 7.07 7.07h2.83c0-5.47-4.43-9.9-9.9-9.9z" fill="#eb1000"></path></svg> <span>Subscribe to RSS feed</span>';
    quickLinks.append(rssLink);
  }
  header.append(quickLinks);

  const subHeader = createTag('div', { class: 'spectrum-Body spectrum-Body--sizeS changelog-sub-header' });
  const latestInfo = createTag('span', { class: 'changelog-latest-info' });
  if (latestRelease && (latestRelease.version || latestRelease.title || latestRelease.date)) {
    const parts = [
      latestRelease.version ? `<strong>${latestRelease.version}</strong>` : (latestRelease.title ? `<strong>${latestRelease.title}</strong>` : ''),
      latestRelease.date,
    ].filter(Boolean);
    latestInfo.innerHTML = `Latest: ${parts.join(' · ')}`;
    subHeader.append(latestInfo);
    header.append(subHeader);
  }

  normalizeChangelogLinks(header);
  return header;
}

// Function to create the archive accordion section
function createArchiveSection({ configuredArchiveGroups, archiveGroupReleasesMap, archiveSectionLabel, archiveSectionDescription }) {
  const archiveSection = createTag('section', {
    class: 'changelog-archive-section',
    'aria-label': archiveSectionLabel,
  });

  const heading = createTag('h2', { class: 'spectrum-Heading spectrum-Heading--sizeL changelog-archive-title' });
  heading.textContent = archiveSectionLabel;
  archiveSection.append(heading);

  if (archiveSectionDescription) {
    const desc = createTag('p', { class: 'spectrum-Body spectrum-Body--sizeM changelog-archive-description' });
    desc.innerHTML = renderMarkdown(archiveSectionDescription);
    archiveSection.append(desc);
  }

  configuredArchiveGroups.forEach((groupDef) => {
    const groupData = archiveGroupReleasesMap.get(groupDef.id);
    if (!groupData || groupData.releasesList.length === 0) return;

    const accordion = createTag('div', { class: 'changelog-accordion changelog-archive-group' });
    accordion.id = `changelog-archive-${groupDef.id}`;

    const trigger = createTag('button', {
      type: 'button',
      class: 'changelog-accordion-trigger',
      'aria-expanded': 'false',
      'aria-controls': `changelog-archive-content-${groupDef.id}`,
    });

    const left = createTag('div', { class: 'changelog-accordion-left' });
    const title = createTag('span', { class: 'spectrum-Heading spectrum-Heading--sizeM changelog-accordion-title' });
    title.textContent = groupDef.label;

    const count = createTag('span', { class: 'spectrum-Body spectrum-Body--sizeS changelog-accordion-count' });
    count.textContent = `(${groupData.releasesList.length})`;
    left.append(title, count);

    const arrow = createTag('span', { class: 'changelog-accordion-arrow', 'aria-hidden': 'true' });
    arrow.innerHTML = getIconSvg('chevron');
    trigger.append(left, arrow);

    const content = createTag('div', {
      id: `changelog-archive-content-${groupDef.id}`,
      class: 'changelog-accordion-content',
      hidden: true,
    });

    const list = createTag('div', { class: 'changelog-archive-list' });
    groupData.releasesList.forEach((rel) => {
      const item = createTag('div', { class: 'changelog-archive-item' });
      const meta = createTag('div', { class: 'changelog-archive-meta' });

      if (rel.version || rel.title) {
        const vHead = createTag('h3', { class: 'spectrum-Heading spectrum-Heading--sizeS changelog-archive-version' });
        vHead.textContent = rel.version || rel.title;
        meta.append(vHead);
      }

      if (rel.date) {
        const dSpan = createTag('span', { class: 'spectrum-Body spectrum-Body--sizeS changelog-archive-date' });
        dSpan.textContent = rel.date;
        meta.append(dSpan);
      }

      if (rel.breaking) {
        const bBadge = createTag('span', { class: 'changelog-badge changelog-badge-breaking' });
        bBadge.textContent = 'Breaking';
        meta.append(bBadge);
      }

      const descDiv = createTag('div', { class: 'spectrum-Body spectrum-Body--sizeM changelog-archive-desc' });
      descDiv.innerHTML = renderMarkdown(rel.summary);

      item.append(meta, descDiv);
      list.append(item);
    });

    content.append(list);

    trigger.addEventListener('click', () => {
      const isExp = trigger.getAttribute('aria-expanded') === 'true';
      trigger.setAttribute('aria-expanded', String(!isExp));
      content.hidden = isExp;
    });

    accordion.append(trigger, content);
    archiveSection.append(accordion);
  });

  archiveSection.querySelectorAll('pre').forEach((pre) => {
    decoratePreformattedCode(pre);
  });
  decorateInlineCodes(archiveSection);
  normalizeChangelogLinks(archiveSection);

  return archiveSection;
}

// Function to render a single release card
function renderReleaseCard({
  releaseItem,
  releaseIndex,
  yearKey,
  releaseKindsMap,
  availableTypes,
  authoredTypeLabels,
  modulesMap,
  hasAnyTypesInChanges = true,
  getInlineAlertVariant = null,
}) {
  const cardId = releaseItem.id
    || (releaseItem.version
      ? releaseItem.version.replace(/\./g, '-')
      : (releaseItem.rawDate ? `docs-${releaseItem.rawDate}` : `release-${yearKey || 'entry'}-${releaseIndex + 1}`));
  const releaseCard = createTag('article', { class: 'changelog-release-card', id: cardId });

  const releaseHeading = [releaseItem.version, releaseItem.title].filter(Boolean).join(' · ');
  const releaseHeadingHtml = formatMarkdownProse(releaseHeading);

  let badgeHtml = '';
  if (releaseItem.isLatest) {
    badgeHtml = '<span class="changelog-badge changelog-badge-latest">Latest</span>';
  } else if (releaseItem.kind && releaseItem.kind !== 'sdk') {
    const kindLabel = releaseKindsMap[releaseItem.kind] || releaseItem.kind;
    badgeHtml = `<span class="changelog-badge">${kindLabel}</span>`;
  }

  const summaryHtml = releaseItem.summary
    ? `<div class="spectrum-Body spectrum-Body--sizeM changelog-release-summary">${renderMarkdown(releaseItem.summary)}</div>`
    : '';

  let changesHtml = '';
  if (releaseItem.changes.length === 0) {
    if (!releaseItem.summary) {
      changesHtml = `
        <div class="changelog-change-row">
          <div class="changelog-change-content">
            <div class="spectrum-Body spectrum-Body--sizeM changelog-change-description">Maintenance release.</div>
          </div>
        </div>
      `;
    }
  } else {
    changesHtml = releaseItem.changes.map((changeItem) => {
      const typeClassList = changeItem.types
        .map((typeKey) => `type-${typeKey.replace(/[^a-z0-9_-]/g, '-')}`)
        .join(' ');
      const typesHtml = changeItem.types.map((typeKey) => {
        const typeDefinition = availableTypes.find((item) => item.key === typeKey);
        const defaultType = ALL_TYPES.find((item) => item.key === typeKey);
        const iconType = typeDefinition?.icon || typeKey;
        const typeLabel = typeDefinition?.label || formatTypeLabel(typeKey, authoredTypeLabels.get(typeKey));
        const variant = defaultType?.variant || 'neutral';
        const iconColor = defaultType
          ? resolveColorHex(defaultType.color)
          : resolveColorHex(typeDefinition?.color, COLOR_HEX_MAP.grey);
        const safeTypeClass = typeKey.replace(/[^a-z0-9_-]/g, '-');
        return `
          <div class="spectrum-Body spectrum-Body--sizeS spectrum-Body-strong changelog-change-type changelog-badge--${variant} type-${safeTypeClass}">
            ${getIconSvg(iconType, iconColor)}<span>${escapeHtml(typeLabel)}</span>
          </div>
        `;
      }).join('');

      const moduleLabels = (changeItem.modules || []).map((mId) => modulesMap[mId] || mId).filter(Boolean);
      const moduleHtml = moduleLabels.length > 0
        ? `<div class="spectrum-Detail spectrum-Detail--sizeS changelog-change-module">${renderMarkdown(moduleLabels.join(', '))}</div>`
        : '';

      const openBadgeHtml = changeItem.open ? '<span class="changelog-badge changelog-badge-open">Still open</span>' : '';
      const alertType = ALL_TYPES.find((t) => changeItem.types.includes(t.key))
        || { alertVariant: 'neutral' };
      const inlineAlertVariant = getInlineAlertVariant
        ? getInlineAlertVariant({ contains: (cls) => cls === alertType.alertVariant })
        : { class: `spectrum-InLineAlert--${alertType.alertVariant}`, icon: '' };

      const actionHtml = changeItem.action ? `
        <div class="inlinealert-wrapper">
          <div class="changelog-what-to-do spectrum-InLineAlert ${inlineAlertVariant.class}" role="note">
            ${inlineAlertVariant.icon}
            <div class="spectrum-InLineAlert-header">What to do</div>
            <div class="spectrum-InLineAlert-content">${renderMarkdown(changeItem.action)}</div>
          </div>
        </div>
      ` : '';

      let listHtml = '';
      if (changeItem.list) {
        const items = Array.isArray(changeItem.list)
          ? changeItem.list
          : String(changeItem.list).split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
        if (items.length > 0) {
          const listItemsHtml = items
            .map((item) => `<li>${formatMarkdownProse(String(item).replace(/^[-*•]\s*/, '').trim())}</li>`)
            .join('');
          listHtml = `<ul class="changelog-markdown-list">${listItemsHtml}</ul>`;
        }
      }

      let codeHtml = '';
      if (changeItem.code) {
        const lang = (changeItem.language || 'js').toLowerCase();
        const codeText = String(changeItem.code).replace(/^\r?\n+|\r?\n+$/g, '');
        codeHtml = `<pre class="changelog-code-block language-${lang}"><code class="language-${lang}">${escapeHtml(codeText)}</code></pre>`;
      }

      const typeColHtml = (hasAnyTypesInChanges || moduleHtml)
        ? `
          <div class="changelog-change-type-col">
            ${typesHtml ? `<div class="changelog-change-types">${typesHtml}</div>` : ''}
            ${moduleHtml}
          </div>
        `
        : '';

      return `
        <div class="changelog-change-row ${typeClassList}">
          ${typeColHtml}
          <div class="changelog-change-content">
            <div class="spectrum-Body spectrum-Body--sizeM changelog-change-description">
              ${renderMarkdown(changeItem.text)}
              ${listHtml}
              ${codeHtml}
              ${openBadgeHtml}
            </div>
            ${actionHtml}
          </div>
        </div>
      `;
    }).join('');
  }

  const dateHtml = releaseItem.date
    ? `<time class="spectrum-Body spectrum-Body--sizeS changelog-release-date" datetime="${releaseItem.rawDate}">${releaseItem.date}</time>`
    : '';

  releaseCard.innerHTML = `
    <div class="changelog-release-meta">
      <h3 class="spectrum-Heading spectrum-Heading--sizeS changelog-release-version">${releaseHeadingHtml}</h3>
      ${dateHtml}
      ${badgeHtml}
    </div>
    <div class="changelog-release-changes">${summaryHtml}${changesHtml}</div>
  `;

  return releaseCard;
}

// Main decorate function to build the changelog component
export default async function decorate(block) {
  const metadataAttr = block.getAttribute('data-metadata');
  const contentAttr = block.getAttribute('data-content');
  const resolveUrl = (path) => {
    if (!path) return null;
    try {
      return getResourceUrl(path) || path;
    } catch {
      return path;
    }
  };
  const metadataAbsoluteSrc = metadataAttr && resolveUrl(metadataAttr);
  const contentaAbsoluteSrc = contentAttr && resolveUrl(contentAttr);

  // 1. Fetch metadata/settings YAML first
  let parsedReleasesMetadata = null;
  if (metadataAbsoluteSrc) {
    parsedReleasesMetadata = await fetchAndParseResource(metadataAbsoluteSrc);
  }

  // 2. Then fetch content/releases data YAML
  let parsedReleasesDocument = null;
  if (contentaAbsoluteSrc) {
    parsedReleasesDocument = await fetchAndParseResource(contentaAbsoluteSrc);
  }

  // Normalize parsed settings/metadata
  if (parsedReleasesMetadata) {
    parsedReleasesMetadata = parsedReleasesMetadata.settings || parsedReleasesMetadata.metadata || parsedReleasesMetadata;
  } else {
    parsedReleasesMetadata = {};
  }

  // Normalize parsed data/content
  if (parsedReleasesDocument) {
    if (Array.isArray(parsedReleasesDocument)) {
      parsedReleasesDocument = { releases: parsedReleasesDocument };
    } else if (parsedReleasesDocument.data) {
      parsedReleasesDocument = Array.isArray(parsedReleasesDocument.data)
        ? { releases: parsedReleasesDocument.data, modules: parsedReleasesDocument.modules || {} }
        : parsedReleasesDocument.data;
    }
  }

  if (!parsedReleasesDocument || (!parsedReleasesDocument.releases && !Array.isArray(parsedReleasesDocument))) {
    block.innerHTML = '<div class="changelog-empty-state"><p class="spectrum-Body spectrum-Body--sizeL changelog-empty-title">Unable to load changelog data.</p></div>';
    return;
  }
  const modulesMap = parsedReleasesDocument?.modules || {};
  const releaseKindsMap = parsedReleasesMetadata?.kinds || {};
  const archiveConfig = parsedReleasesMetadata?.archive;
  const isArchiveEnabled = Boolean(archiveConfig?.enabled);
  const configuredArchiveGroups = Array.isArray(archiveConfig?.groups) ? archiveConfig.groups : [];
  const archiveSectionLabel = archiveConfig?.label || '';
  const archiveSectionDescription = archiveConfig?.description || '';

  const archiveGroupReleasesMap = new Map();
  configuredArchiveGroups.forEach((groupDef) => {
    archiveGroupReleasesMap.set(groupDef.id, { groupDefinition: groupDef, releasesList: [] });
  });

  let totalArchivedReleasesCount = 0;
  const rawReleasesList = Array.isArray(parsedReleasesDocument?.releases) ? parsedReleasesDocument.releases : [];
  const pageConfig = parsedReleasesMetadata?.page;
  const feedUrl = parsedReleasesDocument?.rssfeed

  block.innerHTML = '';

  const releases = [];
  const authoredTypeLabels = new Map();

  rawReleasesList.forEach((releaseItem) => {
    const { year, monthName, displayDate, rawDate } = parseDate(releaseItem.date);
    const matchingArchiveGroup = isArchiveEnabled ? findMatchingArchiveGroup(releaseItem, configuredArchiveGroups) : null;

    if (matchingArchiveGroup && archiveGroupReleasesMap.has(matchingArchiveGroup.id)) {
      archiveGroupReleasesMap.get(matchingArchiveGroup.id).releasesList.push({
        version: releaseItem.version ? `v${String(releaseItem.version).replace(/^v/i, '')}` : '',
        date: displayDate || releaseItem.date,
        summary: releaseItem.summary || '',
        title: releaseItem.title || '',
        breaking: Boolean(releaseItem.breaking),
        rawDate,
      });
      totalArchivedReleasesCount += 1;
      return;
    }

    const isLatestRelease = releases.length === 0;
    const rawChanges = Array.isArray(releaseItem.changes) && releaseItem.changes.length > 0
      ? releaseItem.changes
      : (releaseItem.text
        ? [{ text: releaseItem.text }]
        : (releaseItem.summary
          ? []
          : [{ text: 'Maintenance release.', types: [] }]
        )
      );

    const releaseChanges = rawChanges.map((changeItem) => {
      const itemObj = typeof changeItem === 'string' ? { text: changeItem } : (changeItem || {});
      const changeTypes = parseChangeTypes(itemObj.type || '');
      changeTypes.forEach((rawToken) => {
        const normalizedKey = normalizeTypeKey(rawToken);
        if (normalizedKey && !authoredTypeLabels.has(normalizedKey)) {
          authoredTypeLabels.set(normalizedKey, rawToken);
        }
      });

      return {
        types: changeTypes,
        heading: itemObj.heading || '',
        modules: Array.isArray(itemObj.modules) ? itemObj.modules : (itemObj.modules ? [itemObj.modules] : []),
        text: itemObj.text || '',
        list: itemObj.list || '',
        action: itemObj.action || '',
        code: itemObj.code || '',
        language: itemObj.language || itemObj.lang || 'js',
        open: Boolean(itemObj.open),
      };
    });

    releases.push({
      version: releaseItem.version || '',
      date: displayDate,
      rawDate,
      year,
      monthName,
      kind: releaseItem.kind || '',
      title: releaseItem.title || '',
      summary: releaseItem.summary || '',
      isLatest: isLatestRelease,
      changes: releaseChanges,
    });
  });

  // Load inlinealert block CSS and variant helper only when at least one change includes an action callout
  let getInlineAlertVariant = null;
  const hasInlineAlerts = releases.some((rel) => rel.changes.some((item) => Boolean(item.action)));
  if (hasInlineAlerts) {
    const [, inlineAlertMod] = await Promise.all([
      new Promise((resolve) => {
        loadCSS(`${window.hlx?.codeBasePath || '/hlx_statics'}/blocks/inlinealert/inlinealert.css`, resolve);
      }),
      import('../inlinealert/inlinealert.js'),
    ]);
    getInlineAlertVariant = inlineAlertMod.getVariant;
  }

  // Assign stable, unique anchor IDs across all non-archived releases before filtering
  const slugifyAnchorPart = (value) => String(value || '')
    .trim()
    .toLowerCase()
    .replace(/\./g, '-')
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');

  const releaseBaseIds = releases.map((rel, idx) => {
    if (rel.version) {
      return slugifyAnchorPart(rel.version) || `release-${idx + 1}`;
    }
    if (rel.rawDate) {
      return `docs-${slugifyAnchorPart(rel.rawDate)}`;
    }
    if (rel.title) {
      return `release-${slugifyAnchorPart(rel.title) || idx + 1}`;
    }
    return `release-${rel.year || 'entry'}-${idx + 1}`;
  });

  const baseIdCounts = new Map();
  releaseBaseIds.forEach((baseId) => {
    baseIdCounts.set(baseId, (baseIdCounts.get(baseId) || 0) + 1);
  });

  const usedReleaseIds = new Set(['filters']);
  releases.forEach((rel, idx) => {
    const baseId = releaseBaseIds[idx];
    let candidate = baseId;

    if ((baseIdCounts.get(baseId) || 0) > 1 || usedReleaseIds.has(baseId)) {
      const disambiguators = (rel.version ? [rel.kind, rel.title, rel.rawDate] : [rel.kind, rel.title])
        .map(slugifyAnchorPart)
        .filter(Boolean);
      if (disambiguators.length > 0) {
        candidate = `${baseId}-${disambiguators.join('-')}`;
      }
    }

    if (usedReleaseIds.has(candidate)) {
      let suffix = 2;
      while (usedReleaseIds.has(`${candidate}-${suffix}`)) {
        suffix += 1;
      }
      candidate = `${candidate}-${suffix}`;
    }

    usedReleaseIds.add(candidate);
    rel.id = candidate;
  });

  const hasMetadataAttribute = Boolean(metadataAttr && metadataAttr.trim());
  const isFiltersDisabled = !hasMetadataAttribute || parsedReleasesMetadata?.filters === false;
  const hasConfiguredFilters = Array.isArray(parsedReleasesMetadata?.filters);
  const configuredFilters = hasConfiguredFilters ? parsedReleasesMetadata.filters : null;

  const isFilterConfigured = (filterId) => {
    if (isFiltersDisabled) return false;
    if (!hasConfiguredFilters) return true;
    const filterDef = configuredFilters.find((f) => f.id === filterId);
    if (!filterDef) {
      if (filterId === 'year' || filterId === 'month') return true;
      return false;
    }
    return filterDef.enabled !== false;
  };

  const hasAnyTypesInChanges = releases.some((r) => r.changes.some((c) => c.types && c.types.length > 0));

  const typeFilterMetadata = (parsedReleasesMetadata?.filters || []).find((f) => f.id === 'type');
  const configuredTypesMap = { ...(parsedReleasesMetadata?.types || {}) };
  const defaultTypesByKey = new Map(ALL_TYPES.map((t) => [t.key, t]));

  const availableTypes = [];
  const addedTypeKeys = new Set();

  if (Array.isArray(typeFilterMetadata?.options) && typeFilterMetadata.options.length > 0) {
    typeFilterMetadata.options.forEach((opt) => {
      const typeKey = normalizeTypeKey(opt.id);
      if (!typeKey || addedTypeKeys.has(typeKey)) return;

      const defType = defaultTypesByKey.get(typeKey);
      availableTypes.push({
        key: typeKey,
        label: opt.label || defType?.label || formatTypeLabel(typeKey, opt.id),
        icon: opt.icon || defType?.icon || typeKey,
        color: opt.color || defType?.color || '',
      });
      addedTypeKeys.add(typeKey);
    });
  } else if (hasAnyTypesInChanges) {
    authoredTypeLabels.forEach((rawToken, typeKey) => {
      const def = defaultTypesByKey.get(typeKey);
      const configured = configuredTypesMap[typeKey];
      availableTypes.push({
        key: typeKey,
        label: configured?.label || def?.label || formatTypeLabel(typeKey, rawToken),
        icon: configured?.icon || def?.icon || typeKey,
        color: configured?.color || def?.color || '',
      });
    });
  }

  const moduleFilterMetadata = (parsedReleasesMetadata?.filters || []).find((f) => f.id === 'module');
  const yearFilterMetadata = (parsedReleasesMetadata?.filters || []).find((f) => f.id === 'year');
  const monthFilterMetadata = (parsedReleasesMetadata?.filters || []).find((f) => f.id === 'month');

  const moduleLabel = moduleFilterMetadata?.label || 'Module';
  const moduleAllLabel = moduleFilterMetadata?.allLabel || 'All modules';
  const yearLabel = yearFilterMetadata?.label || 'Year';
  const yearAllLabel = yearFilterMetadata?.allLabel || 'All years';
  const monthLabel = monthFilterMetadata?.label || 'Month';
  const monthAllLabel = monthFilterMetadata?.allLabel || 'All months';
  const typeLabel = typeFilterMetadata?.label || 'Type of change';
  const typeAllLabel = typeFilterMetadata?.allLabel || 'All types';

  const hasModulesInYaml = Object.keys(modulesMap).length > 0
    || releases.some((r) => r.changes.some((c) => c.modules && c.modules.length > 0));

  let moduleOptions = [];
  if (hasModulesInYaml) {
    if (Array.isArray(moduleFilterMetadata?.options) && moduleFilterMetadata.options.length > 0) {
      moduleOptions = moduleFilterMetadata.options.map((opt) => ({
        value: opt.id,
        text: opt.label || modulesMap[opt.id] || opt.id,
      }));
    } else if (Object.keys(modulesMap).length > 0) {
      moduleOptions = Object.entries(modulesMap).map(([id, label]) => ({ value: id, text: label }));
    } else {
      const uniqueModuleIds = Array.from(new Set(releases.flatMap((r) => r.changes.flatMap((c) => c.modules)))).filter(Boolean);
      moduleOptions = uniqueModuleIds.map((id) => ({ value: id, text: id }));
    }
  }

  const showModuleFilter = hasMetadataAttribute && isFilterConfigured('module') && hasModulesInYaml && moduleOptions.length > 0;

  const contentYears = Array.from(new Set(releases.map((r) => r.year).filter((y) => y && !isNaN(Number(y)))))
    .sort((a, b) => Number(b) - Number(a));

  const showYearFilter = !isFiltersDisabled;
  const showMonthFilter = !isFiltersDisabled;
  const showTypeFilter = isFilterConfigured('type') !== false && availableTypes.length > 0 && hasAnyTypesInChanges;

  const yearOptions = contentYears.length > 0
    ? contentYears.map(String)
    : [String(new Date().getFullYear())];

  const latestRelease = releases[0] || null;
  const filterState = {
    modules: new Set(),
    years: new Set(),
    months: new Set(),
    types: new Set(),
  };

  function getMonthOptions() {
    if (!showMonthFilter) return [];
    return MONTH_NAMES.map((m) => ({ value: m, text: m }));
  }

  // URL state management
  function parseFilterUrlParam(paramVal, allValues) {
    if (!paramVal || paramVal === 'all') return new Set(allValues);
    if (paramVal === 'none') return new Set();
    const valid = new Set(allValues);
    return new Set(paramVal.split(',').map((v) => v.trim()).filter((v) => valid.has(v)));
  }

  function readFromUrl() {
    const params = new URLSearchParams(window.location.search);
    if (showYearFilter) filterState.years = parseFilterUrlParam(params.get('year'), yearOptions);
    if (showMonthFilter) filterState.months = parseFilterUrlParam(params.get('month'), getMonthOptions().map((o) => o.value));
    if (showModuleFilter) filterState.modules = parseFilterUrlParam(params.get('module'), moduleOptions.map((o) => o.value));
    if (showTypeFilter && params.get('type')) {
      filterState.types = parseFilterUrlParam(params.get('type'), availableTypes.map((t) => t.key));
    }
  }

  function writeToUrl() {
    const params = new URLSearchParams(window.location.search);
    const syncParam = (key, enabled, set, total) => {
      if (enabled && set.size > 0 && set.size < total) {
        params.set(key, Array.from(set).join(','));
      } else {
        params.delete(key);
      }
    };
    syncParam('module', showModuleFilter, filterState.modules, moduleOptions.length);
    syncParam('year', showYearFilter, filterState.years, yearOptions.length);
    syncParam('month', showMonthFilter, filterState.months, getMonthOptions().length);
    if (showTypeFilter && filterState.types.size > 0) {
      params.set('type', Array.from(filterState.types).join(','));
    } else {
      params.delete('type');
    }
    const qs = params.toString();
    window.history.replaceState({}, '', `${window.location.pathname}${qs ? `?${qs}` : ''}${window.location.hash}`);
  }

  readFromUrl();

  const container = createTag('div', { class: 'changelog-container' });

  // 1. Header Section
  const headerSection = createHeaderSection({ pageConfig, feedUrl, latestRelease });

  // 2. Filter Card
  const filterCard = createTag('section', { id: 'filters', class: 'changelog-filter-card', 'aria-label': 'Changelog filters' });

  const filterCardHeader = createTag('div', { class: 'changelog-filter-card-header' });
  const filterCardTitle = createTag('div', { class: 'changelog-filters-header-title' });
  filterCardTitle.innerHTML = `${getIconSvg('filter')} <span>Filters</span>`;

  const summaryRow = createTag('div', { class: 'changelog-filter-summary-row' });
  const summaryText = createTag('span', { class: 'spectrum-Body spectrum-Body--sizeS changelog-filter-summary-text', 'aria-live': 'polite' });
  const clearFiltersButton = createTag('button', { type: 'button', class: 'spectrum-Link changelog-clear-link' });
  clearFiltersButton.textContent = 'Clear filters';
  clearFiltersButton.addEventListener('click', clearAllFilters);
  summaryRow.append(summaryText, clearFiltersButton);

  filterCardHeader.append(filterCardTitle, summaryRow);
  filterCard.append(filterCardHeader);

  const dropdownRow = createTag('div', { class: 'changelog-filter-row-dropdowns' });
  const activeTagsContainer = createTag('div', {
    class: 'changelog-tag-group',
    role: 'list',
    'aria-label': 'Selected filters',
    hidden: true,
  });
  const pillRows = [];

  let moduleMultiSelect = null;
  let yearMultiSelect = null;
  let monthMultiSelect = null;

  function renderActiveTags() {
    activeTagsContainer.innerHTML = '';
    const allTags = [
      ...(moduleMultiSelect ? moduleMultiSelect.getActiveTags() : []),
      ...(yearMultiSelect ? yearMultiSelect.getActiveTags() : []),
      ...(monthMultiSelect ? monthMultiSelect.getActiveTags() : []),
    ];

    if (allTags.length === 0) {
      activeTagsContainer.hidden = true;
      return;
    }

    activeTagsContainer.hidden = false;
    allTags.forEach((tagItem, idx) => {
      const tag = createTag('div', {
        class: 'changelog-tag',
        role: 'listitem',
        'data-filter': tagItem.filterId,
        'data-value': tagItem.value,
      });

      const prefixSpan = createTag('span', { class: 'changelog-tag-prefix' });
      prefixSpan.textContent = `${tagItem.filterLabel}:`;

      const tagLabel = createTag('span', { class: 'changelog-tag-label' });
      tagLabel.textContent = tagItem.text;

      const removeBtn = createTag('button', {
        type: 'button',
        class: 'changelog-tag-remove',
        'aria-label': `Remove ${tagItem.filterLabel} ${tagItem.text}`,
      });
      removeBtn.innerHTML = getIconSvg('close');
      removeBtn.addEventListener('click', () => {
        tagItem.remove();
        const remainingButtons = activeTagsContainer.querySelectorAll('.changelog-tag-remove');
        if (remainingButtons.length > 0) {
          const targetIdx = Math.min(idx, remainingButtons.length - 1);
          remainingButtons[targetIdx].focus();
        } else {
          tagItem.focusTrigger();
        }
      });

      tag.append(prefixSpan, tagLabel, removeBtn);
      activeTagsContainer.append(tag);
    });
  }

  if (showModuleFilter) {
    moduleMultiSelect = createMultiSelectDropdown({
      id: 'changelog-filter-module',
      labelText: moduleLabel,
      labelIcon: 'layers',
      allLabel: moduleAllLabel,
      options: moduleOptions,
      selectedSet: filterState.modules,
      entityName: 'modules',
      onChange: () => {
        writeToUrl();
        applyFilters();
      },
      onTagsChange: renderActiveTags,
    });
    dropdownRow.append(moduleMultiSelect.group);
  }

  if (showYearFilter) {
    yearMultiSelect = createMultiSelectDropdown({
      id: 'changelog-filter-year',
      labelText: yearLabel,
      labelIcon: 'calendar',
      allLabel: yearAllLabel,
      options: yearOptions.map((y) => ({ value: y, text: y })),
      selectedSet: filterState.years,
      entityName: 'years',
      onChange: () => {
        updateMonthControlOptions();
        writeToUrl();
        applyFilters();
      },
      onTagsChange: renderActiveTags,
    });
    dropdownRow.append(yearMultiSelect.group);
  }

  if (showMonthFilter) {
    monthMultiSelect = createMultiSelectDropdown({
      id: 'changelog-filter-month',
      labelText: monthLabel,
      labelIcon: 'calendar',
      allLabel: monthAllLabel,
      options: getMonthOptions(),
      selectedSet: filterState.months,
      entityName: 'months',
      onChange: () => {
        writeToUrl();
        applyFilters();
      },
      onTagsChange: renderActiveTags,
    });
    dropdownRow.append(monthMultiSelect.group);
  }

  let typePillsContainer = null;
  if (showTypeFilter) {
    const typeRow = createTag('div', { class: 'changelog-filter-row-types' });
    typeRow.innerHTML = `<div class="spectrum-FieldLabel spectrum-FieldLabel--sizeM changelog-filter-label"><span class="changelog-filter-label-icon" aria-hidden="true">${getIconSvg('tag')}</span><span class="changelog-filter-label-text">${escapeHtml(typeLabel)}</span></div>`;
    typePillsContainer = createTag('div', { class: 'changelog-filter-pills', role: 'group', 'aria-label': 'Filter by change type' });
    typeRow.append(typePillsContainer);
    pillRows.push(typeRow);
  }

  if (dropdownRow.children.length > 0) {
    filterCard.append(dropdownRow, activeTagsContainer);
    renderActiveTags();
  }
  pillRows.forEach((pillRow) => filterCard.append(pillRow));

  // 3. Dynamic Archive section
  const archiveSection = (isArchiveEnabled && totalArchivedReleasesCount > 0)
    ? createArchiveSection({ configuredArchiveGroups, archiveGroupReleasesMap, archiveSectionLabel, archiveSectionDescription })
    : null;

  const resultsContainer = createTag('div', { class: 'changelog-results', role: 'region', 'aria-live': 'polite' });

  function updateMonthControlOptions() {
    if (monthMultiSelect) {
      monthMultiSelect.update(getMonthOptions());
    }
  }

  function matchesYear(releaseItem) {
    if (!showYearFilter || yearOptions.length === 0 || filterState.years.size === 0 || filterState.years.size === yearOptions.length) return true;
    return filterState.years.has(releaseItem.year);
  }

  function matchesMonth(releaseItem) {
    if (!showMonthFilter) return true;
    const currentOpts = getMonthOptions();
    if (currentOpts.length === 0 || filterState.months.size === 0 || filterState.months.size === currentOpts.length) return true;
    return filterState.months.has(releaseItem.monthName);
  }

  // Filtering & Rendering logic
  function getFilteredData() {
    const isAllModules = !showModuleFilter || moduleOptions.length === 0 || filterState.modules.size === 0 || filterState.modules.size === moduleOptions.length;
    const isAllTypes = !showTypeFilter || filterState.types.size === 0;

    let totalMatchingChanges = 0;
    const changeTypeCounts = {};
    availableTypes.forEach((t) => { changeTypeCounts[t.key] = 0; });

    const matchingReleases = [];

    releases.forEach((releaseItem) => {
      if (!matchesYear(releaseItem) || !matchesMonth(releaseItem)) return;

      const matchingChanges = releaseItem.changes.filter((changeItem) => {
        const modMatch = isAllModules
          || (filterState.modules.size > 0 && changeItem.modules.some((m) => filterState.modules.has(m)));
        if (!modMatch) return false;

        changeItem.types.forEach((tk) => {
          if (changeTypeCounts[tk] !== undefined) changeTypeCounts[tk] += 1;
        });

        return isAllTypes || changeItem.types.some((tk) => filterState.types.has(tk));
      });

      if (matchingChanges.length > 0 || (releaseItem.changes.length === 0 && isAllModules && isAllTypes)) {
        totalMatchingChanges += matchingChanges.length;
        matchingReleases.push({
          ...releaseItem,
          changes: matchingChanges,
        });
      }
    });

    return { matchingReleases, totalMatchingChanges, changeTypeCounts };
  }

  function renderPills(changeTypeCounts, totalMatchingChanges) {
    if (!typePillsContainer) return;

    // Build toggle buttons once and update attributes/counts in-place so keyboard focus stays intact
    if (typePillsContainer.children.length === 0) {
      const allPill = createTag('button', {
        type: 'button',
        class: 'changelog-pill changelog-toggle-button changelog-pill-all',
        'aria-pressed': 'false',
      });
      allPill.innerHTML = `<span>${escapeHtml(typeAllLabel)}</span> <span class="changelog-pill-count">0</span>`;
      allPill.addEventListener('click', () => {
        filterState.types.clear();
        writeToUrl();
        applyFilters();
      });
      typePillsContainer.append(allPill);

      availableTypes.forEach((typeDef) => {
        const safeKey = typeDef.key.replace(/[^a-z0-9_-]/g, '-');
        const typePill = createTag('button', {
          type: 'button',
          class: `changelog-pill changelog-toggle-button type-pill-${safeKey}`,
          'aria-pressed': 'false',
          'data-type': typeDef.key,
        });

        const color = resolveColorHex(typeDef.color, '#505050');
        typePill.innerHTML = `${getIconSvg(typeDef.icon, color)} <span>${escapeHtml(typeDef.label)}</span> <span class="changelog-pill-count">0</span>`;

        typePill.addEventListener('click', () => {
          if (filterState.types.has(typeDef.key)) {
            filterState.types.delete(typeDef.key);
          } else {
            filterState.types.add(typeDef.key);
          }
          writeToUrl();
          applyFilters();
        });
        typePillsContainer.append(typePill);
      });
    }

    const isAllSelected = filterState.types.size === 0;
    const allPill = typePillsContainer.querySelector('.changelog-pill-all');
    if (allPill) {
      allPill.setAttribute('aria-pressed', isAllSelected ? 'true' : 'false');
      allPill.classList.toggle('is-selected', isAllSelected);
      const countEl = allPill.querySelector('.changelog-pill-count');
      if (countEl) countEl.textContent = String(totalMatchingChanges);
    }

    availableTypes.forEach((typeDef) => {
      const isSelected = filterState.types.has(typeDef.key);
      const typePill = Array.from(typePillsContainer.children)
        .find((el) => !el.classList.contains('changelog-pill-all') && el.getAttribute('data-type') === typeDef.key);
      if (!typePill) return;
      typePill.setAttribute('aria-pressed', isSelected ? 'true' : 'false');
      typePill.classList.toggle('is-selected', isSelected);
      const countEl = typePill.querySelector('.changelog-pill-count');
      if (countEl) countEl.textContent = String(changeTypeCounts[typeDef.key] || 0);
    });
  }

  function renderReleasesList(matchingReleases) {
    resultsContainer.innerHTML = '';
    if (matchingReleases.length === 0) {
      resultsContainer.innerHTML = `
        <div class="changelog-empty-state">
          <p class="spectrum-Body spectrum-Body--sizeL changelog-empty-title">No changes match the selected filters.</p>
          <button type="button" class="spectrum-Button spectrum-Button--secondary spectrum-Button--sizeM changelog-empty-clear">
            <span class="spectrum-Button-label">Clear filters</span>
          </button>
        </div>
      `;
      const clearBtn = resultsContainer.querySelector('button');
      if (clearBtn) clearBtn.addEventListener('click', clearAllFilters);
      return;
    }

    const releasesByYear = new Map();
    matchingReleases.forEach((rel) => {
      const yearKey = rel.year || '';
      if (!releasesByYear.has(yearKey)) releasesByYear.set(yearKey, []);
      releasesByYear.get(yearKey).push(rel);
    });

    const isMultiYear = releasesByYear.size > 1 || Array.from(releasesByYear.keys())[0] !== '';

    releasesByYear.forEach((yearReleases, yearKey) => {
      const yearSection = createTag('section', {
        class: 'changelog-year-section',
        'aria-label': yearKey ? `Releases in ${yearKey}` : 'Releases',
      });

      if (isMultiYear && yearKey) {
        const yearHeading = createTag('h2', {
          id: `year-${yearKey}`,
          class: 'spectrum-Heading spectrum-Heading--sizeXL changelog-year-heading',
        });
        yearHeading.textContent = yearKey;
        yearSection.append(yearHeading);
      }

      const tableHeader = createTag('div', { class: 'changelog-table-header', role: 'row', 'aria-hidden': 'true' });
      const versionHeader = createTag('div', { class: 'changelog-header-col changelog-header-col-version' });
      versionHeader.textContent = 'Version';

      const changesWrapper = createTag('div', { class: 'changelog-header-changes' });
      if (hasAnyTypesInChanges) {
        const typeHeader = createTag('div', { class: 'changelog-header-col changelog-header-col-type' });
        typeHeader.textContent = 'Type of change';
        changesWrapper.append(typeHeader);
      }

      const descHeader = createTag('div', { class: 'changelog-header-col changelog-header-col-desc' });
      descHeader.textContent = 'Description';

      changesWrapper.append(descHeader);
      tableHeader.append(versionHeader, changesWrapper);
      yearSection.append(tableHeader);

      const releaseList = createTag('div', { class: 'changelog-release-list' });

      yearReleases.forEach((releaseItem, releaseIndex) => {
        const releaseCard = renderReleaseCard({
          releaseItem,
          releaseIndex,
          yearKey,
          releaseKindsMap,
          availableTypes,
          authoredTypeLabels,
          modulesMap,
          hasAnyTypesInChanges,
          getInlineAlertVariant,
        });
        releaseList.appendChild(releaseCard);
      });

      yearSection.appendChild(releaseList);
      resultsContainer.appendChild(yearSection);
    });

    resultsContainer.querySelectorAll('pre').forEach((pre) => {
      decoratePreformattedCode(pre);
    });
    decorateInlineCodes(resultsContainer);
    normalizeChangelogLinks(resultsContainer);
  }

  function updateSummary(totalMatchingChanges, matchingReleasesCount) {
    const isAllModules = !showModuleFilter || moduleOptions.length === 0 || filterState.modules.size === 0 || filterState.modules.size === moduleOptions.length;
    const isAllYears = !showYearFilter || yearOptions.length === 0 || filterState.years.size === 0 || filterState.years.size === yearOptions.length;
    const currentMonthOptions = getMonthOptions();
    const isAllMonths = !showMonthFilter || currentMonthOptions.length === 0 || filterState.months.size === 0 || filterState.months.size === currentMonthOptions.length;
    const isAllTypes = !showTypeFilter || filterState.types.size === 0;

    const isFiltered = !isAllModules || !isAllYears || !isAllMonths || !isAllTypes;

    const changesText = `${totalMatchingChanges} ${totalMatchingChanges === 1 ? 'change' : 'changes'}`;
    const releasesText = `${matchingReleasesCount} ${matchingReleasesCount === 1 ? 'release' : 'releases'}`;
    const olderHtml = isArchiveEnabled && totalArchivedReleasesCount > 0
      ? `<span class="changelog-summary-divider" aria-hidden="true"></span><span class="changelog-summary-stat">${totalArchivedReleasesCount} ${archiveSectionLabel.toLowerCase()}</span>`
      : '';

    summaryText.innerHTML = `<span class="changelog-summary-results-text">Results: <strong>${changesText}</strong></span><span class="changelog-summary-divider" aria-hidden="true"></span><span class="changelog-summary-stat">${releasesText}</span>${olderHtml}`;
    if (clearFiltersButton) {
      clearFiltersButton.hidden = !isFiltered;
    }
  }

  function clearAllFilters() {
    filterState.modules.clear();
    moduleOptions.forEach((opt) => filterState.modules.add(opt.value));

    filterState.years.clear();
    yearOptions.forEach((yr) => filterState.years.add(yr));

    filterState.months.clear();
    getMonthOptions().forEach((opt) => filterState.months.add(opt.value));

    filterState.types.clear();

    if (moduleMultiSelect) moduleMultiSelect.update();
    if (yearMultiSelect) yearMultiSelect.update();
    updateMonthControlOptions();
    if (monthMultiSelect) monthMultiSelect.update();

    writeToUrl();
    applyFilters();
  }

  function applyFilters() {
    const { matchingReleases, totalMatchingChanges, changeTypeCounts } = getFilteredData();
    renderPills(changeTypeCounts, totalMatchingChanges);
    renderReleasesList(matchingReleases);
    updateSummary(totalMatchingChanges, matchingReleases.length);
  }

  applyFilters();

  const hasAnyVisibleFilters = hasMetadataAttribute && (showModuleFilter || showYearFilter || showMonthFilter || showTypeFilter);
  if (hasAnyVisibleFilters) {
    container.append(headerSection, filterCard, resultsContainer);
  } else {
    container.append(headerSection, resultsContainer);
  }
  if (archiveSection) container.append(archiveSection);
  block.append(container);
}
