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

function readBlockExample(column) {
  let node = column.firstChild;
  while (node?.nodeType === Node.TEXT_NODE && !node.textContent.trim()) {
    node = node.nextSibling;
  }
  if (node?.nodeName === 'P') node = node.firstChild;
  if (node?.nodeType !== Node.TEXT_NODE) return null;
  const marker = node.textContent.match(/^\s*\[\[table:block-example\]\][ \t]*/);
  return marker ? { node, length: marker[0].length } : null;
}

function isEmptyColumn(column) {
  return !column.textContent.trim()
    && Array.from(column.querySelectorAll('*')).every((element) => !element.attributes.length
      && ['P', 'DIV', 'SPAN'].includes(element.tagName));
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

  [...block.children].forEach((child, i) => {
    const isHeader = hasHeader && i === 0;
    const row = document.createElement('tr');

    if (isHeader) {
      thead.append(row);
    } else {
      row.classList.add('spectrum-Table-row');
      tbody.append(row);
    }

    let columns = [...child.children];
    const marker = isHeader && columns.length ? readBlockExample(columns[0]) : null;
    const isBlockExample = marker && columns.slice(1).every(isEmptyColumn);
    if (isBlockExample) {
      marker.node.deleteData(0, marker.length);
      block.classList.add('block-example');
      columns = columns.slice(0, 1);
    }

    columns.forEach((col) => {
      const rowIndex = hasHeader ? i : i + 1;
      const cell = isHeader ? buildCellHead(rowIndex) : buildCell(rowIndex);
      if (isBlockExample) {
        cell.colSpan = child.children.length;
        if (cell.colSpan > 1) cell.setAttribute('scope', 'colgroup');
      }
      // Replace HTML entities for <br/> tags
      const cellContent = col.innerHTML.replace(/&lt;br\/&gt;/g, '<br/>');
      cell.innerHTML = cellContent;
      row.append(cell);
    });
  });

  block.innerHTML = '';
  block.append(table);

}
