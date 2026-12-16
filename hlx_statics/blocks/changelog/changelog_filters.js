import { createTag } from '../../scripts/lib-adobeio.js';
import { escapeHtml, getIconSvg } from './changelog_constants.js';
import { createMultiSelectDropdown } from './changelog_multiselect.js';

// Function to create the filter card, pickers, shared TagGroup, and ToggleButtonGroup
export function createFilterCard({
  filterState,
  showModuleFilter,
  moduleLabel,
  moduleAllLabel,
  moduleOptions,
  showYearFilter,
  yearLabel,
  yearAllLabel,
  yearOptions,
  showMonthFilter,
  monthLabel,
  monthAllLabel,
  getMonthOptions,
  showTypeFilter,
  typeLabel,
  typeAllLabel,
  availableTypes,
  isArchiveEnabled,
  totalArchivedReleasesCount,
  archiveSectionLabel,
  onFilterChange,
  onClearAll,
}) {
  const filterCard = createTag('section', { id: 'filters', class: 'changelog-filter-card', 'aria-label': 'Changelog filters' });

  const filterCardHeader = createTag('div', { class: 'changelog-filter-card-header' });
  const filterCardTitle = createTag('div', { class: 'changelog-filters-header-title' });
  filterCardTitle.innerHTML = `${getIconSvg('filter')} <span>Filters</span>`;

  const summaryRow = createTag('div', { class: 'changelog-filter-summary-row' });
  const summaryText = createTag('span', { class: 'spectrum-Body spectrum-Body--sizeS changelog-filter-summary-text', 'aria-live': 'polite' });
  const clearFiltersButton = createTag('button', { type: 'button', class: 'spectrum-Link changelog-clear-link' });
  clearFiltersButton.textContent = 'Clear filters';
  clearFiltersButton.addEventListener('click', onClearAll);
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

  function updateMonthControlOptions() {
    if (monthMultiSelect) {
      monthMultiSelect.update(getMonthOptions());
    }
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
      onChange: () => onFilterChange(),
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
        onFilterChange();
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
      onChange: () => onFilterChange(),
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

  function renderPills(changeTypeCounts, totalAllTypesChanges) {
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
        onFilterChange();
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

        typePill.innerHTML = `${getIconSvg(typeDef.icon)} <span>${escapeHtml(typeDef.label)}</span> <span class="changelog-pill-count">0</span>`;

        typePill.addEventListener('click', () => {
          if (filterState.types.has(typeDef.key)) {
            filterState.types.delete(typeDef.key);
          } else {
            filterState.types.add(typeDef.key);
          }
          onFilterChange();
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
      if (countEl) countEl.textContent = String(totalAllTypesChanges);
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

  function updateSummary(totalMatchingChanges, matchingReleasesCount) {
    const isAllModules = !showModuleFilter || moduleOptions.length === 0 || filterState.modules.size === 0 || filterState.modules.size === moduleOptions.length;
    const isAllYears = !showYearFilter || yearOptions.length === 0 || filterState.years.size === 0 || filterState.years.size === yearOptions.length;
    const currentMonthOptions = getMonthOptions();
    const isAllMonths = !showMonthFilter || currentMonthOptions.length === 0 || filterState.months.size === 0 || filterState.months.size === currentMonthOptions.length;
    const isAllTypes = !showTypeFilter || filterState.types.size === 0;

    const isFiltered = !isAllModules || !isAllYears || !isAllMonths || !isAllTypes;

    const changesText = `${totalMatchingChanges} ${totalMatchingChanges === 1 ? 'change' : 'changes'}`;
    const releasesText = `${matchingReleasesCount} ${matchingReleasesCount === 1 ? 'release' : 'releases'}`;

    summaryText.textContent = '';
    const resultsSpan = createTag('span', { class: 'changelog-summary-results-text' });
    resultsSpan.append(document.createTextNode('Results: '));
    const changesStrong = createTag('strong');
    changesStrong.textContent = changesText;
    resultsSpan.append(changesStrong);

    const divider = createTag('span', { class: 'changelog-summary-divider', 'aria-hidden': 'true' });
    const releasesSpan = createTag('span', { class: 'changelog-summary-stat' });
    releasesSpan.textContent = releasesText;

    summaryText.append(resultsSpan, divider, releasesSpan);
    if (isArchiveEnabled && totalArchivedReleasesCount > 0) {
      const olderDivider = createTag('span', { class: 'changelog-summary-divider', 'aria-hidden': 'true' });
      const olderSpan = createTag('span', { class: 'changelog-summary-stat' });
      olderSpan.textContent = `${totalArchivedReleasesCount} ${archiveSectionLabel.toLowerCase()}`;
      summaryText.append(olderDivider, olderSpan);
    }
    clearFiltersButton.hidden = !isFiltered;
  }

  function syncDropdowns() {
    if (moduleMultiSelect) moduleMultiSelect.update();
    if (yearMultiSelect) yearMultiSelect.update();
    updateMonthControlOptions();
    if (monthMultiSelect) monthMultiSelect.update();
  }

  return {
    filterCard,
    renderPills,
    updateSummary,
    syncDropdowns,
  };
}
