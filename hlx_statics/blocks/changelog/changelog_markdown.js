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

// Apply site external-link handling and normalize internal .md links to rendered doc routes
export function normalizeChangelogLinks(container) {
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
export function formatMarkdownProse(proseText) {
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
    const formattedLabel = linkLabel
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
export function renderMarkdown(markdownText) {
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
