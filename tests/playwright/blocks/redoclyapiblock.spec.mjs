import { expect, test } from '@playwright/test';
import { openDevDocsReferencePage } from '../visual-test-utils.mjs';

const referenceRoot = '/dev-docs-reference/blocks/redoclyapiblock/';
const localSpecSource = 'https://raw.githubusercontent.com/AdobeDocs/dev-docs-reference/main/src/pages/assets/openapi.yaml';
const externalSpecSource = 'https://petstore3.swagger.io/api/v3/openapi.json';
const wideDesktopViewport = { width: 1920, height: 900 };
const standardMainWidth = 1280;

// Expected defaults follow the block's DEFAULT_OPTIONS. The configs page
// documents older ones (scrollYOffset: 0 and a shorter font stack); the block
// replaced 0 with a function on purpose, so Redocly's anchor scrolling clears
// the site's fixed header and banners.
const defaultTypography = {
  fontFamily: 'adobe-clean, "Source Sans Pro", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Ubuntu, "Trebuchet MS", "Lucida Grande", sans-serif',
};
const defaultTheme = {
  typography: defaultTypography,
  rightPanel: { width: '500px' },
  codeBlock: { tokens: { punctuation: { color: 'white' } } },
};
const defaultOptions = {
  disableSidebar: false,
  disableSearch: false,
  hideTryItPanel: false,
  hideSchemaTitles: false,
  sortOperationsAlphabetically: false,
  sortTagsAlphabetically: false,
  jsonSampleExpandLevel: 2,
  generateCodeSamples: {
    languages: [],
    skipOptionalParameters: false,
  },
  hideLoading: true,
};

function expectedCall({
  source = localSpecSource,
  scrollYOffset = 'function',
  requestInterceptor = 'absent',
  options = {},
  theme = defaultTheme,
} = {}) {
  return {
    calls: 1,
    redoclyScripts: { referenceDocs: 1, console: 1 },
    source,
    targetIsContainer: true,
    licenseKeyMatches: true,
    scrollYOffset,
    requestInterceptor,
    rest: {
      ...defaultOptions,
      ...options,
      theme,
    },
  };
}

const references = [
  {
    slug: 'redocly-api-block-default',
    heading: 'Redocly API Block - Default',
    noLayout: false,
    expected: expectedCall(),
  },
  {
    slug: 'redocly-api-block-no-layout',
    heading: 'Redocly API Block - No Layout',
    noLayout: true,
    expected: expectedCall({ scrollYOffset: 64 }),
  },
  {
    slug: 'redocly-api-block-no-sidebar',
    heading: 'Redocly API Block - No Sidebar',
    noLayout: false,
    expected: expectedCall({ options: { disableSidebar: true } }),
  },
  {
    slug: 'redocly-api-block-no-sidebar-no-search',
    heading: 'Redocly API Block - No Sidebar No Search',
    noLayout: false,
    expected: expectedCall({
      options: {
        disableSidebar: true,
        disableSearch: true,
      },
    }),
  },
  {
    slug: 'redocly-api-block-configs',
    heading: 'Redocly API Block - Custom Configurations',
    noLayout: true,
    expected: expectedCall({
      scrollYOffset: 64,
      requestInterceptor: 'function',
      options: {
        disableSearch: true,
        hideTryItPanel: true,
        hideSchemaTitles: true,
        sortOperationsAlphabetically: true,
        sortTagsAlphabetically: true,
        jsonSampleExpandLevel: 'all',
        generateCodeSamples: {
          languages: [
            { lang: 'curl' },
            { lang: 'Node.js' },
            { lang: 'JavaScript' },
            { lang: 'Python' },
          ],
          skipOptionalParameters: true,
        },
      },
      theme: {
        typography: {
          fontFamily: "'Source Sans Pro', sans-serif",
          fontSize: '16px',
        },
        rightPanel: { width: '50%' },
        codeBlock: { tokens: { punctuation: { color: 'red' } } },
      },
    }),
  },
  {
    // The title says "With Y-Scroll Offset", but the authored example (like the
    // slug) sets no scrollYOffset. This covers the default offset function with
    // layout: none; no-layout and configs cover an explicit offset.
    slug: 'redocly-api-block-no-y-scroll-offset',
    heading: 'Redocly API Block - With Y-Scroll Offset',
    noLayout: true,
    expected: expectedCall(),
  },
  {
    slug: 'redocly-overflow',
    heading: 'Redocly API Block - External API Example',
    noLayout: true,
    expected: expectedCall({
      source: externalSpecSource,
      theme: {
        typography: { fontFamily: '"Source Sans Pro", sans-serif' },
        rightPanel: { width: '500px' },
        codeBlock: { tokens: { punctuation: { color: 'white' } } },
      },
    }),
  },
];

