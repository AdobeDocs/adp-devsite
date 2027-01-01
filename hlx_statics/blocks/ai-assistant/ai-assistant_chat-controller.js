// @ts-check
import { aiApiClient } from "./ai-assistant_api-client.js";
import { ChatBubble } from "./ai-assistant_chat-bubble.js";
import { chatHistory } from "./ai-assistant_chat-history.js";
import { normalizeCitations } from "./ai-assistant_citations.js";
import {
  CHAT_BUBBLE_AI_LABEL,
  CHAT_BUBBLE_USER_LABEL,
  CHAT_BUTTON_LABEL_CLOSE,
  CHAT_BUTTON_LABEL_OPEN,
  CHAT_WINDOW_BUTTON_LABEL_EXPAND,
  CHAT_WINDOW_BUTTON_LABEL_RETURN_TO_COMPACT,
  CHAT_WINDOW_COMPACT_ICON_SRC,
  CHAT_WINDOW_DAA_LABEL_EXPAND,
  CHAT_WINDOW_DAA_LABEL_RETURN_TO_COMPACT,
  CHAT_WINDOW_EXPAND_ICON_SRC,
  ELEMENTS,
  GENERIC_ERROR_MESSAGE,
  INITIAL_SUGGESTED_QUESTIONS,
  SEND_ICON_SRC,
  STOP_ICON_SRC,
} from "./ai-assistant_constants.js";
import {
  hideSuggestedQuestions,
  showSuggestedQuestions,
  updateSuggestedQuestions,
} from "./ai-assistant_suggested-questions.js";
import { announce, setResponding } from "./ai-assistant_announcer.js";
import {
  refreshUserMessagePreviews,
  unobserveUserMessagePreviews,
} from "./ai-assistant_user-message-preview.js";

let userScrolledUp = false;
let lastScrollTop = 0;
let isResponding = false;
let pageIsInert = false;
let bodyOverflowBeforeExpansion = null;
let documentOverflowBeforeExpansion = null;
/** @type {Map<HTMLElement, boolean>} */
const backgroundInertStates = new Map();

/**
 * What the user was reading when the chat window last changed size: a bubble
 * plus how far into it (as a fraction of its height, so the anchor survives the
 * bubble reflowing to a new width), or no bubble when pinned to the bottom.
 * Kept across close/open because closing from expanded also changes width.
 * @type {{bubble: HTMLElement | null, ratio: number}}
 */
let chatScrollAnchor = { bubble: null, ratio: 0 };

/** Updates keyboard access and button visibility without changing streaming auto-scroll. */
export const updateChatScrollControls = () => {
  const container = ELEMENTS.CHAT_WINDOW_CONTENT;
  const button = /** @type {HTMLButtonElement | null} */ (ELEMENTS.CHAT_JUMP_TO_LATEST);
  if (!container || !button) return;

  const { scrollHeight, clientHeight, scrollTop } = container;
  const canScroll = clientHeight > 0 && scrollHeight > clientHeight;
  const tabIndex = canScroll ? 0 : -1;
  if (container.tabIndex !== tabIndex) container.tabIndex = tabIndex;

  const shouldShow = canScroll && scrollHeight - clientHeight - scrollTop > 100;
  if (button.hidden === !shouldShow) return;

  if (!shouldShow && document.activeElement === button) {
    ELEMENTS.CHAT_TRANSCRIPT_END?.focus({ preventScroll: true });
  }
  button.hidden = !shouldShow;
};

/**
 * Records the current scroll anchor. Uses offsetTop (relative to the
 * positioned content container) because, unlike bounding rects, it ignores the
 * window's scale transform.
 */
