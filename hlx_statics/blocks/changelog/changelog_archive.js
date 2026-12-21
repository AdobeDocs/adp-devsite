import { createTag, decorateInlineCodes } from '../../scripts/lib-adobeio.js';
import { getIconSvg } from './changelog_constants.js';
import { normalizeChangelogLinks, renderMarkdown, setSanitizedHtml } from './changelog_markdown.js';

// Function to create the archive accordion section
export function createArchiveSection({
  configuredArchiveGroups,
  archiveGroupReleasesMap,
  archiveSectionLabel,
  archiveSectionDescription,
}) {
  const archiveSection = createTag('section', {
    class: 'changelog-archive-section',
    'aria-label': archiveSectionLabel,
  });

  const heading = createTag('h2', { class: 'spectrum-Heading spectrum-Heading--sizeL changelog-archive-title' });
  heading.textContent = archiveSectionLabel;
  archiveSection.append(heading);

  if (archiveSectionDescription) {
    const desc = createTag('p', { class: 'spectrum-Body spectrum-Body--sizeM changelog-archive-description' });
    setSanitizedHtml(desc, renderMarkdown(archiveSectionDescription));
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
      setSanitizedHtml(descDiv, renderMarkdown(rel.summary));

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

  decorateInlineCodes(archiveSection);
  normalizeChangelogLinks(archiveSection);

  return archiveSection;
}