async function stubRedoclyScripts(page) {
  // The licence excludes PR preview hosts and localhost. The CDN's unpinned
  // "latest" output is also provider-owned; this suite only owns the arguments
  // the block gives Redocly.
  await page.route('https://cdn.redoc.ly/**', async (route) => {
    const { pathname } = new URL(route.request().url());
    if (pathname.endsWith('/console.redocly-reference-docs.min.js')) {
      await route.fulfill({ contentType: 'application/javascript', body: '' });
      return;
    }
    if (pathname.endsWith('/redocly-reference-docs.min.js')) {
      await route.fulfill({
        contentType: 'application/javascript',
        body: `
          window.redoclyInitCalls = window.redoclyInitCalls || [];
          window.RedoclyReferenceDocs = {
            init(source, options, target) {
              window.redoclyInitCalls.push([source, options, target]);
            },
          };
        `,
      });
      return;
    }
    await route.abort('blockedbyclient');
  });
}

async function getRedoclyCall(page, slug) {
  await expect.poll(
    () => page.evaluate(() => window.redoclyInitCalls?.length || 0),
    {
      message: `Redocly did not initialize on ${slug}; a malformed authored option may have generated invalid JavaScript`,
    },
  ).toBeGreaterThan(0);

  return page.evaluate(() => {
    const [source, options, target] = window.redoclyInitCalls[0];
    const {
      licenseKey,
      scrollYOffset,
      requestInterceptor,
      ...rest
    } = options;
    const countScripts = (file) => document.querySelectorAll(`head > script[src$="/${file}"]`).length;

    return {
      calls: window.redoclyInitCalls.length,
      // Both bundles are stubbed, so check that the block still adds each one once.
      redoclyScripts: {
        referenceDocs: countScripts('redocly-reference-docs.min.js'),
        console: countScripts('console.redocly-reference-docs.min.js'),
      },
      source,
      targetIsContainer: target === document.querySelector('.redoclyapiblock.block > #redocly_container'),
      licenseKeyMatches: Boolean(window.REDOCLY) && licenseKey === window.REDOCLY,
      scrollYOffset: typeof scrollYOffset === 'function' ? 'function' : scrollYOffset,
      requestInterceptor: 'requestInterceptor' in options ? typeof requestInterceptor : 'absent',
      rest,
    };
  });
}

async function expectDynamicScrollOffset(page) {
  const result = await page.evaluate(() => {
    const property = '--fixed-top-offset';
    const rootStyle = document.documentElement.style;
    const originalValue = rootStyle.getPropertyValue(property);
    const originalPriority = rootStyle.getPropertyPriority(property);
    const { scrollYOffset } = window.redoclyInitCalls[0][1];
    if (typeof scrollYOffset !== 'function') {
      throw new Error('Expected Redocly to receive a scroll-offset function');
    }

    try {
      rootStyle.setProperty(property, '97px');
      const withFixedTopOffset = scrollYOffset();
      rootStyle.removeProperty(property);
      const withDefaultOffset = scrollYOffset();
      return { withFixedTopOffset, withDefaultOffset };
    } finally {
      if (originalValue) {
        rootStyle.setProperty(property, originalValue, originalPriority);
      } else {
        rootStyle.removeProperty(property);
      }
    }
  });

  expect(result).toEqual({
    withFixedTopOffset: 97,
    withDefaultOffset: 64,
  });
}

async function expectPageLayout(page, noLayout) {
  const main = page.locator('main.dev-docs');
  const sideNav = main.locator('.side-nav.block');
  const gridMainArea = main.locator(':scope > .grid-main-area');
  const mainAreaWidth = async () => (await gridMainArea.boundingBox())?.width || 0;

  if (noLayout) {
    await expect(main).toHaveClass(/\bno-layout\b/);
    await expect(sideNav).toHaveCount(0);
    // Only the removed cap is the contract. The exact width also depends on the
    // On This Page column and on whether the browser shows scrollbars.
    await expect.poll(mainAreaWidth, {
      message: `layout: none should remove the ${standardMainWidth}px cap on the DevDocs main area`,
    }).toBeGreaterThan(standardMainWidth);
  } else {
    await expect(main).not.toHaveClass(/\bno-layout\b/);
    await expect(sideNav).toHaveCount(1);
    await expect(sideNav).toBeVisible();
    await expect.poll(mainAreaWidth, {
      message: `the standard DevDocs main area should be capped at ${standardMainWidth}px`,
    }).toBeCloseTo(standardMainWidth, 0);
  }
}

test.describe('Redocly API Block DevDocs references', () => {
  test.use({ viewport: wideDesktopViewport });
  test.beforeEach(async ({ page }) => stubRedoclyScripts(page));

  references.forEach((reference) => {
    test(`${reference.slug} forwards our authored configuration`, async ({ page }) => {
      await openDevDocsReferencePage(page, {
        path: `${referenceRoot}${reference.slug}`,
        heading: reference.heading,
      });

      const block = page.locator('main .redoclyapiblock.block');
      await expect(block).toHaveCount(1);
      await expect(block).toHaveAttribute('data-block-status', 'loaded');
      await expect(block.locator(':scope > #redocly_container')).toHaveCount(1);
      await expect(block.locator(':scope > div:not(#redocly_container), pre, code'))
        .toHaveCount(0);

      const call = await getRedoclyCall(page, reference.slug);
      expect(call).toEqual(reference.expected);

      await expectPageLayout(page, reference.noLayout);
      if (reference.expected.scrollYOffset === 'function') {
        await expectDynamicScrollOffset(page);
      }
    });
  });
});
