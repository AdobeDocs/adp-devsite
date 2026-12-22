/* global describe, it */

import { expect } from '@esm-bundle/chai';
import decorate from '../../../hlx_statics/blocks/table/table.js';

describe('Table merged-cells variant', () => {
  function createTableBlock(className) {
    const block = document.createElement('div');
    block.className = className;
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
    return block;
  }

  it('preserves header column spans and body row spans when merged-cells is set', async () => {
    const block = createTableBlock('table block-example merged-cells');
    await decorate(block);

    const renderedTable = block.querySelector(':scope > table');
    expect(renderedTable).not.to.equal(null);
    const headerCell = renderedTable.tHead.rows[0].cells[0];
    expect(headerCell.colSpan).to.equal(2);
    expect(headerCell.rowSpan).to.equal(1);
    const [firstRow, secondRow] = renderedTable.tBodies[0].rows;
    expect(firstRow.cells[0].rowSpan).to.equal(2);
    expect(secondRow.cells[0].textContent).to.equal('dark');
  });

  it('keeps the table nested when merged-cells is not set', async () => {
    const block = createTableBlock('table block-example');
    await decorate(block);

    const nestedTable = block.querySelector(':scope > table > thead > tr > th > table');
    expect(nestedTable).not.to.equal(null);
  });
});
