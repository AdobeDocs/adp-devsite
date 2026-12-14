import { expect, test } from '@playwright/test';
import { openDevDocsReferencePage } from '../visual-test-utils.mjs';

const path = '/dev-docs-reference/blocks/announcement/';
const chatWindow = '#ai-assistant-chat-window';
const viewToggle = '#ai-assistant-view-toggle';
const testConversation = {
  messages: [
    {
      id: 'test-question',
      content: 'Which Adobe APIs should I start with?',
      source: 'user',
    },
    {
      id: 'test-answer',
      content: 'Start with the API overview and its authentication guide.',
      source: 'ai',
    },
  ],
  suggestedQuestions: [
    { label: 'API overview', question: 'Show me the API overview' },
    { label: 'Authentication', question: 'Explain authentication' },
    { label: 'SDKs', question: 'Which SDKs are available?' },
    { label: 'Examples', question: 'Show me an example' },
  ],
  sessionId: null,
};

async function openAssistant(page, {
  conversation = testConversation,
  markdown = null,
} = {}) {
  // Legacy view tests must not fall through to assistant endpoints either.
  await page.route('**/*', async (route) => {
    const request = route.request();
    const target = new URL(request.url());
    if (target.hostname.includes('devsite-rag') || request.headers()['x-api-key']) {
      if (request.method() === 'GET' && target.pathname === '/v1/inference/collections') {
        await route.fulfill({ json: [] });
      } else {
        await route.abort('blockedbyclient');
        throw new Error(`Unexpected assistant request: ${request.method()} ${request.url()}`);
      }
    } else {
      await route.continue();
    }
  });
  await page.route(
    '**/marked@18.0.5/lib/marked.umd.js*',
    (route) => route.fulfill({
      contentType: 'application/javascript',
      body: markdown ?? [
        'window.marked = { use() {}, parse(text) {',
        'return `<p>${text}</p>`;',
        '} };',
      ].join(' '),
    }),
  );
  await page.route(
    '**/dompurify@3.4.11/dist/purify.min.js*',
    (route) => route.fulfill({
      contentType: 'application/javascript',
      body: [
        'window.DOMPurify = { setConfig() {}, addHook() {},',
        'sanitize(html) { return html; } };',
      ].join(' '),
    }),
  );
  await page.addInitScript((seed) => {
    try {
      sessionStorage.setItem('ai-assistant-chat-history', JSON.stringify(seed));
    } catch {
      // Storage may be unavailable in the initial about:blank document.
    }
    try {
      localStorage.setItem('ai-assistant-enabled', 'true');
    } catch {
      // Storage may be unavailable in the initial about:blank document.
    }
  }, conversation);

  await openDevDocsReferencePage(page, {
    path,
    heading: 'Announcement Block',
  });

  const launcher = page.locator('#ai-assistant-chat-button');
  await expect(launcher).toBeVisible();
  await launcher.click();
  await expect(page.locator(chatWindow)).toBeVisible();
  await expect(page.locator('.chat-bubble')).toHaveCount(conversation.messages.length);
  await expect(page.locator('.chat-suggested-questions-button'))
    .toHaveCount(conversation.suggestedQuestions.length);
  await page.evaluate(() => document.fonts.ready);
}

async function hidePageContent(page) {
  await page.addStyleTag({
    content: `
      body *:not(.ai-assistant-wrapper):not(.ai-assistant-wrapper *) {
        visibility: hidden !important;
      }
      .ai-assistant-wrapper { visibility: visible !important; }
      .chat-bubble-timestamp { visibility: hidden !important; }
    `,
  });
}

async function waitForAssistantImages(page) {
  await page.evaluate(async () => {
    await Promise.all(
      Array.from(document.images).map((image) => image.decode().catch(() => {})),
    );
  });
}

