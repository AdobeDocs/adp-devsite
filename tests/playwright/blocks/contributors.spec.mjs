import { expect, test } from '@playwright/test';
import { openDevDocsReferencePage } from '../visual-test-utils.mjs';

const path = '/dev-docs-reference/blocks/announcement/';
const launcher = '#ai-assistant-chat-button';
const chatWindow = '#ai-assistant-chat-window';

async function openFeedbackPage(page, { assistant = true } = {}) {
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
  await page.route('**/marked@18.0.5/lib/marked.umd.js*', (route) => route.fulfill({
    contentType: 'application/javascript',
    body: 'window.marked = { use() {}, parse(text) { return `<p>${text}</p>`; } };',
  }));
  await page.route('**/dompurify@3.4.11/dist/purify.min.js*', (route) => route.fulfill({
    contentType: 'application/javascript',
    body: 'window.DOMPurify = { setConfig() {}, addHook() {}, sanitize(html) { return html; } };',
  }));
  await page.addInitScript((enabled) => {
    localStorage.setItem('ai-assistant-enabled', String(enabled));
    sessionStorage.setItem('ai-assistant-chat-history', JSON.stringify({
      messages: [{ id: 'existing-question', source: 'user', content: 'What is App Builder?' }],
      suggestedQuestions: [],
      sessionId: null,
    }));
  }, assistant);
  await openDevDocsReferencePage(page, { path, heading: 'Announcement Block' });
  await expect(page.locator('.contributors.block')).toHaveAttribute('data-block-status', 'loaded');
  await expect(page.locator('.contributors-content')).toBeVisible();
  if (assistant) await expect(page.locator(launcher)).toBeVisible();
}

async function feedbackLayout(page) {
  return page.evaluate(() => {
    const box = (selector) => document.querySelector(selector).getBoundingClientRect();
    const bar = box('.contributors-content');
    const button = box('#ai-assistant-chat-button');
    const dismiss = box('.contributors-dismiss');
    const no = box('.contributors [daa-ll="Feedback-No"]');
    const controls = [
      dismiss, no, box('.contributors [daa-ll="Feedback-Yes"]'),
      box('.feedbackWrapper'), box('.lastUpdateDetails'),
    ];
    const distance = Math.hypot(
      Math.max(dismiss.left - no.right, no.left - dismiss.right, 0),
      Math.max(dismiss.top - no.bottom, no.top - dismiss.bottom, 0),
    );
    const hit = (selector) => {
      const element = document.querySelector(selector);
      const rect = element.getBoundingClientRect();
      return document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2)
        ?.closest('button') === element;
    };
    return {
      gap: Math.round(bar.top - button.bottom),
      rightAligned: Math.abs(button.right - bar.right) < 1,
      contained: controls.every((rect) => rect.left >= bar.left && rect.right <= bar.right
        && rect.top >= bar.top && rect.bottom <= bar.bottom),
      separated: distance >= 16,
      targets: [dismiss, no, button].every((rect) => rect.width >= 24 && rect.height >= 24),
      inColumn: Math.abs(button.right - box('.contributors-wrapper').right) < 1,
      reachable: hit('.contributors-dismiss') && hit('.contributors [daa-ll="Feedback-No"]')
        && hit('#ai-assistant-chat-button'),
    };
  });
}

const expectedLayout = {
  gap: 16,
  rightAligned: true,
  contained: true,
  separated: true,
  targets: true,
  inColumn: true,
  reachable: true,
};

test('keeps feedback and launcher aligned and contained through responsive resizing', async ({ page }) => {
  await openFeedbackPage(page);
  for (const width of [320, 375, 480, 600, 767, 768, 769, 1024, 1280, 1440, 1920]) {
    await page.setViewportSize({ width, height: 900 });
    await page.evaluate(() => window.scrollTo(0, 0));
    await expect.poll(() => feedbackLayout(page), `feedback layout at ${width}px`)
      .toEqual(expectedLayout);
  }
});

for (const action of ['Dismiss', 'Yes']) {
  test(`returns the launcher to its corner after ${action}`, async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await openFeedbackPage(page);
    await page.locator('.contributors').getByRole('button', { name: action, exact: true }).click();
    if (action === 'Yes') {
      await page.locator('.contributor-modal').getByRole('button', { name: 'Close', exact: true }).click();
    }
    await expect(page.locator('.contributors-content')).toBeHidden();
    expect(await page.evaluate((key) => localStorage.getItem(key), `feedback:${path}`))
      .toBe(action === 'Yes' ? 'Yes' : null);

    for (const [width, inset] of [[1440, 40], [375, 16]]) {
      await page.setViewportSize({ width, height: 900 });
      await expect.poll(() => page.locator(launcher).evaluate((element) => {
        const rect = element.getBoundingClientRect();
        return [Math.round(innerWidth - rect.right), Math.round(innerHeight - rect.bottom)];
      })).toEqual([inset, inset]);
    }
  });
}