const captureChatScrollAnchor = () => {
  const container = ELEMENTS.CHAT_WINDOW_CONTENT;
  if (!container) return;
  const { scrollTop } = container;
  const bubble = /** @type {HTMLElement | undefined} */ (
    Array.from(container.querySelectorAll(".chat-bubble")).find(
      (/** @type {HTMLElement} */ el) => el.offsetTop + el.offsetHeight > scrollTop,
    )
  );
  chatScrollAnchor =
    userScrolledUp && bubble
      ? {
          bubble,
          ratio: Math.max(0, scrollTop - bubble.offsetTop) / (bubble.offsetHeight || 1),
        }
      : { bubble: null, ratio: 0 };
};

/**
 * Re-applies the recorded anchor after a layout change. Reading layout here
 * forces a synchronous reflow, so this can run right after the class change.
 */
const restoreChatScrollAnchor = () => {
  const container = ELEMENTS.CHAT_WINDOW_CONTENT;
  if (!container) return;
  const { bubble, ratio } = chatScrollAnchor;
  const anchored = !!bubble && container.contains(bubble);
  container.scrollTop = bubble && anchored
    ? bubble.offsetTop + ratio * bubble.offsetHeight
    : container.scrollHeight;
  // Keep the streaming auto-scroll state in sync so the resulting scroll event
  // isn't read as the user scrolling up.
  lastScrollTop = container.scrollTop;
  userScrolledUp = anchored;
  updateChatScrollControls();
};

/**
 * Makes everything outside the assistant inert while the expanded dialog is open.
 * @param {boolean} shouldBeInert
 */
const setPageBackgroundInert = (shouldBeInert) => {
  const assistantWrapper = ELEMENTS.CHAT_WINDOW?.closest(
    ".ai-assistant-wrapper",
  );
  if (!assistantWrapper || pageIsInert === shouldBeInert) return;

  if (shouldBeInert) {
    let branch = assistantWrapper;
    while (branch.parentElement) {
      const parent = branch.parentElement;
      Array.from(parent.children).forEach((sibling) => {
        if (sibling === branch) return;
        const element = /** @type {HTMLElement} */ (sibling);
        backgroundInertStates.set(element, element.inert);
        element.inert = true;
      });
      if (parent === document.body) break;
      branch = parent;
    }

    bodyOverflowBeforeExpansion = document.body.style.overflow;
    documentOverflowBeforeExpansion = document.documentElement.style.overflow;
    document.body.style.overflow = "hidden";
    document.documentElement.style.overflow = "hidden";
    pageIsInert = true;
    return;
  }

  backgroundInertStates.forEach((wasInert, element) => {
    element.inert = wasInert;
  });
  backgroundInertStates.clear();
  document.body.style.overflow = bodyOverflowBeforeExpansion ?? "";
  document.documentElement.style.overflow =
    documentOverflowBeforeExpansion ?? "";
  bodyOverflowBeforeExpansion = null;
  documentOverflowBeforeExpansion = null;
  pageIsInert = false;
};

/**
 * Switches the existing chat window between compact and expanded dialog layouts.
 * @param {boolean} isExpanded
 */
const setChatWindowExpanded = (isExpanded) => {
  const chatWindow = ELEMENTS.CHAT_WINDOW;
  const viewToggle = ELEMENTS.CHAT_WINDOW_VIEW_TOGGLE;
  const assistantWrapper = chatWindow?.closest(".ai-assistant-wrapper");
  if (!chatWindow || !viewToggle || !assistantWrapper) return;

  chatWindow.classList.toggle("expanded", isExpanded);
  assistantWrapper.classList.toggle("ai-assistant-expanded", isExpanded);
  chatWindow.setAttribute("aria-modal", String(isExpanded));
  const actionLabel = isExpanded
    ? CHAT_WINDOW_BUTTON_LABEL_RETURN_TO_COMPACT
    : CHAT_WINDOW_BUTTON_LABEL_EXPAND;
  viewToggle.setAttribute("aria-expanded", String(isExpanded));
  viewToggle.setAttribute("aria-label", actionLabel);
  viewToggle.setAttribute("title", actionLabel);
  viewToggle.setAttribute(
    "daa-ll",
    isExpanded
      ? CHAT_WINDOW_DAA_LABEL_RETURN_TO_COMPACT
      : CHAT_WINDOW_DAA_LABEL_EXPAND,
  );

  const icon = viewToggle.querySelector("img");
  if (icon) {
    icon.src = isExpanded
      ? CHAT_WINDOW_COMPACT_ICON_SRC
      : CHAT_WINDOW_EXPAND_ICON_SRC;
  }

  setPageBackgroundInert(isExpanded);
};

