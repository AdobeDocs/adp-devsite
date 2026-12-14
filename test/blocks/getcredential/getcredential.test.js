/* global after, before, describe, it */
import { expect } from '@esm-bundle/chai';
import sinon from 'sinon';

describe('Get credentials returning-user intro', () => {
  const pathPrefix = document.createElement('meta');
  const header = document.createElement('header');
  const main = document.createElement('main');
  const footer = document.createElement('footer');
  let decorate;
  let fetchStub;
  let configRequest;

  before(async () => {
    pathPrefix.name = 'pathprefix';
    pathPrefix.content = '/credential-test';
    document.head.append(pathPrefix);
    main.className = 'no-layout';
    document.body.append(header, main, footer);

    fetchStub = sinon.stub(window, 'fetch').callThrough();
    fetchStub.withArgs('/franklin_assets/product-index-map.json').resolves(
      Response.json({ data: [] }),
    );
    fetchStub.withArgs(sinon.match(/\/nav\.plain\.html$/)).callsFake(
      () => Promise.resolve(new Response(null, { status: 404 })),
    );
    fetchStub.withArgs('/franklin_assets/footer.plain.html').resolves(
      new Response(`${'<div></div>'.repeat(4)}<div><ul></ul></div>`),
    );
    const base = `${window.location.origin}/credential-test`;
    fetchStub.withArgs(`${base}/adp-site-metadata.json`).callsFake(() => Promise.resolve(
      Response.json({ data: [{ key: 'get-credentials', value: 'credential/getcredential.json' }] }),
    ));
    configRequest = fetchStub.withArgs(`${base}/credential/getcredential.json`);

    // Load the page entry point first so the shared modules initialize in page order.
    await import('../../../hlx_statics/scripts/scripts.js');
    ({ default: decorate } = await import('../../../hlx_statics/blocks/getcredential/getcredential.js'));
  });

  after(() => {
    fetchStub.restore();
    pathPrefix.remove();
    header.remove();
    main.remove();
    footer.remove();
  });

  async function renderReturnHeader(components) {
    configRequest.callsFake(() => Promise.resolve(
      Response.json({ data: [{ GetCredential: { components } }] }),
    ));
    const block = document.createElement('div');
    await decorate(block);
    return block.querySelector('.return-container .get-cred-header');
  }

  it('renders the configured form intro as rich text in the returning-user header', async () => {
    const returnHeader = await renderReturnHeader({
      Form: { paragraph: 'Call APIs from <em>Try it</em> or your own application.' },
      Return: {},
    });
    const intro = returnHeader.querySelector('h2 + p');
    expect(intro.textContent).to.equal('Call APIs from Try it or your own application.');
    expect(intro.querySelector('em')?.textContent).to.equal('Try it');
  });

  it('omits the intro when no form copy is configured', async () => {
    const returnHeader = await renderReturnHeader({ Return: {} });
    expect(returnHeader.querySelector('h2').textContent).to.equal('Get credentials');
    expect(returnHeader.querySelectorAll('h2 + p').length).to.equal(0);
  });
});
