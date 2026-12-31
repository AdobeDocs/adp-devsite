import decoratePreformattedCode, { applyLanguageDirectives, extractLanguageDirectives } from "../../components/code.js";
import { decorateButtons } from "../../scripts/lib-adobeio.js";
import { IS_DEV_DOCS } from "../../scripts/lib-helix.js";

/**
 * Decorates the tab block 
 * @param {*} block The text block element
 */

const createCodeBlock = (codeBlock, language) => {
  const preContainer = document.createElement('div');
  const pre = document.createElement('pre');
  if (language) {
    applyLanguageDirectives(pre, codeBlock, language);
  } else {
    const extracted = extractLanguageDirectives(codeBlock.closest('.tab-content, .sub-tab-content') || preContainer);
    if (extracted) {
      applyLanguageDirectives(pre, codeBlock, extracted);
    }
  }

  pre.innerHTML = codeBlock.outerHTML;
  preContainer.appendChild(pre);
  decoratePreformattedCode(preContainer);

  return preContainer;
}

const handleCode = (contentDiv) => {
  const codeBlock = contentDiv.querySelector('pre code');
  const isTable = contentDiv.querySelector('table');

  if (codeBlock && !isTable) {
    const language = contentDiv.querySelector('p')?.textContent.trim();
    const preContainer = createCodeBlock(codeBlock, language);
    contentDiv.innerHTML = preContainer.innerHTML;
  }
}

const createSubTabs = (table) => {
  const subTabsWrapper = document.createElement('div');
  subTabsWrapper.className = 'sub-tabs-wrapper';

  const subContentWrapper = document.createElement('div');
  subContentWrapper.className = 'sub-content-wrapper';

  let subTabCount = 0;

  table.querySelectorAll('tbody tr').forEach((row) => {
    const subTabTitle = row.querySelector('td:first-child')?.textContent.trim();
    const codeBlock = row.querySelector('pre code');
    const language = row.querySelector('p')?.textContent.trim();

    if (subTabTitle && codeBlock) {
      subTabCount++;

      const subTabButton = document.createElement('button');
      subTabButton.className = 'sub-tab-button';
      subTabButton.textContent = subTabTitle;
      subTabButton.setAttribute('data-sub-tab', `subTab${subTabCount}`);
      if (subTabCount === 1) subTabButton.classList.add('active');

      const subContentDiv = document.createElement('div');
      subContentDiv.className = 'sub-tab-content';
      subContentDiv.setAttribute('data-sub-tab-content', `subTab${subTabCount}`);

      const preContainer = createCodeBlock(codeBlock, language);
      subContentDiv.appendChild(preContainer);

      if (subTabCount === 1) subContentDiv.classList.add('active');

      subTabButton.addEventListener('click', () => {
        subTabsWrapper.querySelectorAll('.sub-tab-button').forEach((btn) => btn.classList.remove('active'));
        subContentWrapper.querySelectorAll('.sub-tab-content').forEach((content) => content.classList.remove('active'));

        subTabButton.classList.add('active');
        subContentDiv.classList.add('active');
      });

      subTabsWrapper.appendChild(subTabButton);
      subContentWrapper.appendChild(subContentDiv);
    }
  });

  table.remove();
  return { subTabsWrapper, subContentWrapper };
}

const createCardPanelsContent = (table) => {
  const cardPanelsContent = document.createElement('div');
  cardPanelsContent.className = 'card-panels-content';

  const rows = table.querySelectorAll(':scope > tbody > tr, :scope > tr');
  (rows.length ? rows : table.querySelectorAll('tr')).forEach((row) => {
    const card = document.createElement('div');
    card.className = 'card-panels-card';

    const [introCell, mediaCell, listCell] = row.querySelectorAll(':scope > td');

    if (introCell) {
      const intro = document.createElement('div');
      intro.className = 'card-panels-intro';

      const heading = introCell.querySelector('h1, h2, h3, h4');
      if (heading) {
        heading.classList.add('spectrum-Heading', 'spectrum-Heading--sizeL');
        intro.appendChild(heading);
      }

      introCell.querySelectorAll(':scope > p').forEach((p) => {
        p.classList.add('spectrum-Body', 'spectrum-Body--sizeM');
        intro.appendChild(p);
      });

      card.appendChild(intro);
    }

    const picture = mediaCell?.querySelector('picture');
    if (picture) {
      const media = document.createElement('div');
      media.className = 'card-panels-media';
      media.appendChild(picture);
      card.appendChild(media);
    }

    if (listCell) {
      const listSection = document.createElement('div');
      listSection.className = 'card-panels-list';

      const heading = listCell.querySelector('h1, h2, h3, h4');
      if (heading) {
        heading.classList.add('spectrum-Heading', 'spectrum-Heading--sizeL');
        listSection.appendChild(heading);
      }

      const ul = document.createElement('ul');
      ul.className = 'card-panels-list-items';

      listCell.querySelectorAll(':scope > ul > li').forEach((li) => {
        const link = li.querySelector('a');
        if (!link) return;

        const item = document.createElement('li');
        item.className = 'card-panels-item';

        const itemPicture = li.querySelector('picture');
        if (itemPicture) {
          const icon = document.createElement('span');
          icon.className = 'card-panels-icon';
          icon.appendChild(itemPicture);
          item.appendChild(icon);
        }

        const info = document.createElement('div');
        info.className = 'card-panels-info';
        info.appendChild(link);

        item.appendChild(info);
        ul.appendChild(item);
      });

      listSection.appendChild(ul);
      card.appendChild(listSection);
    }

    if (card.children.length) {
      card.style.setProperty('--card-panels-card-cols', card.children.length);
      cardPanelsContent.appendChild(card);
    }
  });

  table.remove();
  return cardPanelsContent;
};