/**
 * Recompute Prism line-number rows after the assistant content has adopted its
 * new width. Two animation frames let the expanded/compact layout settle first.
 */
const resizeAssistantCodeBlockLineNumbersAfterLayout = () => {
  window.requestAnimationFrame(() => {
    window.requestAnimationFrame(() => {
      ChatBubble.resizeCodeBlockLineNumbers(ELEMENTS.CHAT_WINDOW_CONTENT);
    });
  });
};

/** @param {KeyboardEvent} e */
const escapeKeyHandler = (e) => {
  if (e.key === 'Escape') closeChatWindow();
};

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * Returns the currently visible, focusable descendants of a container, in DOM order.
 * @param {HTMLElement} container
 * @returns {HTMLElement[]}
 */
export const getFocusableElements = (container) =>
  Array.from(container.querySelectorAll(FOCUSABLE_SELECTOR)).filter(
    (/** @type {HTMLElement} */ el) =>
      el.offsetParent !== null &&
      window.getComputedStyle(el).visibility !== "hidden",
  );

/**
 * Wraps Tab/Shift-Tab at the boundaries of a container's focusable elements,
 * so focus cycles within it instead of escaping. Call this from a keydown
 * listener scoped to whatever should currently own the tab order (the chat
 * window, or an overlay like the clear-confirmation dialog).
 * @param {KeyboardEvent} e
 * @param {HTMLElement} container
 */
export const trapTabFocus = (e, container) => {
  if (e.key !== 'Tab') return;

  const focusable = getFocusableElements(container);
  if (focusable.length === 0) return;

  const first = focusable[0];
  const last = focusable[focusable.length - 1];

  if (e.shiftKey && document.activeElement === first) {
    e.preventDefault();
    last.focus();
  } else if (!e.shiftKey && document.activeElement === last) {
    e.preventDefault();
    first.focus();
  }
};

/** @param {KeyboardEvent} e */
const trapFocusHandler = (e) => {
  if (!ELEMENTS.CHAT_WINDOW) return;
  trapTabFocus(e, /** @type {HTMLElement} */ (ELEMENTS.CHAT_WINDOW));
};

/**
 * Handles scroll events in the chat window to detect when the user scrolls up or back to the bottom.
 * Sets/resets a flag to pause or resume auto-scrolling during streaming.
 * Uses scroll direction rather than absolute position so programmatic downward scrolls
 * during streaming don't mask the user's upward intent.
 *
 * @param {Event} event - The scroll event from the chat container element
 */
export const onUserScroll = (event) => {
  if (event.type !== "scroll" || !event.target) {
    return;
  }
  const container = /** @type {HTMLDivElement} */ (event.target);
  const distanceFromBottom =
    container.scrollHeight - container.clientHeight - container.scrollTop;
  const scrolledUp = container.scrollTop < lastScrollTop;
  lastScrollTop = container.scrollTop;

  if (userScrolledUp && distanceFromBottom < 10) {
    userScrolledUp = false;
  } else if (!userScrolledUp && scrolledUp && distanceFromBottom > 100) {
    userScrolledUp = true;
  }
  updateChatScrollControls();
};

/**
 * Scrolls the chat content area to the bottom.
 * @param {Object} [options]
 * @param {boolean} [options.force=false] - Scroll even if the user has scrolled up
 */