test.describe('AI Assistant dialog and compact view', () => {
  test(
    'switches views without resetting the conversation and closes with Escape',
    async ({ page }) => {
      await openAssistant(page);

      const window = page.locator(chatWindow);
      const toggle = page.locator(viewToggle);
      const textarea = page.getByRole('textbox', {
        name: 'Enter a question for the AI Assistant',
      });
      const messages = page.locator('.chat-bubble');
      const originalMessages = await messages.allTextContents();

      await expect(page.locator('#ai-assistant-chat-button')).toBeHidden();
      await textarea.fill('A draft that should survive the layout change');
      await expect(toggle).toHaveAttribute('aria-label', 'Expand to dialog view');
      await expect(toggle).toHaveAttribute('title', 'Expand to dialog view');
      await expect(toggle).toHaveAttribute(
        'daa-ll',
        'DevsiteAI Assistant:Expand to dialog view',
      );
      await toggle.click();

      await expect(window).toHaveAttribute('aria-modal', 'true');
      await expect(toggle).toHaveAttribute('aria-expanded', 'true');
      await expect(toggle).toHaveAttribute('aria-label', 'Return to compact view');
      await expect(toggle).toHaveAttribute('title', 'Return to compact view');
      await expect(toggle).toHaveAttribute(
        'daa-ll',
        'DevsiteAI Assistant:Return to compact view',
      );
      await expect(page.locator('.ai-assistant-wrapper'))
        .toHaveClass(/ai-assistant-expanded/);
      await expect(page.locator('body > header')).toHaveJSProperty('inert', true);
      await expect(textarea).toHaveValue(
        'A draft that should survive the layout change',
      );
      expect(await messages.allTextContents()).toEqual(originalMessages);
      expect(await page.evaluate(() => document.body.style.overflow)).toBe('hidden');

      await page.locator('.chat-window-backdrop').click({
        position: { x: 10, y: 10 },
      });
      await expect(window).toHaveAttribute('aria-modal', 'true');

      await toggle.click();
      await expect(window).toHaveAttribute('aria-modal', 'false');
      await expect(toggle).toHaveAttribute('aria-expanded', 'false');
      await expect(toggle).toHaveAttribute('aria-label', 'Expand to dialog view');
      await expect(toggle).toHaveAttribute('title', 'Expand to dialog view');
      await expect(toggle).toHaveAttribute(
        'daa-ll',
        'DevsiteAI Assistant:Expand to dialog view',
      );
      await expect(page.locator('.ai-assistant-wrapper'))
        .not.toHaveClass(/ai-assistant-expanded/);
      await expect(textarea).toHaveValue(
        'A draft that should survive the layout change',
      );
      expect(await messages.allTextContents()).toEqual(originalMessages);
      expect(await page.evaluate(() => document.body.style.overflow))
        .not.toBe('hidden');
      await expect(page.locator('body > header')).toHaveJSProperty('inert', false);

      await toggle.click();
      await page.keyboard.press('Escape');
      await expect(window).toBeHidden();
      await expect(page.locator('#ai-assistant-chat-button')).toBeFocused();

      // Reopening always starts in compact mode, while keeping the transcript.
      await page.locator('#ai-assistant-chat-button').click();
      await expect(window).toBeVisible();
      await expect(window).toHaveAttribute('aria-modal', 'false');
      await expect(page.locator(viewToggle)).toHaveAttribute('aria-expanded', 'false');
      expect(await messages.allTextContents()).toEqual(originalMessages);
    },
  );

  test(
    'fills the viewport on mobile and at 768px, then returns to desktop sizing',
    async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 844 });
      await openAssistant(page);

      const window = page.locator(chatWindow);
      await page.locator(viewToggle).click();

      const phoneBox = await window.boundingBox();
      expect(phoneBox).not.toBeNull();
      expect(phoneBox.x).toBe(0);
      expect(phoneBox.y).toBe(0);
      expect(phoneBox.width).toBe(390);
      expect(phoneBox.height).toBe(844);

      for (const selector of [
        '.chat-window-clear',
        viewToggle,
        '.chat-window-close',
      ]) {
        const controlBox = await page.locator(selector).boundingBox();
        expect(controlBox).not.toBeNull();
        expect(controlBox.x).toBeGreaterThanOrEqual(phoneBox.x);
        expect(controlBox.x + controlBox.width).toBeLessThanOrEqual(
          phoneBox.x + phoneBox.width,
        );
      }

      await page.setViewportSize({ width: 768, height: 900 });
      const tabletBox = await window.boundingBox();
      expect(tabletBox).not.toBeNull();
      expect(tabletBox.x).toBe(0);
      expect(tabletBox.y).toBe(0);
      expect(tabletBox.width).toBe(768);
      expect(tabletBox.height).toBe(900);

      await page.setViewportSize({ width: 769, height: 900 });
      await expect.poll(() => page.evaluate(() => window.innerWidth)).toBe(769);
      const desktopBox = await window.boundingBox();
      expect(desktopBox).not.toBeNull();
      expect(desktopBox.x).toBeCloseTo(76.9, 1);
      expect(desktopBox.y).toBe(45);
      expect(desktopBox.width).toBeCloseTo(615.2, 1);
      expect(desktopBox.height).toBe(810);
    },
  );

  test(
    'wraps long unbroken code blocks without horizontal overflow across views',
    async ({ page }) => {
      const longCurl = [
        'curl -X POST &quot;https://ims-na1.adobelogin.com/ims/token/v3&quot; \\',
        '  -d &quot;grant_type=client_credentials&amp;client_id=YOUR_CLIENT_ID'
          + '&amp;client_secret=YOUR_CLIENT_SECRET'
          + '&amp;scope=openid,AdobeID,read_organizations&quot;',
      ].join('\n');
      const longJson = [
        '{',
        '  &quot;endpoint&quot;: &quot;https://developers.adobe.com/developer-console'
          + '/docs/guides/authentication/ServerToServerAuthentication'
          + '/implementation/credential-rotation-example&quot;',
        '}',
      ].join('\n');
      const longEnv = 'SUPER_LONG_UNBROKEN_ENVIRONMENT_VARIABLE_NAME_FOR_OAUTH_ROTATION'
        + '=1234567890abcdef1234567890abcdef';
      const codeConversation = {
        messages: [
          {
            id: 'code-question',
            content: '<p>Give me the OAuth rotation curl command in a code block.</p>',
            source: 'user',
          },
          {
            id: 'code-answer',
            content: [
              '<p>Rotate OAuth Server-to-Server credentials:</p>',
              `<pre><code class="language-bash">${longCurl}</code></pre>`,
              '<ol><li><p>Reference endpoint:</p>',
              `<pre><code class="language-json">${longJson}</code></pre>`,
              '</li></ol>',
              `<pre><code>${longEnv}</code></pre>`,
            ].join(''),
            source: 'ai',
          },
        ],
        suggestedQuestions: [],
        sessionId: null,
      };

      await openAssistant(page, {
        conversation: codeConversation,
        markdown: 'window.marked = { use() {}, parse(text) { return text; } };',
      });

      const answer = page.locator('.chat-bubble[data-message-id="code-answer"]');
      await expect(answer.locator('.code-toolbar')).toHaveCount(3);
      await expect(answer.locator('pre.line-numbers .line-numbers-rows')).toHaveCount(3);
      await expect(answer.locator('.code-toolbar .copy-to-clipboard-button')).toHaveCount(3);

      // Wait for the chat window opening transition so Prism's resize handler settles.
      await page.locator(chatWindow).evaluate(async (element) => {
        await Promise.all(element.getAnimations().map((animation) => animation.finished));
      });

      const expectNoHorizontalOverflow = async () => {
        await expect.poll(() => page.evaluate(() => {
          const content = document.querySelector('.chat-window-content');
          const contentRect = content.getBoundingClientRect();
          const bubble = document.querySelector('.chat-bubble[data-message-id="code-answer"]');
          const bubbleContent = bubble.querySelector('.chat-bubble-content');
          const pres = [...bubble.querySelectorAll('pre')];
          return {
            contentOverflow: content.scrollWidth > content.clientWidth,
            bubbleOverflow: bubble.scrollWidth > bubble.clientWidth,
            bubbleContentOverflow: bubbleContent.scrollWidth > bubbleContent.clientWidth,
            preOverflows: pres.map((pre) => pre.scrollWidth > pre.clientWidth),
            codeStyles: pres.map((pre) => {
              const cs = getComputedStyle(pre.querySelector('code'));
              return { whiteSpace: cs.whiteSpace, overflowWrap: cs.overflowWrap };
            }),
            copyButtonsInsideContent: pres.map((pre) => {
              const btn = pre.parentElement.querySelector('.copy-to-clipboard-button');
              const btnRect = btn.getBoundingClientRect();
              return btnRect.left >= contentRect.left && btnRect.right <= contentRect.right;
            }),
          };
        })).toEqual({
          contentOverflow: false,
          bubbleOverflow: false,
          bubbleContentOverflow: false,
          preOverflows: [false, false, false],
          codeStyles: [
            { whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' },
            { whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' },
            { whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' },
          ],
          copyButtonsInsideContent: [true, true, true],
        });
      };

      await expectNoHorizontalOverflow();

      // Confirm wrapped lines still update Prism's line-number row heights.
      await expect.poll(() => answer.locator('pre').nth(2).evaluate((pre) => {
        const lineHeight = parseFloat(getComputedStyle(pre).lineHeight);
        const firstRowHeight = pre.querySelector('.line-numbers-rows > span')
          .getBoundingClientRect().height;
        return firstRowHeight > lineHeight * 1.5;
      })).toBe(true);

      await page.locator(viewToggle).click();
      await expect(page.locator(chatWindow)).toHaveAttribute('aria-modal', 'true');
      await expectNoHorizontalOverflow();

      await page.locator(viewToggle).click();
      await expect(page.locator(chatWindow)).toHaveAttribute('aria-modal', 'false');
      await page.setViewportSize({ width: 390, height: 844 });
      await expectNoHorizontalOverflow();
    },
  );

  test('matches compact and expanded desktop visuals', async ({ page }) => {
    await openAssistant(page);
    await hidePageContent(page);
    await waitForAssistantImages(page);

    await expect(page).toHaveScreenshot('ai-assistant-compact.png');

    await page.locator(viewToggle).click();
    await expect(page.locator(chatWindow)).toHaveAttribute('aria-modal', 'true');
    await page.mouse.move(0, 0);
    await waitForAssistantImages(page);
    await expect(page).toHaveScreenshot('ai-assistant-expanded.png');
  });
});
