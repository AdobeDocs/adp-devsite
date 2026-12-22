import placeCanvasBlock from './canvas-layout.js';

export default function decorate(block) {
  const { surface } = block.dataset;
  block.classList.add('canvas-layout');
  if (surface === 'neutral' || surface === 'emphasized') block.classList.add(`canvasstack-${surface}`);
  placeCanvasBlock(block);
}