const scrollToBottom = ({ force = false } = {}) => {
  if (!ELEMENTS.CHAT_WINDOW_CONTENT) {
    return;
  }

  if (force || !userScrolledUp) {
    ELEMENTS.CHAT_WINDOW_CONTENT.scrollTop =
      ELEMENTS.CHAT_WINDOW_CONTENT.scrollHeight;
  }
};

/** Jumps to the end of the conversation and resumes following the response. */
export const jumpToLatest = () => {
  const container = ELEMENTS.CHAT_WINDOW_CONTENT;
  if (!container) return;
  userScrolledUp = false;
  container.scrollTo({ top: container.scrollHeight, behavior: 'instant' });
  lastScrollTop = container.scrollTop;
  updateChatScrollControls();
};

/**
 * @param {Partial<{delay: number}>} [options]
 */
const sendInitialMessages = ({ delay = 250 } = {}) => {
  hideSuggestedQuestions();
  updateSuggestedQuestions(INITIAL_SUGGESTED_QUESTIONS);
  window.setTimeout(() => {
    sendMessage({
      content: "Hello, welcome to Adobe Developer Website!",
      source: "ai",
      timestamp: null,
    });
  }, delay);
  window.setTimeout(() => {
    sendMessage({
      content: "What would you like to know today?",
      source: "ai",
      isContinuingConversation: true,
    });
  }, delay * 2);
  window.setTimeout(showSuggestedQuestions, delay * 3);
};

export const openChatWindow = () => {
  if (
    !ELEMENTS.CHAT_BUTTON ||
    !ELEMENTS.CHAT_WINDOW ||
    !ELEMENTS.CHAT_TEXTAREA
  ) {
    return;
  }

  setChatWindowExpanded(false);
  ELEMENTS.CHAT_WINDOW.classList.remove("instant-close");
  ELEMENTS.CHAT_BUTTON.classList.remove("instant-close");
  ELEMENTS.CHAT_BUTTON.setAttribute("aria-expanded", "true");
  ELEMENTS.CHAT_BUTTON.ariaLabel = CHAT_BUTTON_LABEL_CLOSE;
  ELEMENTS.CHAT_WINDOW.classList.add("show");
  ELEMENTS.CHAT_BUTTON.classList.add("hidden");

  // Code blocks in restored-history bubbles are decorated while the window is
  // hidden (scaled to 0), so Prism's line-number rows collapse onto line 1.
  // Recompute them once the open transition settles and the window has real
  // layout. transitionend is the precise signal; the timeout is a fallback in
  // case the transition is skipped (e.g. reduced motion / 0s duration).
  const chatWindow = ELEMENTS.CHAT_WINDOW;
  let fixedLineNumbers = false;
  const fixLineNumbers = (event) => {
    // transitionend bubbles, so ignore descendant transitions and only react to
    // the window's own transform settling (or the timeout, which has no event).
    if (event && (event.target !== chatWindow || event.propertyName !== "transform")) return;
    if (fixedLineNumbers) return;
    fixedLineNumbers = true;
    chatWindow.removeEventListener("transitionend", fixLineNumbers);
    ChatBubble.resizeCodeBlockLineNumbers(ELEMENTS.CHAT_WINDOW_CONTENT);
  };
  chatWindow.addEventListener("transitionend", fixLineNumbers);
  window.setTimeout(fixLineNumbers, 400);

  // Initial messages
  if (chatHistory.isEmpty()) {
    sendInitialMessages();
  }

  // Listen on the document so Escape still closes the chat if focus moves to
  // the non-focusable backdrop or another area outside the panel.
  document.addEventListener('keydown', escapeKeyHandler);
  ELEMENTS.CHAT_WINDOW?.parentElement?.addEventListener('keydown', trapFocusHandler);

  ELEMENTS.CHAT_TEXTAREA.focus();
  refreshUserMessagePreviews(ELEMENTS.CHAT_WINDOW_CONTENT);
  restoreChatScrollAnchor();
};

