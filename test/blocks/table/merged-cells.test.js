/* global describe, it */

import decorate from '../../../hlx_statics/blocks/table/table.js';

describe('Table merged-cells variant', () => {
  it('preserves column spans and body row spans when it unwraps a nested table', async () => {
    const block = document.createElement('div');
    block.className = 'table block-example merged-cells';
    block.innerHTML = `
      <div>
        <div>
          <table>
            <thead><tr><th colspan="2" rowspan="2">section-metadata</th></tr></thead>
            <tbody>
              <tr><td rowspan="2">Style</td><td>light</td></tr>
              <tr><td>dark</td></tr>
            </tbody>
          </table>
        </div>
      </div>
    `;

    await decorate(block);

    const renderedTable = block.querySelector(':scope > table');
    if (!renderedTable) throw new Error('Expected the Table block to render a table');
    const header = renderedTable.tHead.rows[0].cells[0];
    if (header.colSpan !== 2 || header.rowSpan !== 1) {
      throw new Error('Expected a two-column header without a row span');
    }
    const [first, second] = renderedTable.tBodies[0].rows;
    if (first.cells[0].rowSpan !== 2 || second.cells[0].textContent !== 'dark') {
      throw new Error('Expected the row span and following cell to be preserved');
    }
  });
});
