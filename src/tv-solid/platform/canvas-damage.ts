import { ImageTexture, TextureType, type Texture } from "@solidtv/renderer-canvas";
import { CanvasRenderer, CanvasTexture } from "@solidtv/renderer-canvas/canvas";

type Quad = Parameters<CanvasRenderer["addQuad"]>[0];
type Preparation = { image: CanvasTexture; node: Quad; bytes: number; cancelled: boolean };
const MAX_PREPARATION_PIXELS = 384 * 1024;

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
  order = -1;
  previousOrder = -1;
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
  private radius = 0;

  expandRoundedEdge(damage: Bounds): boolean {
    const r = this.radius;
    if (!r || !this.intersects(damage)) return false;
    if (damage.left <= this.left && damage.right >= this.right &&
        damage.top <= this.top && damage.bottom >= this.bottom) return false;
    if ((damage.left >= this.left + r && damage.right <= this.right - r) ||
        (damage.top >= this.top + r && damage.bottom <= this.bottom - r)) return false;
    damage.include(this);
    return true;
  }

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
    const radii = !transformed && texture.type === TextureType.color &&
      props.shader?.shaderKey === "rounded" && props.shader.resolvedProps?.radius;
    this.radius = Array.isArray(radii) ? Math.ceil(Math.max(...radii) * ratio) : 0;
    if (unbounded) {
      this.left = this.top = 0;
      this.right = this.bottom = Infinity;
    } else {
      // Text and cached artwork snap their position and size separately in physical pixels.
      const pad = this.radius ? 0 : 1 + Math.max(Math.abs(ta) + Math.abs(tb), Math.abs(tc) + Math.abs(td));
      this.left = Math.floor(Math.min(bound.x1, bound.x2) * ratio - pad);
      this.top = Math.floor(Math.min(bound.y1, bound.y2) * ratio - pad);
      this.right = Math.ceil(Math.max(bound.x1, bound.x2) * ratio + pad);
      this.bottom = Math.ceil(Math.max(bound.y1, bound.y2) * ratio + pad);
      if (clip.valid && clip.w > 0 && clip.h > 0) {
        this.left = Math.max(this.left, Math.floor(clip.x * ratio) - 1);
        this.top = Math.max(this.top, Math.floor(clip.y * ratio) - 1);
        this.right = Math.min(this.right, Math.ceil((clip.x + clip.w) * ratio) + 1);
        this.bottom = Math.min(this.bottom, Math.ceil((clip.y + clip.h) * ratio) + 1);
      }
    }
    damage.include(this);
  }
}

export class DamageCanvasRenderer extends CanvasRenderer {
  private readonly surface = this.options.canvas as HTMLCanvasElement;
  private readonly ctx = this.surface.getContext("2d")!;
  private readonly damage = new Bounds();
  private readonly byNode = new Map<Quad, Paint>();
  private paints: Paint[] = [];
  private previous: Paint[] = [];
  private lastOrder = -1;
  private readonly wideImages = new Map<CanvasTexture, number>();
  private wideBytes = 0;
  private preparing?: Preparation;
  private workerFailed = false;
  private lastWidth = 0;
  private lastHeight = 0;
  private surfaceInvalid = true;
  private readonly restoreSurface = () => {
    this.surfaceInvalid = true;
    this.stage.requestRender();
  };

  constructor(options: ConstructorParameters<typeof CanvasRenderer>[0]) {
    super(options);
    this.surface.addEventListener("contextrestored", this.restoreSurface);
    this.stage.eventBus.on("criticalCleanup", this.clearWideImages);
    this.stage.eventBus.on("idle", () => {
      for (const image of this.wideImages.keys()) {
        if (!image.wideBakeBytes || !this.paints.some(p =>
          p.w === this.stage.viewportW && p.texture.ctxTexture === image
        )) this.releaseWideImage(image);
      }
    });
  }

  readonly clearWideImages = () => {
    if (this.preparing) this.preparing.cancelled = true;
    for (const image of this.wideImages.keys()) this.releaseWideImage(image);
  };

  disposeSurfaces() {
    this.surface.removeEventListener("contextrestored", this.restoreSurface);
    this.clearWideImages();
    this.paints.length = 0;
    this.previous.length = 0;
    this.byNode.clear();
  }

  override updateClearColor(color: number) {
    super.updateClearColor(color);
    this.surfaceInvalid = true;
  }

  override reset() {
    for (const image of this.wideImages.keys()) {
      if (!image.textureSource.renderable) this.releaseWideImage(image);
    }
    const spare = this.previous;
    this.previous = this.paints;
    this.paints = spare;
    this.lastOrder = -1;
    this.damage.left = this.surface.width;
    this.damage.top = this.surface.height;
    this.damage.right = this.damage.bottom = 0;
  }

  override addQuad(node: Quad, texture = node.renderTexture!) {
    const clip = node.clippingRect;
    if (clip.valid && clip.w === 0 && clip.h === 0) return;
    let paint = this.byNode.get(node);
    if (!paint) {
      paint = new Paint();
      this.byNode.set(node, paint);
    } else if (paint.order < this.lastOrder) {
      for (const earlier of this.paints) {
        if (earlier.previousOrder > paint.order && earlier.intersects(paint)) {
          this.damage.include(paint);
          break;
        }
      }
    } else {
      this.lastOrder = paint.order;
    }
    paint.previousOrder = paint.order;
    paint.order = this.paints.length;
    this.paints.push(paint);
    paint.update(node, texture, this.stage.pixelRatio, this.damage);
  }

  private releaseWideImage(image: CanvasTexture) {
    this.wideBytes -= this.wideImages.get(image)!;
    this.wideImages.delete(image);
    image.releaseWideBake();
  }

