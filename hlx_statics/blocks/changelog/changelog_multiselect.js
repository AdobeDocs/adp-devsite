import { createTag } from '../../scripts/lib-adobeio.js';
import { getIconSvg } from './changelog_constants.js';

// Function to create a Spectrum-styled multi-select picker (tags rendered externally in shared TagGroup)
export function createMultiSelectDropdown({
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
    'aria-haspopup': 'dialog',
    'aria-expanded': 'false',
    'aria-controls': `${id}-popover`,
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
    id: `${id}-popover`,
    class: 'changelog-multiselect-popover',
    role: 'dialog',
    'aria-labelledby': `${id}-label`,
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
  const divider = createTag('div', { class: 'changelog-multiselect-divider', role: 'separator' });
  const listContainer = createTag('div', { class: 'changelog-multiselect-options-list' });

  const checkboxGroup = createTag('div', {
    class: 'changelog-multiselect-group',
    role: 'group',
    'aria-labelledby': `${id}-label`,
  });
  checkboxGroup.append(allOption, divider, listContainer);
  popover.append(checkboxGroup);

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