export const closeChatWindow = () => {
  const chatWindow = ELEMENTS.CHAT_WINDOW;
  const wasExpanded = chatWindow?.classList.contains("expanded");
  captureChatScrollAnchor();
  if (wasExpanded) {
    chatWindow.classList.add("instant-close");
    ELEMENTS.CHAT_BUTTON?.classList.add("instant-close");
  }

  setChatWindowExpanded(false);
  ELEMENTS.CHAT_BUTTON?.setAttribute("aria-expanded", "false");
  // @ts-expect-error - CHAT_BUTTON has to be defined for us to get this far
  ELEMENTS.CHAT_BUTTON.ariaLabel = CHAT_BUTTON_LABEL_OPEN;
  ELEMENTS.CHAT_BUTTON?.classList.remove("hidden");
  ELEMENTS.CHAT_WINDOW?.classList.remove("show");

  document.removeEventListener('keydown', escapeKeyHandler);
  ELEMENTS.CHAT_WINDOW?.parentElement?.removeEventListener('keydown', trapFocusHandler);

  if (wasExpanded) {
    ELEMENTS.CHAT_BUTTON?.focus();
  } else {
    focusChatButtonAfterClose();
  }
};

/**
 * Focuses the chat button once its visibility transition delay clears after close.
 */
const focusChatButtonAfterClose = () => {
  const chatWindow = ELEMENTS.CHAT_WINDOW;
  const btn = /** @type {HTMLElement | null} */ (ELEMENTS.CHAT_BUTTON);
  if (!chatWindow || !btn) return;

  const prefersReducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
  if (prefersReducedMotion) {
    btn.focus();
    return;
  }

  /** @param {TransitionEvent} event */
  const onTransitionEnd = (event) => {
    if (event.target !== chatWindow || event.propertyName !== 'transform') return;
    chatWindow.removeEventListener('transitionend', onTransitionEnd);
    if (!chatWindow.classList.contains('show')) {
      btn.focus();
    }
  };
  chatWindow.addEventListener('transitionend', onTransitionEnd);
};

export const clearConversation = () => {
  chatHistory.clear();
  hideSuggestedQuestions();
  unobserveUserMessagePreviews(ELEMENTS.CHAT_WINDOW_CONTENT);
  ELEMENTS.CHAT_WINDOW_CONTENT?.querySelectorAll(':scope > .chat-bubble').forEach((bubble) => {
    bubble.remove();
  });
  sendInitialMessages({ delay: 0 });
};

export const toggleChatWindow = () => {
  if (!ELEMENTS.CHAT_WINDOW) return;

  if (ELEMENTS.CHAT_WINDOW.classList.contains("show")) {
    closeChatWindow();
  } else {
    openChatWindow();
  }
};

export const toggleChatWindowView = () => {
  const chatWindow = ELEMENTS.CHAT_WINDOW;
  if (!chatWindow?.classList.contains("show")) return;

  captureChatScrollAnchor();
  setChatWindowExpanded(!chatWindow.classList.contains("expanded"));
  refreshUserMessagePreviews(ELEMENTS.CHAT_WINDOW_CONTENT);
  restoreChatScrollAnchor();
  resizeAssistantCodeBlockLineNumbersAfterLayout();
};

const showStopButton = () => {
  const btn = /** @type {HTMLButtonElement} */ (ELEMENTS.CHAT_SEND_BUTTON);
  const btnImage = btn.querySelector("img");
  const btnSpan = btn.querySelector("span");
  if (btnImage) {
    btnImage.src = STOP_ICON_SRC;
  }
  if (btnSpan) {
    btnSpan.textContent = "Stop response";
  }
  btn.classList.add("stop-mode");
  btn.setAttribute("aria-label", "Stop response");
  btn.disabled = false;
};

