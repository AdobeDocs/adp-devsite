import { createTag, getResourceUrl } from '../../scripts/lib-adobeio.js';
import {
  ALL_TYPES,
  MONTH_NAMES,
  formatTypeLabel,
  normalizeTypeKey,
  parseChangeTypes,
  parseDate,
} from './changelog_constants.js';
import { fetchAndParseResource, findMatchingArchiveGroup } from './changelog_parser.js';
import { createHeaderSection } from './changelog_header.js';
import { createFilterCard } from './changelog_filters.js';
import { createArchiveSection } from './changelog_archive.js';
import { renderReleasesList } from './changelog_releases.js';

function slugifyAnchorPart(value) {
  return String(value || '')
    .trim()
    .toLowerCase()
    .replace(/\./g, '-')
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}

function assignUniqueReleaseIds(releases) {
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
}

// Main decorate function to build the changelog block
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
  const contentAbsoluteSrc = contentAttr && resolveUrl(contentAttr);

  // 1. Fetch metadata/settings YAML first
  let parsedReleasesMetadata = metadataAbsoluteSrc
    ? await fetchAndParseResource(metadataAbsoluteSrc)
    : null;

  // 2. Then fetch content/releases data YAML
  let parsedReleasesDocument = contentAbsoluteSrc
    ? await fetchAndParseResource(contentAbsoluteSrc)
    : null;

  if (parsedReleasesMetadata) {
    parsedReleasesMetadata = parsedReleasesMetadata.settings || parsedReleasesMetadata.metadata || parsedReleasesMetadata;
  } else {
    parsedReleasesMetadata = {};
  }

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
    archiveGroupReleasesMap.set(groupDef.id, { releasesList: [] });
  });

  let totalArchivedReleasesCount = 0;
  const rawReleasesList = Array.isArray(parsedReleasesDocument?.releases) ? parsedReleasesDocument.releases : [];
  const pageConfig = parsedReleasesMetadata?.page;
  const feedUrl = parsedReleasesDocument?.rssfeed;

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

  // Load inlinealert variant helper only when at least one change includes an action callout
  let getInlineAlertVariant = null;
  const hasInlineAlerts = releases.some((rel) => rel.changes.some((item) => Boolean(item.action)));
  if (hasInlineAlerts) {
    const inlineAlertMod = await import('../inlinealert/inlinealert.js');
    getInlineAlertVariant = inlineAlertMod.getVariant;
  }

  assignUniqueReleaseIds(releases);

  const hasMetadataAttribute = Boolean(metadataAttr && metadataAttr.trim());
  const isFiltersDisabled = !hasMetadataAttribute || parsedReleasesMetadata?.filters === false;
  const hasConfiguredFilters = Array.isArray(parsedReleasesMetadata?.filters);
  const configuredFilters = hasConfiguredFilters ? parsedReleasesMetadata.filters : null;

  const isFilterConfigured = (filterId) => {
    if (isFiltersDisabled) return false;
    if (!hasConfiguredFilters) return true;
    const filterDef = configuredFilters.find((f) => f.id === filterId);
    if (!filterDef) {
      return filterId === 'year' || filterId === 'month';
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
  const yearOptions = contentYears.length > 0 ? contentYears.map(String) : [String(new Date().getFullYear())];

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
      if (availableTypes.length > 0 && filterState.types.size === availableTypes.length) {
        filterState.types.clear();
      }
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
    if (showTypeFilter && filterState.types.size > 0 && filterState.types.size < availableTypes.length) {
      params.set('type', Array.from(filterState.types).join(','));
    } else {
      params.delete('type');
    }
    const qs = params.toString();
    window.history.replaceState({}, '', `${window.location.pathname}${qs ? `?${qs}` : ''}${window.location.hash}`);
  }

  readFromUrl();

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

  function getFilteredData() {
    const isAllModules = !showModuleFilter || moduleOptions.length === 0 || filterState.modules.size === 0 || filterState.modules.size === moduleOptions.length;
    const isAllTypes = !showTypeFilter
      || filterState.types.size === 0
      || filterState.types.size === availableTypes.length;

    let totalMatchingChanges = 0;
    let totalAllTypesChanges = 0;
    const changeTypeCounts = {};
    availableTypes.forEach((t) => { changeTypeCounts[t.key] = 0; });

    const matchingReleases = [];
    releases.forEach((releaseItem) => {
      if (!matchesYear(releaseItem) || !matchesMonth(releaseItem)) return;

      const matchingChanges = releaseItem.changes.filter((changeItem) => {
        const modMatch = isAllModules
          || (filterState.modules.size > 0 && changeItem.modules.some((m) => filterState.modules.has(m)));
        if (!modMatch) return false;

        totalAllTypesChanges += 1;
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

    return {
      matchingReleases,
      totalMatchingChanges,
      totalAllTypesChanges,
      changeTypeCounts,
    };
  }

  const container = createTag('div', { class: 'changelog-container' });
  const headerSection = createHeaderSection({ pageConfig, feedUrl, latestRelease });
  const resultsContainer = createTag('div', { class: 'changelog-results', role: 'region', 'aria-live': 'polite' });

  let filterBar = null;

  function clearAllFilters() {
    filterState.modules.clear();
    moduleOptions.forEach((opt) => filterState.modules.add(opt.value));

    filterState.years.clear();
    yearOptions.forEach((yr) => filterState.years.add(yr));

    filterState.months.clear();
    getMonthOptions().forEach((opt) => filterState.months.add(opt.value));

    filterState.types.clear();

    filterBar.syncDropdowns();
    writeToUrl();
    applyFilters();
  }

  function applyFilters() {
    const {
      matchingReleases,
      totalMatchingChanges,
      totalAllTypesChanges,
      changeTypeCounts,
    } = getFilteredData();
    filterBar.renderPills(changeTypeCounts, totalAllTypesChanges);
    renderReleasesList({
      resultsContainer,
      matchingReleases,
      releaseKindsMap,
      availableTypes,
      authoredTypeLabels,
      modulesMap,
      hasAnyTypesInChanges,
      getInlineAlertVariant,
      onClearAll: clearAllFilters,
    });
    filterBar.updateSummary(totalMatchingChanges, matchingReleases.length);
  }

  filterBar = createFilterCard({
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
    onFilterChange: () => {
      writeToUrl();
      applyFilters();
    },
    onClearAll: clearAllFilters,
  });

  const archiveSection = (isArchiveEnabled && totalArchivedReleasesCount > 0)
    ? createArchiveSection({ configuredArchiveGroups, archiveGroupReleasesMap, archiveSectionLabel, archiveSectionDescription })
    : null;

  applyFilters();

  const hasAnyVisibleFilters = hasMetadataAttribute && (showModuleFilter || showYearFilter || showMonthFilter || showTypeFilter);
  if (hasAnyVisibleFilters) {
    container.append(headerSection, filterBar.filterCard, resultsContainer);
  } else {
    container.append(headerSection, resultsContainer);
  }
  if (archiveSection) container.append(archiveSection);
  block.append(container);
}
