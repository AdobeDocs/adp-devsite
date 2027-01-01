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
  pagePath = path,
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
      await route.fallback();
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

  if (pagePath === path) {
    await openDevDocsReferencePage(page, {
      path,
      heading: 'Announcement Block',
    });
  } else {
    const response = await page.goto(pagePath, { waitUntil: 'domcontentloaded' });
    expect(response.ok()).toBeTruthy();
  }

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

test.describe('Jump to latest', () => {
  const longConversation = {
    messages: Array.from({ length: 30 }, (_, index) => ({
      id: `scroll-message-${index}`,
      content: `Message ${index}: ${'Conversation content. '.repeat(8)}`,
      source: index % 2 ? 'ai' : 'user',
    })),
    suggestedQuestions: testConversation.suggestedQuestions,
    sessionId: null,
  };

  test('tracks position and layout in compact and expanded views', async ({ page }) => {
    await openAssistant(page, { conversation: longConversation });
    const content = page.getByRole('region', { name: 'Chat messages' });
    const jump = page.locator('.chat-jump-to-latest');
    const end = content.getByRole('group', { name: 'End of chat messages' });
    const textarea = page.getByRole('textbox', { name: 'Enter a question for the AI Assistant' });
    const distanceFromBottom = () => content.evaluate((el) => (
      el.scrollHeight - el.clientHeight - el.scrollTop
    ));
    await expect(jump).toBeHidden();
    await expect(jump).toHaveAttribute('aria-label', 'Jump to latest');
    await expect(jump).toHaveAttribute('daa-ll', 'DevsiteAI Assistant:Jump to latest');
    await expect(jump).not.toHaveAttribute('title');

    const checkPositionAndFocus = async () => {
      await content.evaluate((el) => { el.scrollTop = el.scrollHeight - el.clientHeight - 110; });
      await expect(jump).toBeVisible();
      await content.evaluate((el) => { el.scrollTop = el.scrollHeight - el.clientHeight - 90; });
      await expect(jump).toBeHidden();
      await content.evaluate((el) => { el.scrollTop = 0; });
      await expect(jump).toBeVisible();
      await jump.focus();
      // The jump stays immediate even if the page enables smooth scrolling.
      await content.evaluate((el) => { el.style.scrollBehavior = 'smooth'; });
      await page.keyboard.press('Enter');
      expect(await distanceFromBottom()).toBeLessThan(2);
      await content.evaluate((el) => { el.style.scrollBehavior = ''; });
      await expect(jump).toBeHidden();
      await expect(end).toBeFocused();
      await page.keyboard.press('Tab');
      await expect(textarea).toBeFocused();
      await expect.poll(distanceFromBottom).toBeLessThan(2);

      // Hiding the focused button by scrolling also keeps focus in the chat.
      await content.evaluate((el) => { el.scrollTop = 0; });
      await expect(jump).toBeVisible();
      await jump.focus();
      await content.evaluate((el) => { el.scrollTop = el.scrollHeight; });
      await expect(jump).toBeHidden();
      await expect(end).toBeFocused();

      // Do not move focus when it was already on another control.
      await content.evaluate((el) => { el.scrollTop = 0; });
      await expect(jump).toBeVisible();
      await textarea.focus();
      await content.evaluate((el) => { el.scrollTop = el.scrollHeight; });
      await expect(jump).toBeHidden();
      await expect(textarea).toBeFocused();
    };
    await checkPositionAndFocus();
    await page.locator(viewToggle).click();
    await checkPositionAndFocus();

    // Reflow while the user is away from the bottom must update visibility,
    // even when the browser does not fire a scroll event.
    await content.evaluate((el) => { el.scrollTop = el.scrollHeight - el.clientHeight - 90; });
    await content.locator('.chat-suggested-questions').evaluate((el) => {
      el.style.paddingBottom = '300px';
    });
    await expect(jump).toBeVisible();
    await content.evaluate((el) => { el.scrollTop = 0; });
    await page.locator(viewToggle).click();
    await expect(jump).toBeVisible();
    await page.getByRole('button', { name: 'Close AI Assistant' }).click();
    await page.getByRole('button', { name: 'Open AI Assistant' }).click();
    await expect(jump).toBeVisible();
    await jump.click();
    await expect(jump).toBeHidden();
  });

  test('keeps the same message in view when an earlier image loads', async ({ page }) => {
    const imagePath = '/older-chat-diagram.svg';
    let loadImage;
    const allowImage = new Promise((resolve) => { loadImage = resolve; });
    await page.route(`**${imagePath}`, async (route) => {
      await allowImage;
      await route.fulfill({
        contentType: 'image/svg+xml',
        body: '<svg xmlns="http://www.w3.org/2000/svg" width="240" height="420"/>',
      });
    });
    try {
      const conversation = {
        ...longConversation,
        messages: longConversation.messages.map((message, index) => (index === 1 ? {
          ...message,
          content: `${message.content}<img src="${imagePath}" alt="Diagram from an earlier answer">`,
        } : message)),
      };
      await openAssistant(page, { conversation });
      const transcript = page.getByRole('region', { name: 'Chat messages' });
      const image = transcript.getByRole('img', { name: 'Diagram from an earlier answer' });
      const message = transcript.getByRole('article').filter({ hasText: 'Message 12:' });
      await expect(image).toBeAttached();
      await message.evaluate((el) => { el.closest('.chat-window-content').scrollTop = el.offsetTop - 48; });
      await expect(page.getByRole('button', { name: 'Jump to latest' })).toBeVisible();
      const readingOffset = () => message.evaluate((el) => (
        el.offsetTop - el.closest('.chat-window-content').scrollTop
      ));
      const offsetBeforeImage = await readingOffset();
      loadImage();

      await image.evaluate((img) => img.decode());
      await expect.poll(readingOffset).toBeCloseTo(offsetBeforeImage, 0);
    } finally {
      loadImage();
    }
  });

  test('keeps the centered control reachable on mobile', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await openAssistant(page, { conversation: longConversation });
    const content = page.getByRole('region', { name: 'Chat messages' });
    const jump = page.locator('.chat-jump-to-latest');
    await content.evaluate((el) => { el.scrollTop = 0; });
    await expect(jump).toBeVisible();
    // The compact window scales in on open; measure after it settles.
    await expect.poll(async () => (await jump.boundingBox()).width).toBeCloseTo(32, 0);
    const contentBox = await content.boundingBox();
    const buttonBox = await jump.boundingBox();
    expect(buttonBox.width).toBeCloseTo(32, 0);
    expect(buttonBox.height).toBeCloseTo(32, 0);
    expect(buttonBox.x + buttonBox.width / 2).toBeCloseTo(contentBox.x + contentBox.width / 2, 0);
    expect(buttonBox.y + buttonBox.height).toBeLessThanOrEqual(contentBox.y + contentBox.height);
    await jump.click();
    await expect(jump).toBeHidden();
  });

  test('works on a DevBiz page', async ({ page }) => {
    await openAssistant(page, { conversation: longConversation, pagePath: '/' });
    await expect(page.locator('meta[name="githubblobpath"]')).toHaveCount(0);
    const content = page.getByRole('region', { name: 'Chat messages' });
    const jump = page.locator('.chat-jump-to-latest');
    await content.evaluate((el) => { el.scrollTop = 0; });
    await expect(jump).toBeVisible();
    await jump.click();
    await expect(jump).toBeHidden();
    await expect.poll(() => content.evaluate((el) => (
      el.scrollHeight - el.clientHeight - el.scrollTop
    ))).toBeLessThan(2);
  });

  test('does not add a tab stop or a jump button when the cleared transcript fits', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await openAssistant(page, { conversation: longConversation });
    const content = page.getByRole('region', { name: 'Chat messages' });
    const jump = page.locator('.chat-jump-to-latest');
    await content.evaluate((el) => { el.scrollTop = 0; });
    await expect(jump).toBeVisible();
    await page.getByRole('button', { name: 'Clear AI Assistant' }).click();
    await page.getByRole('button', { name: 'Clear', exact: true }).click();
    const firstSuggestion = content.getByRole('button', { name: 'What Adobe APIs and SDKs are available' });
    await expect(firstSuggestion).toBeVisible();
    await expect.poll(() => content.evaluate((el) => el.scrollHeight - el.clientHeight)).toBe(0);
    await expect(jump).toBeHidden();
    await expect(content.getByRole('group', { name: 'End of chat messages' })).toBeAttached();
    await page.getByRole('button', { name: 'Close AI Assistant' }).focus();
    await page.keyboard.press('Tab');
    await expect(firstSuggestion).toBeFocused();
  });
});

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

  test('copies the original user message and reports a denied write until retry', async ({ page }) => {
    const prompt = '**Keep the Markdown**\nand the line break.';
    await page.addInitScript(() => {
      window.clipboardWrites = [];
      window.denyCopy = true;
      Object.defineProperty(navigator, 'clipboard', {
        value: {
          async writeText(text) {
            if (window.denyCopy) throw new Error('Clipboard denied');
            window.clipboardWrites.push(text);
          },
        },
      });
    });
    await openAssistant(page, {
      conversation: {
        ...testConversation,
        messages: [{ source: 'user', content: prompt }, testConversation.messages[1]],
        suggestedQuestions: [],
      },
      markdown: 'window.marked = { use() {}, parse(text) {'
        + 'return `<p>${text.replace(/\\*\\*(.*?)\\*\\*/g, "<strong>$1</strong>")}</p>`; } };',
    });

    const message = page.locator('.chat-bubble-user .chat-bubble-content');
    const copy = message.getByRole('button', { name: 'Copy message', exact: true });
    const status = message.getByRole('status');
    await expect(message.locator('strong')).toHaveText('Keep the Markdown');
    await expect(page.getByRole('button', { name: 'Copy response', exact: true })).toBeVisible();
    await page.clock.install();
    await copy.focus();
    await page.keyboard.press('Shift+Tab');
    await page.keyboard.press('Tab');
    await expect(copy).toBeFocused();
    await expect(message.getByText('Copy message', { exact: true })).toHaveCount(0);
    await expect(copy).not.toHaveAttribute('title');
    await copy.press('Enter');
    await expect(status).toHaveText('Couldn’t copy');
    await expect(status).toBeVisible();
    await expect(status).toHaveCSS('clip-path', 'none');
    await expect(copy).toBeFocused();
    await page.clock.fastForward(2500);
    await expect(status).toHaveText('Couldn’t copy');

    await page.evaluate(() => { window.denyCopy = false; });
    await copy.press('Space');
    await expect(status).toHaveText('Copied');
    await expect(status).toHaveCSS('clip-path', 'inset(50%)');
    await expect(copy.locator('.chat-bubble-copy-icon-check')).toBeVisible();
    expect(await page.evaluate(() => window.clipboardWrites)).toEqual([prompt]);
    await page.clock.fastForward(2500);
    await expect(status).toBeEmpty();
    await expect(copy).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(page.locator(chatWindow)).toBeHidden();
  });

  test('shows four lines without a toggle and reveals longer formatted messages on request', async ({ page }) => {
    const exactlyFour = '<p>First line<br>Second line<br>Third line<br>Fourth line</p>';
    const formatted = '<p>Preview one<br>Preview two<br>Preview three<br>Preview four<br>'
      + '<a href="https://example.com/guide">Read the guide</a></p>';
    const imageOnly = '<svg role="img" aria-label="Diagram" width="100" height="140"'
      + ' xmlns="http://www.w3.org/2000/svg"><rect width="100" height="140" fill="black"/></svg>';
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'clipboard', {
        value: { writeText: async (text) => { window.copiedText = text; } },
      });
    });
    await openAssistant(page, {
      conversation: {
        ...testConversation,
        messages: [exactlyFour, imageOnly, formatted].map((content) => ({ content, source: 'user' })),
        suggestedQuestions: [],
      },
      markdown: 'window.marked = { use() {}, parse(text) { return text; } };',
    });

    const users = page.locator('.chat-bubble-user');
    const short = users.filter({ hasText: 'First line' });
    const long = users.filter({ hasText: 'Preview one' });
    const toggle = long.getByRole('button', { name: 'Show more' });
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await expect(short.getByText('Fourth line')).toBeVisible();
    await expect(short.getByRole('button')).toHaveCount(1);
    const image = users.filter({ has: page.getByRole('img', { name: 'Diagram' }) });
    await expect(image.getByRole('img', { name: 'Diagram' })).toBeVisible();
    await expect(image.getByRole('button')).toHaveCount(1);
    await expect(long.locator('.chat-bubble-preview')).toHaveText(
      'Preview one Preview two Preview three Preview four…',
    );
    await expect(long.getByRole('link', { name: 'Read the guide' })).toHaveCount(0);
    await expect(long.locator('.chat-bubble-content')).toHaveScreenshot('ai-assistant-user-message-collapsed.png');
    await long.getByRole('button', { name: 'Copy message' }).click();
    await expect(long.getByRole('status')).toHaveText('Copied');
    expect(await page.evaluate(() => window.copiedText)).toBe(formatted);

    await toggle.press('Enter');
    const showLess = long.getByRole('button', { name: 'Show less' });
    await expect(showLess).toHaveAttribute('aria-expanded', 'true');
    await expect(long.locator('.chat-bubble-message')).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(long.getByRole('link', { name: 'Read the guide' })).toBeFocused();
    await showLess.press('Space');
    await expect(toggle).toBeFocused();
    await expect(toggle).toBeInViewport();
  });

  test('remembers each disclosure across chat widths and reopening, but not reload', async ({ page }) => {
    const wrappedText = `Flexible boundary ${'adaptive '.repeat(32).trim()}`;
    const wrapped = `<p>${wrappedText}</p>`;
    const hardBreaks = '<p>Independent message<br>one<br>two<br>three<br>four</p>';
    await openAssistant(page, {
      conversation: {
        ...testConversation,
        messages: [wrapped, hardBreaks].map((content) => ({ content, source: 'user' })),
        suggestedQuestions: [],
      },
      markdown: 'window.marked = { use() {}, parse(text) { return text; } };',
    });

    const resizable = page.locator('.chat-bubble-user').filter({ hasText: 'Flexible boundary' });
    const other = page.locator('.chat-bubble-user').filter({ hasText: 'Independent message' });
    const more = resizable.getByRole('button', { name: 'Show more' });
    const less = resizable.getByRole('button', { name: 'Show less' });
    await expect(more).toBeVisible();
    // Soft wraps limit the actual preview, not only its visible pixels.
    await expect(resizable.locator('.chat-bubble-preview')).toHaveText(/…$/);
    expect((await resizable.locator('.chat-bubble-preview').textContent()).length)
      .toBeLessThan(wrappedText.length);
    await more.click();
    await expect(less).toBeVisible();
    await expect(other.getByRole('button', { name: 'Show more' })).toBeVisible();

    await page.locator(viewToggle).click();
    await expect(resizable.getByRole('button')).toHaveCount(1);
    await expect(other.getByRole('button', { name: 'Show more' })).toBeVisible();
    await page.locator(viewToggle).click();
    await expect(less).toBeVisible();

    await page.keyboard.press('Escape');
    await expect(page.locator(chatWindow)).toBeHidden();
    await page.getByRole('button', { name: 'Open AI Assistant', exact: true }).click();
    await expect(less).toBeVisible();

    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: 'Open AI Assistant', exact: true }).click();
    await expect(more).toBeVisible();
  });

  test('matches compact and expanded desktop visuals', async ({ page }) => {
    await openAssistant(page);
    await hidePageContent(page);
    await waitForAssistantImages(page);
    await expect(page.getByRole('button', { name: 'Copy message', exact: true })).toBeVisible();
    await page.locator('.chat-window-content').evaluate((element) => { element.scrollTop = 0; });

    await expect(page).toHaveScreenshot('ai-assistant-compact.png');

    await page.locator(viewToggle).click();
    await expect(page.locator(chatWindow)).toHaveAttribute('aria-modal', 'true');
    await page.mouse.move(0, 0);
    await waitForAssistantImages(page);
    await expect(page).toHaveScreenshot('ai-assistant-expanded.png');
  });
});
