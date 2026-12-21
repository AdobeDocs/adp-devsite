// @ts-check
import { createTag } from "../../scripts/lib-adobeio.js";

const MESSAGE_SELECTOR = ".chat-bubble-user > .chat-bubble-content > .chat-bubble-message-body > .chat-bubble-message";
const PREVIEW_LINES = 4;
const CHEVRON = `<svg class="chat-bubble-actions-icon" viewBox="0 0 20 20" aria-hidden="true" focusable="false"><path d="m5 8 5 5 5-5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

/** @type {WeakMap<Element, () => void>} */
const refreshers = new WeakMap();
const resizeObserver = new ResizeObserver((entries) => {
  // Updating a preview can resize the bubble. Write outside the observer loop.
  window.requestAnimationFrame(() => {
    entries.forEach(({ target }) => {
      if (target.isConnected) refreshers.get(target)?.();
    });
  });
});

/**
 * Write only the text that fits. A CSS clip alone could leave the rest of the
 * plain-text preview available to browser Find and assistive technology.
 * @param {HTMLElement} preview
 * @param {string} text
 */
function truncatePreview(preview, text) {
  const fits = (/** @type {string} */ value) => {
    preview.textContent = `${value.trimEnd()}…`;
    return preview.scrollHeight <= preview.clientHeight;
  };
  if (fits(text)) return;

  const chars = Array.from(text);
  let low = 0;
  let high = chars.length;
  while (high - low > 1) {
    const middle = Math.floor((low + high) / 2);
    if (fits(chars.slice(0, middle).join(""))) low = middle;
    else high = middle;
  }
  fits(chars.slice(0, low).join(""));
}

/**
 * Add an independent disclosure to a user message. The formatted message
 * remains measurable (but inert) when only the plain-text preview is shown.
 * @param {HTMLElement} message
 * @param {HTMLElement} actions
 * @param {string} id
 * @param {(target: HTMLElement, expanded: boolean) => void} [onToggle]
 * @returns {HTMLElement}
 */
export function createUserMessagePreview(message, actions, id, onToggle) {
  const body = createTag("div", { class: "chat-bubble-message-body" });
  const preview = createTag("p", { class: "chat-bubble-preview", hidden: "" });
  message.id = id;
  body.append(message, preview);

  const button = /** @type {HTMLButtonElement} */ (createTag("button", {
    class: "chat-bubble-disclosure",
    type: "button",
    "aria-controls": id,
    "aria-expanded": "false",
    hidden: "",
  }));
  const label = createTag("span");
  button.innerHTML = CHEVRON;
  button.prepend(label);
  actions.insertBefore(button, actions.querySelector(".chat-bubble-copy-status"));

  let userExpanded = false;
  let lastPreview = { text: "", width: 0, lineHeight: 0 };

  const refresh = () => {
    // The assistant restores history while closed. Measure after it opens;
    // innerText on a visibility:hidden message would return no preview text.
    if (getComputedStyle(body).visibility !== "visible" || !message.offsetWidth) return;

    const lineHeight = parseFloat(getComputedStyle(message).lineHeight);
    // offsetHeight is rounded and ignores the chat window's opening transform.
    const overflows = message.offsetHeight > Math.round(PREVIEW_LINES * lineHeight);
    const text = overflows ? message.innerText.trim() : "";
    const canCollapse = text.length > 0;
    const collapsed = canCollapse && !userExpanded;
    const hideButton = !canCollapse;

    if (button.hidden !== hideButton || message.inert !== collapsed) {
      button.hidden = hideButton;
      button.setAttribute("aria-expanded", String(!collapsed));
      label.textContent = collapsed ? "Show more" : "Show less";
      message.inert = collapsed;
      if (collapsed) message.setAttribute("aria-hidden", "true");
      else message.removeAttribute("aria-hidden");
      body.toggleAttribute("data-collapsed", collapsed);
      preview.hidden = !collapsed;
    }

    if (collapsed) {
      const width = preview.clientWidth;
      if (text !== lastPreview.text || width !== lastPreview.width || lineHeight !== lastPreview.lineHeight) {
        truncatePreview(preview, text);
        lastPreview = { text, width, lineHeight };
      }
    }
  };

  button.addEventListener("click", (event) => {
    userExpanded = !userExpanded;
    refresh();
    if (userExpanded && event.detail === 0) {
      // Start keyboard reading before any newly revealed links, not after them.
      message.tabIndex = -1;
      message.focus({ preventScroll: true });
      message.addEventListener("blur", () => message.removeAttribute("tabindex"), { once: true });
    } else if (!userExpanded) {
      button.focus({ preventScroll: true });
    }
    onToggle?.(userExpanded ? message : button, userExpanded);
  });

  refreshers.set(message, refresh);
  resizeObserver.observe(message);
  return body;
}

/** @param {ParentNode | null} root */
export function refreshUserMessagePreviews(root) {
  root?.querySelectorAll(MESSAGE_SELECTOR).forEach((message) => refreshers.get(message)?.());
}

/** @param {ParentNode | null} root */
export function unobserveUserMessagePreviews(root) {
  root?.querySelectorAll(MESSAGE_SELECTOR).forEach((message) => resizeObserver.unobserve(message));
}
