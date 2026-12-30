import { ImageTexture, TextureType, type Texture } from "@solidtv/renderer-canvas";
import { CanvasRenderer, CanvasTexture } from "@solidtv/renderer-canvas/canvas";

type Quad = Parameters<CanvasRenderer["addQuad"]>[0];

function hasMutablePixels(texture: Texture) {
  if (texture.type === TextureType.color) return false;
  if (!(texture instanceof ImageTexture)) return true;
  const source = texture.props.src;
  if (!(source instanceof HTMLCanvasElement)) return false;
  const canvas = source as HTMLCanvasElement & { __sharedCanvas?: boolean; __physPx?: boolean };
  return !canvas.__sharedCanvas && !canvas.__physPx;
}

class Bounds {
  left = 0;
  top = 0;
  right = 0;
  bottom = 0;

  include(other: Bounds) {
    this.left = Math.min(this.left, other.left);
    this.top = Math.min(this.top, other.top);
    this.right = Math.max(this.right, other.right);
    this.bottom = Math.max(this.bottom, other.bottom);
  }

  intersects(other: Bounds) {
    return this.right > other.left && this.bottom > other.top &&
      this.left < other.right && this.top < other.bottom;
  }
}

class Paint extends Bounds {
  node!: Quad;
  texture!: Texture;
  dimensions?: Texture["dimensions"];
  coords?: Quad["textureCoords"];
  shaderKey?: string;
  x = 0;
  y = 0;
  w = 0;
  h = 0;
  clipX = 0;
  clipY = 0;
  clipW = 0;
  clipH = 0;
  clipped = false;
  tl = 0;
  tr = 0;
  bl = 0;
  br = 0;
  transformed = false;
  bakeDeferred = false;

  update(node: Quad, texture: Texture, ratio: number, damage: Bounds) {
    const { props, clippingRect: clip, renderBound: bound } = node;
    const { tx, ty, ta, tb, tc, td } = node.globalTransform!;
    const transformed = ta !== 1 || tb !== 0 || tc !== 0 || td !== 1;
    const unbounded = !bound || (props.shader !== null && props.shader.shaderKey !== "rounded");
    if (!unbounded && !this.bakeDeferred && !hasMutablePixels(texture) && !transformed && !this.transformed &&
        this.node === node && this.texture === texture && this.dimensions === texture.dimensions &&
        this.coords === node.textureCoords && this.shaderKey === props.shader?.valueKey &&
        this.x === tx && this.y === ty && this.w === props.w && this.h === props.h &&
        this.clipped === clip.valid && this.clipX === clip.x && this.clipY === clip.y &&
        this.clipW === clip.w && this.clipH === clip.h &&
        this.tl === node.premultipliedColorTl && this.tr === node.premultipliedColorTr &&
        this.bl === node.premultipliedColorBl && this.br === node.premultipliedColorBr) return;

    if (this.node) damage.include(this);
    this.node = node;
    this.texture = texture;
    this.dimensions = texture.dimensions;
    this.coords = node.textureCoords;
    this.shaderKey = props.shader?.valueKey;
    this.transformed = transformed;
    this.x = tx;
    this.y = ty;
    this.w = props.w;
    this.h = props.h;
    this.clipped = clip.valid;
    this.clipX = clip.x;
    this.clipY = clip.y;
    this.clipW = clip.w;
    this.clipH = clip.h;
    this.tl = node.premultipliedColorTl;
    this.tr = node.premultipliedColorTr;
    this.bl = node.premultipliedColorBl;
    this.br = node.premultipliedColorBr;
    if (unbounded) {
      this.left = this.top = 0;
      this.right = this.bottom = Infinity;
    } else {
      // Text and cached artwork snap their position and size separately in physical pixels.
      const pad = 1 + Math.max(Math.abs(ta) + Math.abs(tb), Math.abs(tc) + Math.abs(td));
      this.left = Math.floor(Math.min(bound.x1, bound.x2) * ratio - pad);
      this.top = Math.floor(Math.min(bound.y1, bound.y2) * ratio - pad);
      this.right = Math.ceil(Math.max(bound.x1, bound.x2) * ratio + pad);
      this.bottom = Math.ceil(Math.max(bound.y1, bound.y2) * ratio + pad);
    }
    damage.include(this);
  }
}

export class DamageCanvasRenderer extends CanvasRenderer {
  private readonly surface = this.options.canvas as HTMLCanvasElement;
  private readonly ctx = this.surface.getContext("2d")!;
  private readonly damage = new Bounds();
  private readonly paints: Paint[] = [];
  private count = 0;
  private lastWidth = 0;
  private lastHeight = 0;
  private surfaceInvalid = true;

  constructor(options: ConstructorParameters<typeof CanvasRenderer>[0]) {
    super(options);
    this.surface.addEventListener("contextrestored", () => {
      this.surfaceInvalid = true;
      this.stage.requestRender();
    });
  }

  override updateClearColor(color: number) {
    super.updateClearColor(color);
    this.surfaceInvalid = true;
  }

  override reset() {
    this.count = 0;
    this.damage.left = this.surface.width;
    this.damage.top = this.surface.height;
    this.damage.right = this.damage.bottom = 0;
  }

  override addQuad(node: Quad, texture = node.renderTexture!) {
    const index = this.count++;
    const paint = this.paints[index] ?? (this.paints[index] = new Paint());
    paint.update(node, texture, this.stage.pixelRatio, this.damage);
  }

  override render() {
    const { damage, paints, count, ctx, surface: { width, height } } = this;
    for (let i = count; i < paints.length; i++) damage.include(paints[i]);
    paints.length = count;
    const redrawAll = this.surfaceInvalid || width !== this.lastWidth || height !== this.lastHeight;
    this.surfaceInvalid = false;
    this.lastWidth = width;
    this.lastHeight = height;
    const x = Math.max(0, damage.left);
    const y = Math.max(0, damage.top);
    const w = Math.min(width, damage.right) - x;
    const h = Math.min(height, damage.bottom) - y;
    if (!redrawAll && (w <= 0 || h <= 0)) return;
    const partial = !redrawAll && (w < width || h < height);
    if (partial) {
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.beginPath();
      ctx.rect(x, y, w, h);
      ctx.clip();
    }
    try {
      super.reset();
      for (let i = 0; i < count; i++) {
        const paint = paints[i];
        if (partial && !paint.intersects(damage)) continue;
        const image = paint.texture.ctxTexture;
        if (image instanceof CanvasTexture) image.bakeDeferred = false;
        super.addQuad(paint.node, paint.texture);
        paint.bakeDeferred = image instanceof CanvasTexture && image.bakeDeferred;
      }
      super.render();
    } finally {
      if (partial) ctx.restore();
    }
  }
}
