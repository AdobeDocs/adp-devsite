/*
 * Table Block
 * Recreate a table
 * https://www.hlx.live/developer/block-collection/table
 */

function buildCell(rowIndex) {
  const cell = document.createElement('td');
  cell.classList.add('spectrum-Table-cell');
  if (!rowIndex) cell.setAttribute('scope', 'col');
  return cell;
}

function buildCellHead(rowIndex) {
  const cell = document.createElement('th');
  cell.classList.add('spectrum-Table-headCell');
  if (!rowIndex) cell.setAttribute('scope', 'col');
  return cell;
}

export default async function decorate(block) {
  block.setAttribute('daa-lh', 'table');
  block.setAttribute('dir', 'ltr');

  const table = document.createElement('table');
  table.classList.add('spectrum-Table', 'spectrum-Table--sizeM', 'spectrum-Table--spacious');

  const thead = document.createElement('thead');
  thead.classList.add('spectrum-Table-head');

  const tbody = document.createElement('tbody');
  tbody.classList.add('spectrum-Table-body');

  const hasHeader = !block.classList.contains('no-header');
  if (hasHeader) {
    table.append(thead);
  }
  table.append(tbody);

  const nestedTable = block.classList.contains('merged-cells')
    && block.children.length === 1
    && block.firstElementChild.children.length === 1
    ? block.querySelector(':scope > div > div > table') : null;
  const shouldUnwrap = nestedTable && [...nestedTable.parentElement.childNodes].every((node) => (
    node === nestedTable || node.nodeType === Node.COMMENT_NODE
    || (node.nodeType === Node.TEXT_NODE && !node.textContent.trim())
  ));
  const rows = shouldUnwrap ? [...nestedTable.rows] : [...block.children];

  rows.forEach((child, i) => {
    const isHeader = hasHeader && i === 0;
    const row = document.createElement('tr');

    if (isHeader) {
      thead.append(row);
    } else {
      row.classList.add('spectrum-Table-row');
      tbody.append(row);
    }

    [...child.children].forEach((col) => {
      const rowIndex = hasHeader ? i : i + 1;
      const cell = isHeader ? buildCellHead(rowIndex) : buildCell(rowIndex);
      // Replace HTML entities for <br/> tags
      const cellContent = col.innerHTML.replace(/&lt;br\/&gt;/g, '<br/>');
      cell.innerHTML = cellContent;
      if (shouldUnwrap) {
        if (col.colSpan > 1) cell.colSpan = col.colSpan;
        if (!isHeader && col.rowSpan > 1) cell.rowSpan = col.rowSpan;
      }
      row.append(cell);
    });
  });

  block.innerHTML = '';
  block.append(table);

}
