import { checkExternalLink } from '../../scripts/lib-adobeio.js';
import { escapeHtml } from './changelog_constants.js';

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

const ALLOWED_MARKDOWN_TAGS = new Set(['p', 'br', 'strong', 'b', 'em', 'i', 'code', 'ul', 'ol', 'li', 'a']);

// Validate link URLs to allow only safe protocols and relative/fragment paths
export function sanitizeUrl(rawUrl) {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) return null;

  // Strip ASCII control/whitespace characters so obfuscated schemes (e.g. java\tscript:) are caught
  // eslint-disable-next-line no-control-regex
  const cleaned = trimmed.replace(/[\u0000-\u0020\u007F]/g, '');
  if (!cleaned || cleaned.startsWith('//')) return null;

  if (/^[a-z][a-z0-9+.-]*:/i.test(cleaned)) {
    try {
      const parsed = new URL(cleaned);
      if (!['http:', 'https:', 'mailto:', 'tel:'].includes(parsed.protocol)) {
        return null;
      }
    } catch {
      return null;
    }
  }

  return trimmed;
}

// Sanitize rendered Markdown HTML against an allowlist of safe tags, attributes, and URLs
export function sanitizeMarkdownHtml(html) {
  if (!html) return '';
  if (typeof document === 'undefined') return String(html);

  const template = document.createElement('template');
  template.innerHTML = String(html);

  function sanitizeNode(node) {
    if (node.nodeType === 3) {
      return document.createTextNode(node.textContent || '');
    }
    if (node.nodeType !== 1) {
      return null;
    }

    const tag = node.tagName.toLowerCase();
    if (!ALLOWED_MARKDOWN_TAGS.has(tag)) {
      if (['script', 'style', 'iframe', 'object', 'embed'].includes(tag)) {
        return null;
      }
      const fragment = document.createDocumentFragment();
      Array.from(node.childNodes).forEach((child) => {
        const cleanChild = sanitizeNode(child);
        if (cleanChild) fragment.appendChild(cleanChild);
      });
      return fragment;
    }

    const cleanEl = document.createElement(tag);
    if (tag === 'a') {
      const safeHref = sanitizeUrl(node.getAttribute('href'));
      if (!safeHref) {
        const fragment = document.createDocumentFragment();
        Array.from(node.childNodes).forEach((child) => {
          const cleanChild = sanitizeNode(child);
          if (cleanChild) fragment.appendChild(cleanChild);
        });
        return fragment;
      }
      cleanEl.setAttribute('href', safeHref);
      if (node.getAttribute('target') === '_blank') {
        cleanEl.setAttribute('target', '_blank');
        cleanEl.setAttribute('rel', 'noopener noreferrer');
      }
    } else if (tag === 'ul' && node.classList.contains('changelog-markdown-list')) {
      cleanEl.setAttribute('class', 'changelog-markdown-list');
    }

    Array.from(node.childNodes).forEach((child) => {
      const cleanChild = sanitizeNode(child);
      if (cleanChild) cleanEl.appendChild(cleanChild);
    });
    return cleanEl;
  }

  const cleanContainer = document.createElement('div');
  Array.from(template.content.childNodes).forEach((child) => {
    const cleanChild = sanitizeNode(child);
    if (cleanChild) cleanContainer.appendChild(cleanChild);
  });
  return cleanContainer.innerHTML;
}

export function setSanitizedHtml(element, html) {
  if (!element) return;
  element.innerHTML = sanitizeMarkdownHtml(html);
}

// Apply site external-link handling and normalize internal .md links to rendered doc routes
export function normalizeChangelogLinks(container) {
  if (!container) return;
  checkExternalLink(container);

  container.querySelectorAll('a[href]').forEach((anchor) => {
    const rawHref = (anchor.getAttribute('href') || '').trim();
    if (!sanitizeUrl(rawHref)) {
      anchor.removeAttribute('href');
      return;
    }
    if (rawHref.startsWith('#') || /^(mailto|tel):/i.test(rawHref)) return;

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
export function formatMarkdownProse(proseText) {
  if (!proseText) return '';

  const codeBlocks = [];
  // 1. Protect inline code `code`
  let s = String(proseText).replace(/`([^`]+)`/g, (_, codeContent) => {
    codeBlocks.push(`<code>${escapeHtml(codeContent)}</code>`);
    return `\uE000CODE${codeBlocks.length - 1}\uE001`;
  });

  // 2. Protect intentional <br> line breaks before escaping HTML
  s = s.replace(/&lt;br\s*\/?&gt;|<br\s*\/?>/gi, '\uE000BR\uE001');

  // 3. Protect and convert markdown links: [label](url)
  const linkBlocks = [];
  s = s.replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_, linkLabel, linkUrl) => {
    const safeHref = sanitizeUrl(linkUrl);
    const formattedLabel = escapeHtml(linkLabel)
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
      .replace(/__([^_]+)__/g, '<strong>$1</strong>')
      .replace(/\*([^*]+)\*/g, '<em>$1</em>')
      .replace(/(^|[^\w])_([^_]+)_(?=[^\w]|$)/g, '$1<em>$2</em>');
    linkBlocks.push(safeHref ? `<a href="${escapeHtml(safeHref)}">${formattedLabel}</a>` : formattedLabel);
    return `\uE000LINK${linkBlocks.length - 1}\uE001`;
  });

  // 4. Escape raw HTML and apply emphasis across the prose
  s = escapeHtml(s)
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/__([^_]+)__/g, '<strong>$1</strong>')
    .replace(/\*([^*]+)\*/g, '<em>$1</em>')
    .replace(/(^|[^\w])_([^_]+)_(?=[^\w]|$)/g, '$1<em>$2</em>');

  // 5. Restore link blocks, code blocks, and line breaks
  s = s
    .replace(/\uE000LINK(\d+)\uE001/g, (_, idx) => linkBlocks[Number(idx)] || '')
    .replace(/\uE000CODE(\d+)\uE001/g, (_, idx) => codeBlocks[Number(idx)] || '')
    .replace(/\uE000BR\uE001/g, '<br>');

  return sanitizeMarkdownHtml(s);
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
export function renderMarkdown(markdownText) {
  if (!markdownText) return '';

  const rawText = String(markdownText).trim();
  const paragraphs = rawText.split(/\r?\n{2,}/);

  if (paragraphs.length === 1 && !/^\s*[-*+]\s+/m.test(rawText)) {
    return sanitizeMarkdownHtml(formatMarkdownProse(rawText).replace(/\r?\n/g, '<br>'));
  }

  return sanitizeMarkdownHtml(paragraphs
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => {
      if (/^\s*[-*+]\s+/m.test(p)) {
        return formatMarkdownBlock(p);
      }
      return `<p>${formatMarkdownProse(p).replace(/\r?\n/g, '<br>')}</p>`;
    })
    .join(''));
}
