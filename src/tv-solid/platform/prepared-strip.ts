import type { Node, RendererMain } from "@solidtv/renderer";

export function drawStrip(
  renderer: RendererMain,
  root: Node,
  gl: WebGLRenderingContext,
  top: number,
  height: number,
  width = renderer.canvas.width,
) {
  const canvas = renderer.canvas;
  if (gl.getParameter(gl.FRAMEBUFFER_BINDING)) return;
  const frame = gl.createFramebuffer(),
    target = gl.createTexture();
  const prior = gl.getParameter(gl.TEXTURE_BINDING_2D);
  const viewport = gl.getParameter(gl.VIEWPORT) as Int32Array;
  let restored = false;
  try {
    if (!frame || !target) return;
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
    gl.bindTexture(gl.TEXTURE_2D, target);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, target, 0);
    gl.bindTexture(gl.TEXTURE_2D, prior);
    restored = true;
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) return;
    gl.viewport(0, top + height - canvas.height, canvas.width, canvas.height);
    const { stream, ops, scene, backend } = renderer;
    stream.reset();
    ops.reset();
    scene.run(root.id);
    backend.beginFrame();
    backend.draw(stream, ops, renderer.clips);
    const pixels = new Uint8Array(width * height * 4);
    gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
    if (!gl.isContextLost()) return pixels;
  } finally {
    if (!restored) gl.bindTexture(gl.TEXTURE_2D, prior);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(viewport[0], viewport[1], viewport[2], viewport[3]);
    gl.deleteTexture(target);
    gl.deleteFramebuffer(frame);
  }
}

export function pixelAligned(canvas: HTMLCanvasElement, nativeSize: boolean) {
  const box = canvas.getBoundingClientRect();
  const dpr = window.devicePixelRatio || 1;
  if (nativeSize) {
    const factor = Math.round(box.width * dpr / canvas.width);
    if (factor < 1 || Math.abs(box.width * dpr - canvas.width * factor) > .001 ||
        Math.abs(box.height * dpr - canvas.height * factor) > .001) return false;
  }
  return box.width > 0 && box.height > 0 && [box.left, box.top, box.width, box.height].every(value => {
    const position = value * dpr;
    return Math.abs(position - Math.round(position)) < .001;
  });
}
