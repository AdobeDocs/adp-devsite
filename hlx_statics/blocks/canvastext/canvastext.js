import placeCanvasBlock from '../canvasstack/canvas-layout.js';

export default function decorate(block) {
  const slots = block.dataset.slots?.split(', ') || [];
  const row = block.firstElementChild;
  if (row) {
    const content = [...row.children].flatMap((cell, index) => {
      if (slots[index] !== 'paragraph') return [...cell.childNodes];
      const paragraph = document.createElement('p');
      paragraph.append(...cell.childNodes);
      return paragraph;
    });
    block.replaceChildren(...content);
  }
  placeCanvasBlock(block);
}
