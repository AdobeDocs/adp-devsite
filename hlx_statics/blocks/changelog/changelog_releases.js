import { createTag, decorateInlineCodes } from '../../scripts/lib-adobeio.js';
import decoratePreformattedCode from '../../components/code.js';
import decorateEdition from '../edition/edition.js';
import {
  ALL_TYPES,
  escapeHtml,
  formatTypeLabel,
  getIconSvg,
} from './changelog_constants.js';
import {
  formatMarkdownProse,
  normalizeChangelogLinks,
  renderMarkdown,
} from './changelog_markdown.js';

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
  const releaseHeadingTitle = releaseItem.title || releaseItem.version || releaseItem.date || '';

  let badgeHtml = '';
  const rawKind = String(releaseItem.kind || '').trim();
  const kindConfig = rawKind
    ? (releaseKindsMap[rawKind] ?? releaseKindsMap[rawKind.toLowerCase()] ?? null)
    : null;
  const kindLabel = typeof kindConfig === 'string'
    ? kindConfig
    : (kindConfig?.label || '');
  if (kindLabel) {
    badgeHtml = `<span class="changelog-badge changelog-badge-kind">${escapeHtml(kindLabel)}</span>`;
  } else if (releaseItem.isLatest) {
    badgeHtml = '<span class="changelog-badge changelog-badge-latest">Latest</span>';
  }

  const releaseHeadingHtmlWithLink = releaseHeadingHtml
    ? `<a class="changelog-release-anchor" href="#${escapeHtml(cardId)}" aria-label="Link to release ${escapeHtml(releaseHeadingTitle)}">${releaseHeadingHtml}</a>`
    : '';
  const releaseHeadingHtmlFallback = releaseItem.date
    ? `<a class="changelog-release-anchor" href="#${escapeHtml(cardId)}" aria-label="Link to release ${escapeHtml(releaseItem.date)}">${escapeHtml(releaseItem.date)}</a>`
    : '';
  const releaseHeadingHtmlFinal = releaseHeadingHtmlWithLink || releaseHeadingHtmlFallback;

  const summaryHtml = releaseItem.summary
    ? `<div class="spectrum-Body spectrum-Body--sizeM changelog-release-summary">${renderMarkdown(releaseItem.summary)}</div>`
    : '';

  let changesHtml = '';
  if (releaseItem.changes.length > 0) {
    changesHtml = releaseItem.changes.map((changeItem) => {
      const typeClassList = changeItem.types
        .map((typeKey) => `type-${typeKey.replace(/[^a-z0-9_-]/g, '-')}`)
        .join(' ');
      const typesHtml = changeItem.types.map((typeKey) => {
        const typeDefinition = availableTypes.find((item) => item.key === typeKey);
        const defaultType = ALL_TYPES.find((item) => item.key === typeKey);
        const iconType = typeDefinition?.icon || typeKey;
        const typeLabel = typeDefinition?.label || formatTypeLabel(typeKey, authoredTypeLabels.get(typeKey));
        const editionColor = defaultType?.editionColor || 'gray';
        const safeTypeClass = typeKey.replace(/[^a-z0-9_-]/g, '-');
        return `
          <div class="edition-wrapper">
            <div class="edition block changelog-change-type type-${safeTypeClass}" data-backgroundcolor="${editionColor}">
              <div>
                <div>${getIconSvg(iconType)}<span>${escapeHtml(typeLabel)}</span></div>
              </div>
            </div>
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
        const lang = String(changeItem.language || 'js').toLowerCase().replace(/[^a-z0-9_-]/g, '') || 'js';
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
    ? `<time class="spectrum-Body spectrum-Body--sizeS changelog-release-date" datetime="${escapeHtml(releaseItem.rawDate)}">${escapeHtml(releaseItem.date)}</time>`
    : '';

  releaseCard.innerHTML = `
    <div class="changelog-release-meta">
      <h3 class="spectrum-Heading spectrum-Heading--sizeS changelog-release-version">${releaseHeadingHtmlFinal}</h3>
      ${dateHtml}
      ${badgeHtml}
    </div>
    <div class="changelog-release-changes">${summaryHtml}${changesHtml}</div>
  `;

  return releaseCard;
}

// Function to render grouped release sections or the empty state into resultsContainer
export function renderReleasesList({
  resultsContainer,
  matchingReleases,
  releaseKindsMap,
  availableTypes,
  authoredTypeLabels,
  modulesMap,
  hasAnyTypesInChanges,
  getInlineAlertVariant,
  onClearAll,
}) {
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
    if (clearBtn) clearBtn.addEventListener('click', onClearAll);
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

  resultsContainer.querySelectorAll('.edition').forEach((editionBlock) => {
    decorateEdition(editionBlock);
  });
  resultsContainer.querySelectorAll('pre').forEach((pre) => {
    decoratePreformattedCode(pre);
  });
  decorateInlineCodes(resultsContainer);
  normalizeChangelogLinks(resultsContainer);
}
