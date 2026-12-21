import { createTag } from '../../scripts/lib-adobeio.js';
import {
  normalizeChangelogLinks,
  renderMarkdown,
  sanitizeUrl,
  setSanitizedHtml,
} from './changelog_markdown.js';

// Function to create the changelog header section
export function createHeaderSection({ pageConfig, feedUrl, latestRelease }) {
  const header = createTag('header', { class: 'changelog-header' });
  const titleHeading = createTag('h1', { class: 'spectrum-Heading spectrum-Heading--sizeXL spectrum-Heading--light changelog-title' });
  titleHeading.textContent = pageConfig?.title ?? '';
  header.append(titleHeading);

  if (pageConfig?.description) {
    const desc = createTag('p', { class: 'spectrum-Body spectrum-Body--sizeXL changelog-description' });
    setSanitizedHtml(desc, renderMarkdown(pageConfig.description));
    header.append(desc);
  }

  const safeFeedUrl = sanitizeUrl(feedUrl);
  if (safeFeedUrl) {
    const quickLinks = createTag('div', { class: 'spectrum-Body spectrum-Body--sizeXL changelog-quick-links' });
    const rssLink = createTag('a', {
      class: 'spectrum-Link changelog-quick-link changelog-rss-link',
      href: safeFeedUrl,
      target: '_blank',
      rel: 'noopener noreferrer',
      'aria-label': 'Subscribe to RSS feed',
    });
    rssLink.innerHTML = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="20" height="20"><circle cx="6.18" cy="17.82" r="2.18" fill="#eb1000"></circle><path d="M4 4.44v2.83c7.03 0 12.73 5.7 12.73 12.73h2.83c0-8.59-6.97-15.56-15.56-15.56zm0 5.66v2.83c3.9 0 7.07 3.17 7.07 7.07h2.83c0-5.47-4.43-9.9-9.9-9.9z" fill="#eb1000"></path></svg> <span>Subscribe to RSS feed</span>';
    quickLinks.append(rssLink);
    header.append(quickLinks);
  }

  if (latestRelease && (latestRelease.version || latestRelease.title || latestRelease.date)) {
    const subHeader = createTag('div', { class: 'spectrum-Body spectrum-Body--sizeS changelog-sub-header' });
    const latestInfo = createTag('span', { class: 'changelog-latest-info' });
    const primaryLabel = latestRelease.version || latestRelease.title;
    latestInfo.textContent = 'Latest: ';
    if (primaryLabel) {
      const strong = createTag('strong');
      strong.textContent = primaryLabel;
      latestInfo.append(strong);
      if (latestRelease.date) {
        latestInfo.append(document.createTextNode(` · ${latestRelease.date}`));
      }
    } else if (latestRelease.date) {
      latestInfo.append(document.createTextNode(latestRelease.date));
    }
    subHeader.append(latestInfo);
    header.append(subHeader);
  }

  normalizeChangelogLinks(header);
  return header;
}
