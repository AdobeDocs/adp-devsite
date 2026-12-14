// @ts-check
import {
  addExtraScriptWithLoad,
  createTag,
} from "../../scripts/lib-adobeio.js";

import {
  jumpToLatest,
  onUserScroll,
  restoreChatHistory,
  toggleChatWindow,
  toggleChatWindowView,
  updateChatScrollControls,
} from "./ai-assistant_chat-controller.js";
import {
  createClearDialog,
  createChatButton,
  createChatWindowHeader,
  createInputSection,
} from "./ai-assistant_chat-ui.js";
import {
  CHAT_BUTTON_ID,
  CHAT_SKIP_BUTTON_LABEL,
  CHAT_WINDOW_CONTENT_LABEL,
  CHAT_WINDOW_ID,
  CHAT_WINDOW_LABEL_ID,
  ELEMENTS,
} from "./ai-assistant_constants.js";
import { createSuggestedQuestionsSection } from "./ai-assistant_suggested-questions.js";
import { createAnnouncerRegions } from "./ai-assistant_announcer.js";

/**
 * Decorates the ai-assistant block
 * @param {Element} block - the ai-assistant block element
 */
export default async function decorate(block) {
  // a11y: a visually-hidden "Skip to AI Assistant" link
  if (!document.getElementById("skip-to-ai-assistant")) {
    const skipLink = createTag("a", {
      id: "skip-to-ai-assistant",
      class: "skip-to-ai-assistant",
      href: `#${CHAT_BUTTON_ID}`,
    });
    skipLink.textContent = CHAT_SKIP_BUTTON_LABEL;
    document.body.prepend(skipLink);
  }

  const headingSizes = ["XL", "M", "S", "XS", "XXS", "XXS"];
  addExtraScriptWithLoad(
    document.body,
    "https://unpkg.com/marked@18.0.5/lib/marked.umd.js",
    () => {
      // @ts-expect-error - marked is not on the Window object
      window.marked.use({
        renderer: {
          /**
           * @param {Object} options
           * @param {Array<unknown>} options.tokens
           * @param {number} options.depth
           */
          heading({ tokens, depth }) {
            /** @type {string} **/
            const text = this.parser.parseInline(tokens);
            const newDepth = Math.min(depth + 2, 6);
            return `<h${newDepth} class="spectrum-Heading spectrum-Heading--size${headingSizes[newDepth - 1]}">${text}</h${newDepth}>\n`;
          },
          /**
           * @param {Object} options
           * @param {string} options.href
           * @param {string} options.title
           * @param {string} options.text
           */
          link({ href, title, text }) {
            const analyticsLabel = `DevsiteAI Assistant:Message:Link`;
            return `<a href="${href}" title="${title || text}" data-ll="${analyticsLabel}" target="_blank" rel="noopener noreferrer">${text}</a>`;
          },
        },
      });
      addExtraScriptWithLoad(
        document.body,
        "https://unpkg.com/dompurify@3.4.11/dist/purify.min.js",
        () => {
          // @ts-expect-error - DOMPurify is not on the Window object
          window.DOMPurify.setConfig({
            ADD_ATTR: ["daa-ll", "daa-lh", "target"],
          });
          // @ts-expect-error - DOMPurify is not on the Window object
          window.DOMPurify.addHook("afterSanitizeAttributes", (node) => {
            if (node.hasAttribute("data-ll")) {
              node.setAttribute("daa-ll", node.getAttribute("data-ll"));
            }
          });
          restoreChatHistory();
        },
      );
    },
  );

  const panel = createTag("div", { class: "ai-assistant-panel" });
  const backdrop = createTag("div", {
    class: "chat-window-backdrop",
    "aria-hidden": true,
  });
  panel.appendChild(backdrop);

  const chatWindow = createTag("div", {
    class: "chat-window",
    id: CHAT_WINDOW_ID,
    role: "dialog",
    "aria-modal": "false",
    "aria-labelledby": CHAT_WINDOW_LABEL_ID,
  });
  ELEMENTS.CHAT_WINDOW = chatWindow;

  chatWindow.appendChild(createChatWindowHeader());
  const contentWrapper = createTag('div', { class: 'chat-window-content-wrapper' });
  const content = createTag("div", {
    class: "chat-window-content",
    role: "region",
    "aria-label": CHAT_WINDOW_CONTENT_LABEL,
    tabindex: '-1',
  });
  ELEMENTS.CHAT_WINDOW_CONTENT = content;
  // Keep the focus target after the transcript controls and outside the rewritten replies.
  const transcriptEnd = createTag('div', {
    class: 'chat-transcript-end',
    role: 'group',
    'aria-label': 'End of chat messages',
    tabindex: '-1',
  });
  ELEMENTS.CHAT_TRANSCRIPT_END = transcriptEnd;
  content.append(createSuggestedQuestionsSection(), transcriptEnd);
  const jumpButton = /** @type {HTMLButtonElement} */ (createTag('button', {
    class: 'chat-jump-to-latest',
    type: 'button',
    'aria-label': 'Jump to latest',
    'daa-ll': 'DevsiteAI Assistant:Jump to latest',
  }));
  jumpButton.hidden = true;
  jumpButton.appendChild(createTag('img', {
    src: '/hlx_statics/icons/chevron-down.svg',
    alt: '',
    'aria-hidden': 'true',
  }));
  ELEMENTS.CHAT_JUMP_TO_LATEST = jumpButton;
  contentWrapper.append(content, jumpButton);
  chatWindow.appendChild(contentWrapper);
  chatWindow.appendChild(createInputSection());

  // Scroll events alone do not cover reflow, restored messages, or streaming
  // content growing while the user is reading an earlier message.
  const resizeObserver = new ResizeObserver(updateChatScrollControls);
  resizeObserver.observe(content, { box: 'border-box' });
  let observedChildren = new Set();
  const observeContentChildren = () => {
    const children = new Set(content.children);
    observedChildren.forEach((child) => {
      if (!children.has(child)) resizeObserver.unobserve(child);
    });
    children.forEach((child) => {
      if (!observedChildren.has(child)) resizeObserver.observe(child, { box: 'border-box' });
    });
    observedChildren = children;
    updateChatScrollControls();
  };
  new MutationObserver(observeContentChildren).observe(content, { childList: true });
  observeContentChildren();
  jumpButton.addEventListener('click', jumpToLatest);

  panel.appendChild(createChatButton());
  panel.appendChild(chatWindow);

  // a11y: visually-hidden live regions for screen-reader announcements, kept
  // outside the toggled chat-window so they stay in the DOM (a live region
  // inside a `display:none` ancestor won't announce).
  panel.appendChild(createAnnouncerRegions());

  block.appendChild(panel);

  const contributors = document.querySelector("main .contributors-wrapper");
  const assistantWrapper = block.closest(".ai-assistant-wrapper");
  if (contributors && assistantWrapper) {
    contributors.prepend(assistantWrapper);
    // Set the initial state before first paint; waiting for the observer makes the launcher jump (CLS).
    const { top, bottom } = contributors.getBoundingClientRect();
    assistantWrapper.classList.toggle("ai-assistant-docked", top >= 0 && bottom <= window.innerHeight);
    // Keep help reachable when the feedback row scrolls away above the footer.
    const observer = new IntersectionObserver(([entry]) => {
      assistantWrapper.classList.toggle(
        "ai-assistant-docked",
        entry.isIntersecting && entry.intersectionRatio === 1,
      );
    }, { threshold: 1 });
    observer.observe(contributors);
  }

  ELEMENTS.CHAT_WINDOW_CONTENT?.addEventListener("scroll", onUserScroll);
  ELEMENTS.CHAT_BUTTON?.addEventListener("click", toggleChatWindow);
  ELEMENTS.CHAT_WINDOW_VIEW_TOGGLE?.addEventListener(
    "click",
    toggleChatWindowView,
  );
  ELEMENTS.CHAT_WINDOW_CLEAR_BUTTON?.addEventListener("click", () => {
    const dialog = createClearDialog();
    chatWindow.appendChild(dialog);
    /** @type {HTMLElement | null} */ (
      dialog.querySelector(".chat-window-dialog-cancel")
    )?.focus();
  });
  ELEMENTS.CHAT_WINDOW_CLOSE_BUTTON?.addEventListener(
    "click",
    toggleChatWindow,
  );
}
