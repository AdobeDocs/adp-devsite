export default function placeCanvasBlock(block) {
  const parentId = block.dataset.canvasParent;
  if (!parentId) return;

  const wrapper = block.parentElement;
  const section = block.closest('.section');
  // Containers are emitted before their children and loaded in document order.
  const parent = [...(section?.querySelectorAll('.canvas-layout[data-canvas-id]') || [])]
    .find((container) => container.dataset.canvasId === parentId);
  if (!parent || wrapper.contains(parent)) {
    // eslint-disable-next-line no-console
    console.warn('Canvas block could not find its layout parent:', parentId);
    return;
  }
  parent.append(wrapper);
}