for (const vote of ['Yes', 'No']) {
  test(`keeps Dismiss reachable after reloading a saved ${vote} vote`, async ({ page }) => {
    await page.setViewportSize({ width: 828, height: 601 });
    await openFeedbackPage(page);
    await page.locator('.contributors').getByRole('button', { name: vote, exact: true }).click();
    await expect(page.locator('.contributor-modal')).toBeVisible();
    await page.locator('.contributor-modal').getByRole('button', { name: 'Close', exact: true }).click();
    await expect(page.locator('.contributors-content')).toBeHidden();

    await page.reload();
    await expect(page.locator('.contributors.block')).toHaveAttribute('data-block-status', 'loaded');
    await expect(page.locator('.contributors-content')).toBeVisible();
    await expect(page.locator(launcher)).toBeVisible();
    await expect(page.locator('.feedbackWrapper')).toHaveClass(/feedback-submitted/);
    await expect(page.locator('.contributors').getByRole('button', { name: vote, exact: true }))
      .toHaveClass(/selected/);
    await expect.poll(() => feedbackLayout(page)).toMatchObject({
      gap: 16,
      rightAligned: true,
      contained: true,
      separated: true,
      targets: true,
      inColumn: true,
    });
    await expect.poll(() => page.locator('.contributors-dismiss').evaluate((element) => {
      const rect = element.getBoundingClientRect();
      return document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2)
        ?.closest('button') === element;
    })).toBe(true);

    await page.locator('.contributors').getByRole('button', { name: 'Dismiss', exact: true }).click();
    await expect(page.locator('.contributors-content')).toBeHidden();
  });
}

test('opens compact and expanded chat from the docked launcher without losing its position', async ({ page }) => {
  await openFeedbackPage(page);
  for (const width of [375, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await expect.poll(() => feedbackLayout(page)).toEqual(expectedLayout);
    await page.locator(launcher).click();
    await expect(page.locator(chatWindow)).toBeVisible();
    await page.getByRole('button', { name: 'Expand to dialog view', exact: true }).click();
    await expect(page.locator(chatWindow)).toHaveAttribute('aria-modal', 'true');
    await expect(page.locator('body > header')).toHaveJSProperty('inert', true);
    expect(await page.evaluate(() => Boolean(
      document.elementFromPoint(innerWidth / 2, 20)?.closest('.ai-assistant-wrapper'),
    ))).toBe(true);
    await page.keyboard.press('Escape');
    await expect(page.locator(chatWindow)).toBeHidden();
    await expect(page.locator(launcher)).toBeFocused();
    await expect.poll(() => feedbackLayout(page)).toEqual(expectedLayout);
  }
});

test('keeps the launcher reachable after the feedback row scrolls above the mobile footer', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 844 });
  await openFeedbackPage(page);
  await expect.poll(() => feedbackLayout(page)).toEqual(expectedLayout);
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await expect(page.locator('.contributors-content')).not.toBeInViewport();
  await expect(page.locator(launcher)).toBeInViewport();
  await expect.poll(() => page.locator(launcher).evaluate((element) => {
    const rect = element.getBoundingClientRect();
    return [Math.round(innerWidth - rect.right), Math.round(innerHeight - rect.bottom)];
  })).toEqual([16, 16]);
  await page.locator('.contributors-content').scrollIntoViewIfNeeded();
  await expect.poll(() => feedbackLayout(page)).toEqual(expectedLayout);
});

test('uses the full feedback row when the assistant is disabled', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 844 });
  await openFeedbackPage(page, { assistant: false });
  await expect(page.locator('.ai-assistant-wrapper')).toHaveCount(0);
  const bar = await page.locator('.contributors-content').boundingBox();
  const wrapper = await page.locator('.contributors-wrapper').boundingBox();
  expect(bar.width).toBeCloseTo(wrapper.width, 0);
  for (const name of ['Yes', 'No', 'Dismiss']) {
    const button = page.locator('.contributors').getByRole('button', { name, exact: true });
    await expect(button).toBeInViewport();
    const rect = await button.boundingBox();
    expect(rect.x).toBeGreaterThanOrEqual(bar.x);
    expect(rect.x + rect.width).toBeLessThanOrEqual(bar.x + bar.width);
  }
});