const hideStopButton = () => {
  const btn = /** @type {HTMLButtonElement} */ (ELEMENTS.CHAT_SEND_BUTTON);
  const btnImage = btn.querySelector("img");
  const btnSpan = btn.querySelector("span");
  if (btnImage) {
    btnImage.src = SEND_ICON_SRC;
  }
  if (btnSpan) {
    btnSpan.textContent = "";
  }
  btn.classList.remove("stop-mode");
  btn.setAttribute("aria-label", "Send message");
  btn.disabled =
    /** @type {HTMLTextAreaElement} */ (ELEMENTS.CHAT_TEXTAREA).value.trim() ===
    "";
};

/**
 * Gets the user's query, sends it to the AI, and displays the response.
 * @param {string} [messageContentOverride] - Optional message content; when provided, used instead of the textarea value
 * @param {string|null} [collectionId]
 */
export const handleUserQuery = async (
  messageContentOverride,
  collectionId = null,
) => {
  if (isResponding) return;

  userScrolledUp = false;
  lastScrollTop = 0;
  let messageContent = messageContentOverride;
  const textarea = /** @type {HTMLTextAreaElement} */ (ELEMENTS.CHAT_TEXTAREA);

  if (!messageContentOverride) {
    messageContent = textarea.value.trim();
    textarea.value = "";
    textarea.dispatchEvent(new Event("input"));
  }

  if (!messageContent) {
    return;
  }

  isResponding = true;

  hideSuggestedQuestions();

  // Clicking a suggested-question button then hides that button, which would
  // otherwise drop focus to the document body (the main browser window). Move
  // focus back into the chat window's input so keyboard/screen-reader users stay
  // oriented and can immediately type a follow-up. This mirrors where focus
  // already sits after a typed submission.
  textarea.focus();

  sendMessage({ content: messageContent, source: "user" });
  // a11y: confirm the message that was just sent. This matters most for
  // suggested-question clicks, where the sent text differs from the button's
  // short label and the user never typed it themselves.
  announce(`${CHAT_BUBBLE_USER_LABEL}: ${messageContent}`);

  const targetBubble = sendMessage({ content: "Thinking", source: "ai" });
  targetBubble.showThinking();
  // a11y: announce the "responding" state while thinking/streaming is active.
  setResponding(true);

  const showErrorMessage = (message = GENERIC_ERROR_MESSAGE) => {
    setResponding(false);
    targetBubble.hideThinking();
    targetBubble.hideStreamingCursor();
    targetBubble.clearSources();
    targetBubble.updateContent(message, { alert: true });
    responseContent = message;
    chatHistory.updateLast({ content: message, references: [], citations: [] });
    return;
  };

  let responseContent = "";
  /** @type {unknown[]} */
  const accumulatedCitations = [];
  // The backend sends `answerComplete`, then `followupQuestions`, then the
  // terminal `complete`. These flags let `onComplete` act as a safety net:
  // finalizing the bubble and falling back to default suggestions when those
  // earlier events don't arrive (e.g. an aborted stream).
  let answerFinalized = false;
  let followupsReceived = false;
  let terminalCompleted = false;

  const showFallbackSuggestions = () => {
    updateSuggestedQuestions(INITIAL_SUGGESTED_QUESTIONS);
    showSuggestedQuestions({ shouldScrollIntoView: !userScrolledUp });
  };

  // Marks the bubble complete: reveals the feedback/copy buttons, decorates code
  // blocks and persists the final content.
  const finalizeAnswer = () => {
    if (answerFinalized) return;
    answerFinalized = true;
    targetBubble.hideThinking();
    /** @type {import('./ai-assistant_citations.js').Source[]} */
    let references = [];
    /** @type {import('./ai-assistant_citations.js').Placement[]} */
    let placements = [];
    try {
      const citations = normalizeCitations(
        responseContent, accumulatedCitations, ChatBubble.parseMarkdown,
      );
      references = citations.references;
      placements = targetBubble.renderCitations(responseContent, citations);
    } catch (error) {
      console.error("[AI Assistant] Could not render inline citations:", error);
      placements = [];
      targetBubble.renderWithoutInlineCitations(responseContent, references);
    }
    targetBubble.completeBubble();
    chatHistory.updateLast({
      content: responseContent,
      references,
      citations: placements,
    });
    scrollToBottom();
  };

  // Ends the visible "responding" state: reverts the stop button to send,
  // clears the a11y busy indicator and announces the finished reply.
  let respondingEnded = false;
  const endResponding = () => {
    if (respondingEnded) return;
    respondingEnded = true;
    hideStopButton();
    setResponding(false);
    // a11y: announce the completed reply once, as plain text.
    const sourceCount = targetBubble.references?.length ?? 0;
    const sourceCue = sourceCount ? ` ${sourceCount} sources available.` : "";
    announce(`${CHAT_BUBBLE_AI_LABEL}: ${targetBubble.getPlainText()}${sourceCue}`);
  };

  showStopButton();

  await aiApiClient.query({
    query: messageContent,
    collectionId,
    sessionId: chatHistory.getSessionId(),
    callbacks: {
      onMetadata: (data) => {
        // Persist the session id so the next request continues the same Bedrock session.
        if (data.sessionId) {
          chatHistory.setSessionId(data.sessionId);
        }
        if (data.requestId) {
          chatHistory.updateLast({
            id: data.requestId,
            context: {
              query: messageContent,
              collectionId: data.collectionId ?? null,
            },
          });
          targetBubble.setMessageId(data.requestId);
        }
      },
      onContent: (data) => {
        if (!answerFinalized && data.text) {
          responseContent += data.text;
          targetBubble.hideThinking();
          targetBubble.showStreamingCursor();
          targetBubble.updateContent(responseContent);
          scrollToBottom();
        }
      },
      onCitation: (data) => {
        if (!answerFinalized) accumulatedCitations.push(data.citation);
      },
      // Fired once the answer text is complete, before the follow-up questions.
      onAnswerComplete: () => {
        if (answerFinalized || !responseContent) return;
        finalizeAnswer();
        endResponding();
        updateSuggestedQuestions(null);
        showSuggestedQuestions({ shouldScrollIntoView: !userScrolledUp });
      },
      // Fired with the backend-generated follow-up questions.
      onFollowupQuestions: (data) => {
        followupsReceived = true;
        const questions = (data.followupQuestions ?? [])
          .map(({ label, text }) => ({ label, question: text }))
          .filter(({ label, question }) => label && question);
        updateSuggestedQuestions(
          questions.length > 0 ? questions : INITIAL_SUGGESTED_QUESTIONS,
        );
      },
      // Terminal safety net: covers aborted/partial streams where
      // `answerComplete` never fired, and always reveals the suggestions.
      onComplete: () => {
        if (terminalCompleted) return;
        terminalCompleted = true;
        if (!responseContent && !answerFinalized) {
          answerFinalized = true;
          accumulatedCitations.length = 0;
          targetBubble.clearSources();
          targetBubble.hideThinking();
          targetBubble.hideStreamingCursor();
          responseContent = "_Response stopped by user._";
          targetBubble.updateContent(responseContent);
          chatHistory.updateLast({ content: responseContent, references: [], citations: [] });
          endResponding();
          showFallbackSuggestions();
          return;
        }
        finalizeAnswer();
        endResponding();
        if (!followupsReceived) {
          showFallbackSuggestions();
        } else {
          showSuggestedQuestions({ shouldScrollIntoView: !userScrolledUp });
        }
      },
      onError: (error) => {
        hideStopButton();
        accumulatedCitations.length = 0;
        answerFinalized = true;
        respondingEnded = true;
        terminalCompleted = true;
        // TODO: Log error somehow somewhere?
        console.error("[AI Assistant] Error:", error);
        showErrorMessage();
        showFallbackSuggestions();
      },
    },
  }).finally(() => {
    isResponding = false;
  });
};

