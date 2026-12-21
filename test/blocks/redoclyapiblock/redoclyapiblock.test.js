import { readFile } from '@web/test-runner-commands';
import { expect } from '@esm-bundle/chai';

document.body.innerHTML = await readFile({ path: 'redoclyapiblock.html' });
document.head.insertAdjacentHTML('beforeend', `
  <meta name="pathprefix" content="/dev-docs-reference">
  <meta name="githubblobpath" content="https://github.com/AdobeDocs/dev-docs-reference/blob/main/src/pages/blocks/redoclyapiblock/example.md">
`);
const { decorateBlock, loadBlock } = await import('../../../hlx_statics/scripts/lib-helix.js');

describe('Redocly API block', () => {
  let block;
  let redoclyScripts;
  const originalAppendChild = document.head.appendChild.bind(document.head);

  beforeEach(async () => {
    // Keep the test offline: record the Redocly CDN scripts instead of loading them.
    redoclyScripts = [];
    document.head.appendChild = (node) => {
      if (node.tagName === 'SCRIPT' && node.src.startsWith('https://cdn.redoc.ly/')) {
        redoclyScripts.push(node);
        return node;
      }
      return originalAppendChild(node);
    };
    document.body.innerHTML = await readFile({ path: 'redoclyapiblock.html' });
    window.hlx.codeBasePath = '/hlx_statics';
    block = document.querySelector('div.redoclyapiblock');
    decorateBlock(block);
    await loadBlock(block);
  });

  afterEach(() => {
    document.head.appendChild = originalAppendChild;
  });

  it('reads data-src from its config row', () => {
    expect(block.getAttribute('data-src')).to.equal('../../assets/openapi.yaml');
  });

  it('removes the embedded OpenAPI spec row before rendering Redocly', () => {
    expect(block.textContent).not.to.contain('Fixture API');
    expect(block.querySelector('pre')).to.be.null;
    expect([...block.children].map((child) => child.id)).to.deep.equal(['redocly_container']);
    expect(redoclyScripts).to.have.length(2);
  });

  it('hides an embedded spec row even before the block script runs', () => {
    const row = document.createElement('div');
    row.innerHTML = '<div><pre><code>openapi: 3.0.0</code></pre></div>';
    block.prepend(row);
    expect(getComputedStyle(row).display).to.equal('none');
    expect(getComputedStyle(block.querySelector('#redocly_container')).display).not.to.equal('none');
  });
});