export default async function decorate(block) {
  block.querySelectorAll(':scope > div > div > pre > code').forEach((code) => {
    const match = code.textContent.trim().match(/^(data-[^=]+)=(.*)$/);
    if (!match) return;
    const [, attr, value] = match;
    if (attr === 'data-orientation') {
      block.setAttribute('data-orientation', value.trim());
    } else if (attr === 'data-classname') {
      value.trim().split(/\s+/).filter(Boolean).forEach((cls) => block.classList.add(cls));
    }
  });

  const isCardPanels = block.classList.contains('card-panels');

  const dataOrientation = block.getAttribute('data-orientation');
  const orientation = dataOrientation || (block.classList.contains('vertical') ? 'vertical' : 'horizontal');
  if (!block.classList.contains(orientation)) {
    block.classList.add(orientation);
  }
  block.setAttribute('daa-lh', 'tab');

  const tabsWrapper = document.createElement('div');
  tabsWrapper.className = 'tabs-wrapper';

  const contentWrapper = document.createElement('div');
  contentWrapper.className = 'content-wrapper';

  let tabCount = 0;

  block.querySelectorAll(':scope > div').forEach((tab) => {
    const tabTitle = tab.querySelector('h2, h3, strong')?.textContent.trim();
    const tabImage = isCardPanels ? '' : (tab.querySelector('picture')?.outerHTML || '');
    const tabContent = tab.querySelector(':scope > div:last-child');

    if (tabTitle && tabContent) {
      tabCount++;

      const tabButton = document.createElement('button');
      tabButton.className = 'tab-button';
      tabButton.innerHTML = `
        ${tabImage ? `<div class="tab-icon">${tabImage}</div>` : ''}
        <span class="tab-title spectrum-Heading spectrum-Heading--sizeS">${tabTitle}</span>
      `;
      tabButton.setAttribute('data-tab', `tab${tabCount}`);
      if (tabCount === 1) tabButton.classList.add('active');

      const contentDiv = document.createElement('div');
      contentDiv.className = 'tab-content';
      contentDiv.setAttribute('data-tab-content', `tab${tabCount}`);
      contentDiv.innerHTML = tabContent.innerHTML;

      if (isCardPanels) {
        decorateButtons(contentDiv);
        contentDiv.querySelectorAll('table').forEach((table) => {
          const cardPanelsContent = createCardPanelsContent(table);
          contentDiv.appendChild(cardPanelsContent);
        });
      } else {
        if (block.classList.contains('vertical')) {
          const isAllowedParagraphNode = (node) => (
            (node.nodeType === Node.TEXT_NODE && !node.textContent.trim())
            || node.tagName === 'STRONG'
            || node.tagName === 'A'
            || node.tagName === 'BR'
          );

          contentDiv.querySelectorAll('p > strong > a, p > a > strong').forEach((el) => {
            const isStrongWrappingLink = el.tagName === 'A';
            const a = isStrongWrappingLink ? el : el.parentElement;
            const p = isStrongWrappingLink ? el.parentElement.parentElement : el.parentElement.parentElement;
            const isStandaloneInParagraph = Array.from(p.childNodes).every(isAllowedParagraphNode);

            if (isStrongWrappingLink) {
              const strong = el.parentElement;
              if (strong.childNodes.length === 1 && isStandaloneInParagraph) {
                a.innerHTML = `<span class="spectrum-Button-label">${a.innerHTML}</span>`;
                a.className = 'spectrum-Button spectrum-Button--fill spectrum-Button--accent spectrum-Button--sizeM';
                p.replaceChild(a, strong);
              }
            } else if (a.childNodes.length === 1 && isStandaloneInParagraph) {
              a.innerHTML = `<span class="spectrum-Button-label">${el.innerHTML}</span>`;
              a.className = 'spectrum-Button spectrum-Button--fill spectrum-Button--accent spectrum-Button--sizeM';
            }
          });
        }
        handleCode(contentDiv);

        contentDiv.querySelectorAll('table').forEach((table) => {
          const { subTabsWrapper, subContentWrapper } = createSubTabs(table);
          contentDiv.appendChild(subTabsWrapper);
          contentDiv.appendChild(subContentWrapper);
        });
      }

      if (tabCount === 1) contentDiv.classList.add('active');

      tabButton.addEventListener('click', () => {
        tabsWrapper.querySelectorAll('.tab-button').forEach((btn) => btn.classList.remove('active'));
        contentWrapper.querySelectorAll('.tab-content').forEach((content) => content.classList.remove('active'));

        tabButton.classList.add('active');
        contentDiv.classList.add('active');
        if (block.classList.contains('vertical') && tabsWrapper.scrollHeight > tabsWrapper.clientHeight) {
          const buttonTop = tabButton.offsetTop;
          const buttonBottom = buttonTop + tabButton.offsetHeight;
          if (buttonTop < tabsWrapper.scrollTop) {
            tabsWrapper.scrollTop = buttonTop;
          } else if (buttonBottom > tabsWrapper.scrollTop + tabsWrapper.clientHeight) {
            tabsWrapper.scrollTop = buttonBottom - tabsWrapper.clientHeight;
          }
        }
      });

      tabsWrapper.appendChild(tabButton);
      contentWrapper.appendChild(contentDiv);
    }
  });

  block.innerHTML = '';
  block.appendChild(tabsWrapper);
  block.appendChild(contentWrapper);
}
