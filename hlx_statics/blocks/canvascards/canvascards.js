import { createTag } from '../../scripts/lib-adobeio.js';
import { decorateLightOrDark } from '../../scripts/lib-helix.js';
import placeCanvasBlock from '../canvasstack/canvas-layout.js';

// Authored as <CanvasCards slots="…" layout="…" columns="…" group="…" />, one card per block.
// Kept separate from the Cards block so existing Cards pages are unaffected.
const LAYOUTS = ['stacked', 'horizontal', 'centered'];
const COLUMNS = ['2', '3', '4'];
const SLOTS = ['image', 'heading', 'text', 'link', 'button'];
const BUTTON_CLASSES = 'spectrum-Button spectrum-Button--fill spectrum-Button--accent spectrum-Button--sizeM';

function readSlots(block) {
  return (block.getAttribute('data-slots') || '').split(',').map((slot) => slot.trim().toLowerCase());
}

function decorateAction(cell, slot) {
  cell.querySelectorAll('a').forEach((a) => {
    if (slot === 'button') {
      a.className = BUTTON_CLASSES;
      if (!a.querySelector('.spectrum-Button-label')) {
        const label = createTag('span', { class: 'spectrum-Button-label' });
        label.append(...a.childNodes);
        a.append(label);
      }
    } else {
      a.className = 'spectrum-Link';
    }
  });
}

/**
 * Labels each cell from the slots list and groups adjacent link and button cells
 * into one actions region, keeping the authored order.
 * @returns {Element[]} the card's regions in display order
 */
function decorateCard(card, slots) {
  const regions = [];
  [...card.children].forEach((cell, index) => {
    const slot = SLOTS.includes(slots[index]) ? slots[index] : 'text';
    cell.classList.add(`canvascards-${slot}`);
    if (slot === 'link' || slot === 'button') {
      decorateAction(cell, slot);
      let actions = regions[regions.length - 1];
      if (!actions?.classList.contains('canvascards-actions')) {
        actions = createTag('div', { class: 'canvascards-actions' });
        cell.before(actions);
        regions.push(actions);
      }
      actions.append(cell);
      return;
    }
    if (slot === 'heading') {
      cell.querySelectorAll('h1, h2, h3, h4, h5, h6').forEach((heading) => {
        heading.classList.add('spectrum-Heading', 'spectrum-Heading--sizeM', 'canvascards-title');
      });
    } else if (slot === 'text') {
      cell.classList.add('spectrum-Body', 'spectrum-Body--sizeM');
    } else if (slot === 'image') {
      cell.querySelectorAll('img').forEach((img) => img.setAttribute('loading', 'lazy'));
    }
    regions.push(cell);
  });
  return regions;
}

// In horizontal cards the image fills the left column and the other regions
// stack on the right in their authored order.
function placeHorizontal(card, regions) {
  const image = regions.find((region) => region.classList.contains('canvascards-image'));
  if (!image) return;
  const others = regions.filter((region) => region !== image);
  card.classList.add('canvascards-has-image');
  image.style.gridRow = `1 / span ${Math.max(others.length, 1)}`;
  others.forEach((region, index) => {
    region.style.gridRow = String(index + 1);
  });
}

// Cards from the same Canvas grid share a group; the first one creates the grid
// and the following ones join it.
function placeInGrid(block) {
  const group = block.getAttribute('data-group');
  const wrapper = block.parentElement;
  if (!group || !wrapper?.classList.contains('canvascards-wrapper')) return;
  const previous = wrapper.previousElementSibling;
  let grid = previous?.classList.contains('canvascards-grid') && previous.dataset.group === group ? previous : null;
  if (!grid) {
    const columns = block.getAttribute('data-columns');
    grid = createTag('div', { class: `canvascards-grid canvascards-columns-${COLUMNS.includes(columns) ? columns : '3'}` });
    grid.dataset.group = group;
    wrapper.before(grid);
  }
  grid.append(wrapper);
}

/**
 * Decorates a Canvas card.
 * @param {Element} block The canvascards block element
 */
export default function decorate(block) {
  const requested = block.getAttribute('data-layout');
  const layout = LAYOUTS.includes(requested) ? requested : 'stacked';
  const slots = readSlots(block);
  block.setAttribute('daa-lh', 'canvascards');
  block.classList.add(`canvascards-${layout}`);
  decorateLightOrDark(block);
  [...block.children].forEach((card) => {
    card.classList.add('canvascards-card');
    const regions = decorateCard(card, slots);
    if (layout === 'horizontal') placeHorizontal(card, regions);
  });
  if (block.dataset.canvasParent) placeCanvasBlock(block);
  else placeInGrid(block);
}
