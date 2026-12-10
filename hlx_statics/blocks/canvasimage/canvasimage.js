import placeCanvasBlock from '../canvasstack/canvas-layout.js';

export default function decorate(block) {
  block.querySelectorAll('img').forEach((img) => img.setAttribute('loading', 'lazy'));
  placeCanvasBlock(block);
}