  private prepareIncoming(
    image: CanvasTexture, paint: Paint, width: number, height: number,
    sw: number, sh: number, limit: number,
  ) {
    if (this.preparing || this.workerFailed || this.paints[0].w !== paint.w ||
        this.paints[0].h !== paint.h || typeof OffscreenCanvas === "undefined" ||
        typeof ImageBitmapRenderingContext === "undefined") return;
    const worker = this.stage.txManager.imageWorkerManager;
    const source = image.unscaledBitmap;
    if (!worker?.worker || !source || source.width * source.height > MAX_PREPARATION_PIXELS) return;
    const bytes = width * height * 4;
    const reserve = bytes + source.width * source.height * 4;
    if (this.wideBytes + reserve > limit) return;
    const { memUsed, targetThreshold } = this.stage.txMemManager.getMemoryInfo();
    if (memUsed + reserve > targetThreshold) return;
    const { coords } = paint;
    const sx = (coords?.x1 ?? 0) * source.width;
    const sy = (coords?.y1 ?? 0) * source.height;
    const job: Preparation = { image, node: paint.node, bytes: reserve, cancelled: false };
    this.preparing = job;
    worker.scaleBitmap(source, sx, sy, sw, sh, width, height).then(bitmap => {
      try {
        const current = this.byNode.get(job.node);
        if (job.cancelled || current?.texture.ctxTexture !== image || current.coords !== coords ||
            current.w * this.stage.pixelRatio !== width || current.h * this.stage.pixelRatio !== height ||
            image.unscaledBitmap !== source || !image.textureSource.renderable) return;
        const memory = this.stage.txMemManager.getMemoryInfo();
        if (memory.memUsed + bytes > memory.targetThreshold) return;
        image.installWideBitmap(bitmap, sx, sy, sw, sh);
        this.wideImages.set(image, bytes);
        this.wideBytes += bytes;
      } finally {
        bitmap.close();
      }
    }).catch(() => { this.workerFailed = true; }).then(() => { this.preparing = undefined; });
  }

  private retainWideImage(image: CanvasTexture, paint: Paint, index: number): boolean {
    if (paint.w !== this.stage.viewportW || paint.x !== 0 || paint.y !== 0 ||
        paint.transformed || paint.texture.type !== TextureType.image ||
        hasMutablePixels(paint.texture) || this.preparing?.image === image) return false;
    // Pre-scaling a translucent image above existing pixels changes blend rounding.
    const blend = paint.tl >>> 24 !== 255 && (index !== 0 || this.stage.clearColor !== 0);
    const width = paint.w * this.stage.pixelRatio;
    const height = paint.h * this.stage.pixelRatio;
    const { dimensions, coords } = paint;
    if (!dimensions || !Number.isInteger(width) || !Number.isInteger(height)) return false;
    const sourceW = dimensions.w * (coords ? coords.x2 - coords.x1 : 1);
    const sourceH = dimensions.h * (coords ? coords.y2 - coords.y1 : 1);
    if (!CanvasTexture.needsPrescaling(sourceW, sourceH, width, height)) return false;
    const bytes = width * height * 4;
    const reserved = this.preparing?.bytes ?? 0;
    const limit = this.stage.options.textureMemory.criticalThreshold / 4 - reserved;
    if (width * height <= CanvasTexture.prescalePixelLimit || bytes > limit) return false;
    if (blend) {
      if (index === 1 && !this.wideImages.has(image)) {
        this.prepareIncoming(image, paint, width, height, sourceW, sourceH, limit);
      }
      return false;
    }
    const retained = this.wideImages.get(image);
    if (retained === bytes && image.wideBakeBytes === bytes) {
      this.wideImages.delete(image);
      this.wideImages.set(image, bytes);
      return true;
    }
    if (retained !== undefined) this.releaseWideImage(image);
    while (this.wideBytes + bytes > limit) {
      this.releaseWideImage(this.wideImages.keys().next().value!);
    }
    const { memUsed, targetThreshold } = this.stage.txMemManager.getMemoryInfo();
    if (memUsed + bytes + reserved > targetThreshold) return false;
    this.wideImages.set(image, bytes);
    this.wideBytes += bytes;
    return true;
  }

  override render() {
    const { damage, paints, previous, ctx, surface: { width, height } } = this;
    for (const paint of previous) {
      if (paints[paint.order] === paint) continue;
      if (this.preparing?.node === paint.node) this.preparing.cancelled = true;
      damage.include(paint);
      this.byNode.delete(paint.node);
    }
    previous.length = 0;
    const redrawAll = this.surfaceInvalid || width !== this.lastWidth || height !== this.lastHeight;
    this.surfaceInvalid = false;
    this.lastWidth = width;
    this.lastHeight = height;
    // A clip across a rounded path changes Canvas antialiasing at the boundary.
    if (!redrawAll && damage.right > damage.left && damage.bottom > damage.top) {
      let expanded;
      do {
        expanded = false;
        for (const paint of paints) if (paint.expandRoundedEdge(damage)) expanded = true;
      } while (expanded);
    }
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
      for (let i = 0; i < paints.length; i++) {
        const paint = paints[i];
        if (partial && !paint.intersects(damage)) continue;
        const image = paint.texture.ctxTexture;
        if (image instanceof CanvasTexture) {
          image.bakeDeferred = false;
          image.allowWideBake = this.retainWideImage(image, paint, i);
        }
        super.addQuad(paint.node, paint.texture);
        paint.bakeDeferred = image instanceof CanvasTexture && image.bakeDeferred;
        if (image instanceof CanvasTexture && image.allowWideBake && !image.wideBakeBytes) {
          this.releaseWideImage(image);
        }
      }
      super.render();
    } finally {
      if (partial) ctx.restore();
    }
  }
}