/**
 * Keep the start of an expanded message, or the collapsed button, in the chat
 * viewport. Don't let streaming jump to the bottom while the reader is here.
 * @param {HTMLElement} target
 * @param {boolean} expanded
 */
const keepUserMessageInView = (target, expanded) => {
  const container = ELEMENTS.CHAT_WINDOW_CONTENT;
  if (!container) return;
  const targetRect = target.getBoundingClientRect();
  const viewport = container.getBoundingClientRect();
  const end = expanded ? targetRect.top + Math.min(targetRect.height, 24) : targetRect.bottom;
  if (targetRect.top < viewport.top || (expanded && end > viewport.bottom)) {
    container.scrollTop += targetRect.top - viewport.top;
  } else if (end > viewport.bottom) {
    container.scrollTop += end - viewport.bottom;
  }
  lastScrollTop = container.scrollTop;
  userScrolledUp = container.scrollHeight - container.clientHeight - lastScrollTop >= 10;
};

/**
 * @typedef {Object} SendMessageOptions
 * @property {boolean} [isContinuingConversation=false] - Set to `true` if the previous message was from the same source
 * @property {boolean} [shouldAppendToHistory=true] - Set to `false` when restoring history to avoid duplicating entries
 *
 * Sends a message to the content area and scrolls to the bottom. Also adds the message to the chat history.
 * @param {import('./ai-assistant_chat-history.js').ChatMessage & SendMessageOptions} options - The options for the message
 */
