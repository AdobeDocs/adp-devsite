import placeCanvasBlock from '../canvasstack/canvas-layout.js';

export default function decorate(block) {
  const { columns } = block.dataset;
  block.classList.add('canvas-layout');
  if (columns === '2' || columns === '4') block.classList.add(`canvasgrid-columns-${columns}`);
  placeCanvasBlock(block);
}