const sendMessage = ({
  id,
  content,
  source,
  isContinuingConversation = false,
  shouldAppendToHistory = true,
  timestamp = Date.now(),
  feedback,
  references,
  citations,
}) => {
  const bubble = new ChatBubble({
    id,
    content,
    source,
    isContinuingConversation,
    timestamp,
    feedback,
    references,
    citations,
    onUserMessageToggle: keepUserMessageInView,
  });

  if (shouldAppendToHistory) {
    chatHistory.add({
      id,
      content,
      source,
      timestamp,
    });
  }

  const contentContainer = ELEMENTS.CHAT_WINDOW_CONTENT;
  const insertBefore = ELEMENTS.CHAT_SUGGESTED_QUESTIONS;

  if (contentContainer) {
    // Basically we have to insert the new messages before the suggestion question section
    // but since this is used for initial messages and history restoration we need to check if the section exists
    if (insertBefore) {
      contentContainer.insertBefore(bubble.element, insertBefore);
    } else {
      contentContainer.appendChild(bubble.element);
    }
    if (source === "user") refreshUserMessagePreviews(bubble.element);
    scrollToBottom({ force: true });
  }

  return bubble;
};

export const restoreChatHistory = async () => {
  const messages = chatHistory.getAll();
  if (messages.length > 0) {
    for (const [
      index,
      { id, content, source, references, citations, timestamp, feedback },
    ] of messages.entries()) {
      const isLastOfGroup =
        index === messages.length - 1 || messages[index + 1]?.source !== source;
      sendMessage({
        id,
        content,
        source,
        timestamp: isLastOfGroup ? timestamp : null,
        isContinuingConversation:
          index > 0 && source === messages[index - 1]?.source,
        shouldAppendToHistory: false,
        feedback,
        references,
        citations,
      });
    }
    scrollToBottom({ force: true });
  }
  const lastMessage = chatHistory.getAll().pop();
  if (lastMessage?.source === "ai") {
    updateSuggestedQuestions(
      chatHistory.getSuggestedQuestions() ?? INITIAL_SUGGESTED_QUESTIONS,
    );
    showSuggestedQuestions();
  } else {
    hideSuggestedQuestions();
  }
};
