import { imageDecodeSize } from "./platform/image-decode-size";
import { runtimeObserver } from "./platform/runtime-observation";
/**
 * Roku entry for the shared tv-web SolidTV application.
 *
 * The native host supplies the SceneGraph renderer and browser-shaped globals.
 * This entry only bridges the renderer API differences and starts the same
 * createRemoteTvApp component the browser entry uses.
 */
import "./platform/roku-shims";
import { createRenderer, Config } from "@solidtv/solid";
import * as SolidTV from "@solidtv/solid";
import { createElement, insertNode, setProp, tmTransaction } from "@roku-sdk/solid";
import { createComponent } from "solid-js";
import { setRendererStart } from "./renderer-clock";
import { createRemoteTvApp } from "./remote/App";
import { RemoteTvApi } from "./remote/api";
import type { Tokens } from "./remote/types";
import QRCode from "qrcode/lib/core/qrcode";
import { createRokuPlayer } from "./platform/roku-player";
import { applyCaptionAppearance, playbackStats } from "../../roku/src/roku/video";
import { NativeSync, motionRoot, modalRoot, opacityWithin } from "./platform/native-sync";
import { localNativeClip } from "./platform/native-clipping";
import { logoLayout } from "./platform/logo-layout";
import { imageSource, configureImageApiOrigin } from "./remote/image-source";
import { CompositorAnimation, compositorEasing, type MotionKey, type MotionFeedback } from "../../roku/src/roku/compositor-animation";
import { motionGroupGeometry } from "./platform/native-motion-geometry";
import { nativeVisualLayer } from "./platform/native-visual-layer";
import { nativePaintOrder } from "./platform/native-paint-order";
import { rokuTextPlacement } from "./platform/roku-text-placement";
import { wrapRokuText } from "./platform/roku-text-wrap";
import { modalPaintStack } from "./platform/modal-paint-stack";
import { createRokuSubtitleDelayPort, jsonDeviceStorage, jsonStringPort } from "../../roku/src/roku/device-storage";
import { configureSubtitleDelayPort } from "./remote/player/subtitle-delay-memory";
import { createRokuSessionStore } from "../../roku/src/roku/session-store";
import { probeRokuCapabilities } from "../../roku/src/roku/capabilities";

const API_ORIGIN = "https://beta-viptv.syek.tech";
configureImageApiOrigin(API_ORIGIN);
configureSubtitleDelayPort(createRokuSubtitleDelayPort());
const sessionStorage = jsonDeviceStorage<Tokens>("viptv-session", "tokens");
(globalThis as any).__viptvDevicePlaybackPort = jsonStringPort(
  jsonDeviceStorage<unknown>("viptv-playback", "settings-v1"),
);
(globalThis as any).__viptvProbeRokuCapabilities = probeRokuCapabilities;

const store = createRokuSessionStore(sessionStorage);

const api = new RemoteTvApi(API_ORIGIN, store, undefined, "roku");

Config.fontSettings = { fontFamily: "Onest", fontSize: 32 };
Config.animationsEnabled = true;
(SolidTV as any).setRendererFactory?.((settings: any, rootId: any) =>
  new (globalThis as any).__SolidTVRokuRenderer(settings, rootId),
);

const { renderer, render } = createRenderer(
  {
    appWidth: 1920,
    appHeight: 1080,
    deviceLogicalPixelRatio: 1,
    devicePhysicalPixelRatio: 1,
    clearColor: 0x00000000,
    targetFPS: 60,
    textBaselineMode: "linebox",
  },
  "app",
);

const native = renderer as any;

// The shared runtime passes a text spec object and expects { w, h }; the
// native renderer exposes the older positional measureText signature.
const nativeMeasure = native.measureText?.bind(native);
if (nativeMeasure) {
  native.measureText = (value: any, ...rest: any[]) => {
    if (value && typeof value === "object") {
      const measured = nativeMeasure(
        String(value.text ?? ""),
        value.fontFamily,
        value.fontWeight,
        value.fontSize ?? 32,
        value.letterSpacing ?? 0,
        value.maxWidth ?? 0,
      );
      let width = Number(measured?.width ?? measured?.w ?? 0);
      const text = String(value.text ?? "");
      const size = Number(value.fontSize ?? 32);
      if ((!width || !isFinite(width)) && text)
        width = Math.max(1, text.length * size * 0.55);
      const height = Number(measured?.height ?? measured?.h ?? value.lineHeight ?? value.fontSize ?? 32);
      return { ...measured, w: width, h: height, width, height };
    }
    return nativeMeasure(value, ...rest);
  };
}

// SceneGraph cannot upload raw ImageData/SVG data URIs at runtime. Until the
// platform image-effects adapter replaces those paths, use the packaged
// fallback poster so layout still renders.
const nativeTexture = native.createTexture?.bind(native);
if (nativeTexture) {
  native.createTexture = (type: any, props: any = {}) => {
    const src = props?.src;
    if (src && typeof src === "object" && "data" in src) {
      // Canvas-generated masks/shadows cannot be uploaded to SceneGraph. Keep
      // the host node transparent instead of showing the fallback poster over
      // the native labels.
      return nativeTexture(type, { ...props, src: "", w: src.width, h: src.height });
    }
    if (typeof src === "string" && src.startsWith("data:image/svg+xml")) {
      return nativeTexture(type, { ...props, src: "", w: props.w ?? 48, h: props.h ?? 48 });
    }
    return nativeTexture(type, props);
  };
}

// Native SceneGraph has no arbitrary WebGL shader pass. The platform effects
// adapter will replace these visuals; keep the node tree alive in the meantime.
native.registerShaderType = () => {};
native.registerShader = () => {};
native.createShader = () => null;

setRendererStart(native, performance.now());
(globalThis as any).__viptvCreatePlayer = createRokuPlayer;
(globalThis as any).__viptvApplyCaptionAppearance = applyCaptionAppearance;
(globalThis as any).__viptvNativePlaybackStats = playbackStats;

// The shared UI is drawn with SolidTV's renderer nodes, but the browser
// renderer's text/image visuals are not SceneGraph nodes. This bridge turns
// every shared TvText / TvView into a native Label / Rectangle / Poster in two
// ordered top-level layers. Native nodes are removed with their owning Solid
// nodes, and translations are re-synced after layout so centered groups and
// wrapped labels land on their real positions.
type NativeRecord = {
  kind: "label" | "rect" | "poster" | "qr";
  node: any;
  holder: any;
  visual: any;
  layer?: any;
  effect?: any;
  effectRadius?: number | number[];
  effectWidth?: number;
  effectColor?: string;
  key?: string;
  alpha?: number;
  fitWidth?: number;
  fitHeight?: number;
  fitY?: number;
  fitX?: number;
  ownAlpha?: number;
  loadedKey?: string;
  onLoad?: () => void;
  motion?: MotionGroup;
  sync: () => void;
  props?: { [name: string]: any };
  holderW?: number;
  holderH?: number;
};

function sameNativeValue(a: any, b: any): boolean {
  if (a === b) return true;
  if (Array.isArray(a) && Array.isArray(b) && a.length === b.length) {
    for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
    return true;
  }
  return false;
}

function writeNative(record: NativeRecord, visual: any, name: string, value: any) {
  const cache = record.props ?? (record.props = {});
  if (name in cache && sameNativeValue(cache[name], value)) return;
  cache[name] = Array.isArray(value) ? value.slice() : value;
  setProp(visual, name, value);
}

function sizeHolder(record: NativeRecord, width: number, height: number) {
  const holder = record.holder;
  if (!holder || (record.holderW === width && record.holderH === height)) return;
  record.holderW = width;
  record.holderH = height;
  holder.w = width;
  holder.h = height;
  holder.markTransform();
  holder.flush();
}

type MotionGroup = { root: any; layer: any; holder: any; clipper: any; references: number; members: { node: any; holder: any }[]; parent?: MotionGroup; key: any; paint?: (kind: string, child: any) => void };

const nativeRecords = new Map<any, NativeRecord>();
const nativeNow = () => performance.now();
const nativeSync = new NativeSync(nativeNow);
const motionGroups = new Map<any, Map<any, MotionGroup>>();

function applyNativeClip(holder: any, clip: number[] | false) {
  const previous = holder.clipping;
  if (clip === previous || (Array.isArray(clip) && Array.isArray(previous) &&
      clip.every((value, index) => value === previous[index]))) return;
  holder.clipping = clip;
  holder.flush();
}

function syncMotion(group: MotionGroup) {
  const holder = group.holder, clipper = group.clipper;
  const geometry = motionGroupGeometry(group.root, group.parent?.root);
  if (clipper.x !== geometry.clipX || clipper.y !== geometry.clipY || clipper.w !== geometry.width || clipper.h !== geometry.height || clipper.alpha !== geometry.inheritedAlpha) {
    clipper.x = geometry.clipX;clipper.y = geometry.clipY;clipper.w = geometry.width;clipper.h = geometry.height;clipper.alpha = geometry.inheritedAlpha;
    clipper.flush();
  }
  applyNativeClip(clipper, geometry.viewport);
  applyNativeClip(holder, geometry.localClip);
  const { x, y, alpha } = geometry;
  if (holder.x === x && holder.y === y && holder.alpha === alpha) return;
  holder.x = x;holder.y = y;holder.alpha = alpha;holder.flush();
}

function registerSync(node: any) {
  nativeSync.register(node, inherited => {
    motionGroups.get(node)?.forEach(group => syncMotion(group));
    const record = nativeRecords.get(node);
    if (record) syncHolder(record, inherited);
  });
}

function insertMotionMember(group: MotionGroup, member: { node: any; holder: any }, kind?: string) {
  if (group.paint && kind) group.paint(kind, member.holder.dom);
  else {
    let index = 0;
    while (index < group.members.length && nativePaintOrder(group.members[index].node, member.node) <= 0) index++;
    insertNode(group.holder.dom, member.holder.dom, group.members[index]?.holder.dom);
    group.members.splice(index, 0, member);
  }
}

function releaseGroup(group: MotionGroup) {
  if (--group.references > 0) return;
  const hooks = (group.holder as any).onDestroyHooks as Set<() => void> | undefined;
  group.holder.destroy();group.clipper.destroy();
  if (hooks) {
    for (const hook of [...hooks]) {
      try { hook(); } catch {}
    }
    hooks.clear();
  }
  const layers = motionGroups.get(group.root)!;
  layers.delete(group.key);
  if (!layers.size) {
    motionGroups.delete(group.root);
    if (!nativeRecords.has(group.root)) nativeSync.remove(group.root);
  }
  if (group.parent) {
    const index = group.parent.members.findIndex(member => member.holder === group.clipper);
    if (index >= 0) group.parent.members.splice(index, 1);
    releaseGroup(group.parent);
  }
}

function releaseMotion(record: NativeRecord) {
  const group = record.motion;record.motion = undefined;
  if (!group) return;
  const index = group.members.indexOf(record);
  if (index >= 0) group.members.splice(index, 1);
  releaseGroup(group);
}

function ensureMotionGroup(root: any, layer: any, key: any): MotionGroup {
  let layers = motionGroups.get(root);
  if (!layers) motionGroups.set(root, layers = new Map());
  const existing = layers.get(key);
  if (existing) return existing;
  const parentRoot = motionRoot(root.parentNode);
  const parent = parentRoot ? ensureMotionGroup(parentRoot, layer, key) : undefined;
  const holder = holderAt(root, Number(root.w) || 1, Number(root.h) || 1, true);
  const clipper = holderAt(root, 1920, 1080);
  const group: MotionGroup = { root, layer, key, holder, clipper, parent, references: 0, members: [],
    paint: layer === modalLayer ? modalPaintStack(holder.dom, () => createElement("group"), insertNode) : undefined };
  if (parent) { parent.references++;insertMotionMember(parent, {node:root,holder:clipper}); }
  else insertNode(layer, clipper.dom);
  insertNode(clipper.dom, holder.dom);
  layers.set(key, group);registerSync(root);syncMotion(group);
  return group;
}

function adoptMotion(record: NativeRecord, root: any, key = record.layer) {
  if (!root && !record.motion) return;
  if (record.motion?.root === root && record.motion?.key === key) return;
  if (root) {
    const group = ensureMotionGroup(root, record.layer, key);
    group.references++;insertMotionMember(group, record, record.kind);
    releaseMotion(record);record.motion = group;
  } else {
    insertNode(record.layer, record.holder.dom, record.motion?.clipper.dom);
    releaseMotion(record);
  }
}

(globalThis as any).__viptvCanNativeAnimate = (node: any, key: string, settings: any) =>
  !!compositorEasing(settings) && ['x', 'y', 'alpha'].includes(key) && !!motionGroups.get(node)?.size;

(globalThis as any).__viptvCreateNativeAnimation = (node: any, key: string, target: number, settings: any) => {
  const easing = compositorEasing(settings);
  if (!easing || !node.children?.length || !['x', 'y', 'alpha'].includes(key)) return;
  node.nativeMotionRoot = true;
  // Adopt before changing the model target so the compositor retains its live start.
  const walk = (current: any) => {
    const record = nativeRecords.get(current);
    if (record) syncHolder(record);
    for (const child of current.children ?? []) walk(child);
  };
  if (!node.nativeCompositorPrepared) { walk(node);node.nativeCompositorPrepared = true; }
  let groups = [...(motionGroups.get(node)?.values() ?? [])];
  if (!groups.length) return;
  const property = key as MotionKey;
  let alive = true, activeSerial = 0;
  const unlock = () => { for (const group of groups) group.holder.nativeMotionOwned?.delete(property); };
  const sink = {
    prepare() { groups = [...(motionGroups.get(node)?.values() ?? [])];for (const group of groups) { group.holder.nativeMotionOwned ??= new Set();group.holder.nativeMotionOwned.add(property); } },
    send(action: any, serial: number, _to: number, duration: number, ease: string, reply: (feedback: MotionFeedback) => void) {
      activeSerial = serial;
      const waiting = new Set(groups);
      let answered = false, anyPaused = false;
      const modelValue = Number(node[property]);
      groups.forEach(group => {
        if (group.holder.destroyed) {
          waiting.delete(group);
          return;
        }
        syncMotion(group);
        const nativeTarget = Number(group.holder[property]);
        const factor = property === 'x' && node.rtlResolved ? -1 : 1;
        const event = 'on' + property[0].toUpperCase() + property.slice(1) + 'State';
        const completeIfDone = (feedback: MotionFeedback) => {
          if (waiting.size || answered) return;
          answered = true;
          const value = factor ? modelValue + (feedback.value - nativeTarget) / factor : modelValue;
          const state = anyPaused ? 'paused' : 'stopped';
          if (state === 'stopped') unlock();
          reply({ ...feedback, state, value });
        };
        const hooks: Set<() => void> = ((group.holder as any).onDestroyHooks ??= new Set());
        const onDestroy = () => {
          hooks.delete(onDestroy);
          if (!alive || answered || serial !== activeSerial) return;
          waiting.delete(group);
          completeIfDone({ serial, state: 'stopped', value: nativeTarget });
        };
        hooks.add(onDestroy);
        setProp(group.holder.dom, event, (feedback: MotionFeedback) => {
          if (!alive || answered || serial !== activeSerial || feedback.serial !== serial || group.holder.destroyed) return;
          if (feedback.state !== 'stopped' && feedback.state !== 'paused') return;
          if (action !== 'pause' && feedback.state === 'paused') return;
          hooks.delete(onDestroy);
          anyPaused ||= feedback.state === 'paused';waiting.delete(group);
          completeIfDone(feedback);
        });
        setProp(group.holder.dom, property + 'Request', { serial, action, to: nativeTarget, duration: duration / 1000, easing: ease });
      });
      if (!waiting.size && !answered && alive && serial === activeSerial) {
        answered = true;
        unlock();
        reply({ serial, state: 'stopped', value: modelValue });
      }
    },
    dispose() {
      alive = false;
      for (const group of groups) if (!group.holder.destroyed)
        setProp(group.holder.dom, property + 'Request', {serial:-1,action:'stop'});
      unlock();
    },
  };
  return new CompositorAnimation(Number(node[property]), target, Math.max(0, settings.duration ?? 0), easing,
    value => { if (!node.destroyed) { node[property] = value;node.requestRender(); } }, sink);
};

const nativeFonts = new Map<string, any>();
let backdropLayer: any = null;
let backdropScrimLayer: any = null;
let visualLayer: any = null;
let chromeLayer: any = null;
let labelLayer: any = null;
let qrLayer: any = null;
let modalLayer: any = null;

function ensureLayers() {
  const root = (globalThis as any).__solidtvNativeRoot;
  if (!root || visualLayer) return root;
  const renderer = (globalThis as any).__rokuRenderer;
  if (renderer?.createNode && renderer.root) {
    // High zIndex keeps the native overlay above every shared host visual.
    // The renderer's reorder pass owns these containers, so they cannot be
    // pushed behind the shared tree when a late host visual is inserted.
    const backdrop = renderer.createNode({ w: 1920, h: 1080, zIndex: 8000 });
    backdrop.parent = renderer.root;
    backdropLayer = backdrop.dom;
    // The native Video plane belongs above the page background but below the
    // visual/chrome/text layers. Putting it at the root tail made it paint
    // over the player controls.
    (globalThis as any).__viptvVideoLayer = backdropLayer;
    const backdropScrim = renderer.createNode({ w: 1920, h: 1080, zIndex: 8500 });
    backdropScrim.parent = renderer.root;
    backdropScrimLayer = backdropScrim.dom;
    const visual = renderer.createNode({ w: 1920, h: 1080, zIndex: 9000 });
    visual.parent = renderer.root;
    visualLayer = visual.dom;
    const chrome = renderer.createNode({ w: 1920, h: 1080, zIndex: 9500 });
    chrome.parent = renderer.root;
    chromeLayer = chrome.dom;
    const text = renderer.createNode({ w: 1920, h: 1080, zIndex: 10000 });
    text.parent = renderer.root;
    labelLayer = text.dom;
    qrLayer = visualLayer;
    const modal = renderer.createNode({ w: 1920, h: 1080, zIndex: 11000 });
    modal.parent = renderer.root;
    modalLayer = modal.dom;
  } else {
    backdropLayer = createElement("group");
    insertNode(root, backdropLayer);
    backdropScrimLayer = createElement("group");
    insertNode(root, backdropScrimLayer);
    visualLayer = createElement("group");
    insertNode(root, visualLayer);
    chromeLayer = createElement("group");
    insertNode(root, chromeLayer);
    labelLayer = createElement("group");
    insertNode(root, labelLayer);
    qrLayer = createElement("group");
    insertNode(root, qrLayer);
    modalLayer = createElement("group");
    insertNode(root, modalLayer);
  }
  return root;
}

function holderAt(node: any, w: number, h: number, compositorHolder = false): any {
  const renderer = (globalThis as any).__rokuRenderer || (globalThis as any).__SolidTVRokuRenderer;
  const holder = renderer.createNode({ x: 0, y: 0, w, h, compositorHolder });
  holder.detachedVisualHolder = true;
  holder.parent = null;
  return holder;
}

function inheritedAlpha(node: any): number {
  let alpha = 1;
  let parent = node?.parentNode;
  while (parent) {
    const value = Number(parent.alpha);
    if (Number.isFinite(value)) alpha *= value;
    parent = parent.parentNode;
  }
  return Math.max(0, Math.min(1, alpha));
}

function syncHolder(record: NativeRecord, inherited?: number) {
  const node = record.node;
  const holder = record.holder;
  if (!holder) return;
  const rotation=Number(node.rotation)||0;
  if (holder.rotation !== rotation) {holder.rotation=rotation;holder.flush();}
  const modal = record.layer === modalLayer ? modalRoot(node) : undefined;
  const root = (motionRoot(node) ?? modal) as any;
  adoptMotion(record, root, modal ?? record.layer);
  applyNativeClip(holder, localNativeClip(node, root));
  const x = Math.round((Number(node.absX || 0) - (root ? Number(root.absX) || 0 : 0)) * 1000) / 1000;
  const y = Math.round((Number(node.absY || 0) - (root ? Number(root.absY) || 0 : 0)) * 1000) / 1000;
  if (holder.x !== x || holder.y !== y) {
    holder.x = x;
    holder.y = y;
    holder.markTransform();
    holder.flush();
  }
  const ownAlpha = Number(node.alpha);
  const alpha = root ? opacityWithin(node, root) :
    (inherited ?? inheritedAlpha(node)) * (Number.isFinite(ownAlpha) ? ownAlpha : (record.ownAlpha ?? 1));
  if (record.alpha !== alpha || holder.alpha !== alpha) {
    record.alpha = alpha;
    holder.alpha = alpha;
    holder.markTransform();
    holder.flush();
  }
}

function fontUri(family: string | undefined): string {
  const value = String(family ?? "Onest").toLowerCase();
  if (value.includes("bricolage")) return "pkg:/fonts/remote_bricolage_800.ttf";
  if (value.includes("onest")) {
    if (value.includes("700") || value.includes("tabular")) return "pkg:/fonts/remote_onest_700.ttf";
    if (value.includes("600")) return "pkg:/fonts/remote_onest_600.ttf";
    if (value.includes("500")) return "pkg:/fonts/remote_onest_500.ttf";
    return "pkg:/fonts/remote_onest_400.ttf";
  }
  return "pkg:/fonts/Roboto-Regular.ttf";
}

function hex(value: number): string {
  return "0x" + (value >>> 0).toString(16).toUpperCase().padStart(8, "0");
}

function rokuColor(value: any): string {
  if (typeof value === "number") return hex(value);
  if (typeof value !== "string" || !value) return "0xFFFFFFFF";
  if (value.charAt(0) === "#") {
    const raw = value.slice(1);
    const expanded =
      raw.length === 3
        ? raw.split("").map((c) => c + c).join("") + "ff"
        : raw.length === 4
          ? raw.split("").map((c) => c + c).join("")
          : raw.length === 6
            ? raw + "ff"
            : raw;
    return "0x" + expanded.toUpperCase();
  }
  const match = /^rgba?\(([^)]+)\)$/.exec(value);
  if (match) {
    const parts = match[1].split(",").map(Number);
    const alpha = parts.length > 3 ? Math.round(parts[3] * 255) : 255;
    return hex(((parts[0] & 255) << 24) | ((parts[1] & 255) << 16) | ((parts[2] & 255) << 8) | (alpha & 255));
  }
  return "0xFFFFFFFF";
}

function removeRecord(node: any) {
  const record = nativeRecords.get(node);
  if (!record) return;
  nativeRecords.delete(node);
  if (!motionGroups.has(node)) nativeSync.remove(node);
  try {
    const layer = record.layer || (record.kind === "label" ? labelLayer : record.kind === "qr" ? qrLayer : visualLayer);
    if (record.visual && record.holder?.dom)
      tmTransaction.removeNode(record.holder.dom, record.visual);
    if (record.holder) record.holder.destroy();
    releaseMotion(record);
    if (layer && record.holder?.dom) tmTransaction.removeNode(layer, record.holder.dom);
  } catch (error) {
    // The owning SceneGraph group may already have been removed.
  }
}

function fontFace(family: string | undefined, size: number): any {
  const uri = fontUri(family);
  const key = uri + "@" + size;
  let font = nativeFonts.get(key);
  if (!font) {
    // The host's loadFace publishes preUpdate before uri/size and keeps the
    // face measurable; a plain Font created before publication renders blank.
    font = (globalThis as any).__viptvRokuFont?.(family, size);
    if (!font) {
      const root = ensureLayers();
      font = createElement("font");
      setProp(font, "preUpdate", true);
      setProp(font, "uri", uri);
      setProp(font, "size", size);
      insertNode(root, font);
    }
    nativeFonts.set(key, font);
  }
  return font;
}

function moveLayer(record: NativeRecord, layer: any) {
  if (record.layer === layer) return;
  insertNode(layer, record.holder.dom);
  releaseMotion(record);
  record.layer = layer;
  syncHolder(record);
}

function markModal(node: any, modal: boolean) {
  if (!node || node.nativeModal === modal) return;
  node.nativeModal = modal;
  nativeSync.mark(node);
}

(globalThis as any).__viptvNativeText = (node: any, p: any) => {
  markModal(node, p.modal === true);
  try {
    if (!node) return;
    ensureLayers();
    let record = nativeRecords.get(node);
    const layer = p.modal === true ? modalLayer : labelLayer;
    if (!record || record.kind !== "label") {
      removeRecord(node);
      const label = node.claimVisual?.("label") ?? createElement("label");
      const holder = holderAt(node, 1, 1);
      insertNode(layer, holder.dom);
      insertNode(holder.dom, label);
      record = { kind: "label", node, holder, visual: label, layer, sync: () => syncHolder(record!) };
      nativeRecords.set(node, record);
      registerSync(node);
      syncHolder(record);
    }
    moveLayer(record, layer);
    record.ownAlpha = Number(p.alpha ?? 1);
    const label = record.visual;
    const size = Math.max(1, Math.round(Number(p.size) || 32));
    writeNative(record, label, "font", fontFace(p.font, size));
    const placement = rokuTextPlacement({
      width: p.width,
      textWidth: p.textWidth,
      maxLines: p.maxlines,
      align: p.align,
    });
    const labelWidth = placement.labelWidth;
    const multiline = Number(p.maxlines) > 1;
    let labelHeight = Math.max(1, Math.ceil(Number(p.height) || size));
    let text = String(p.text ?? "");
    if (multiline && labelWidth > 1 && text.length > 0) {
      // Roku's Label wrap behaves inconsistently across firmware builds; feed explicit newlines.
      const maxWidth = Math.max(1, Number(p.width) || labelWidth) * 0.98;
      const measureLine = (value: string) => {
        const fn = (globalThis as any).__viptvMeasureText;
        if (typeof fn === "function") {
          const width = Number(fn(value, p.font, size));
          if (width > 0) return width;
        }
        return value.length * size * 0.55;
      };
      const wrapped = wrapRokuText({
        text,
        maxWidth,
        maxLines: Math.max(1, Number(p.maxlines)),
        measure: measureLine,
      });
      text = wrapped.text;
      labelHeight = Math.max(labelHeight, Math.ceil(wrapped.lines.length * Number(p.lineHeight || size)) + 10);
      writeNative(record, label, "wrap", true);
      writeNative(record, label, "maxLines", wrapped.lines.length);
    }
    writeNative(record, label, "text", text);
    writeNative(record, label, "width", labelWidth);
    writeNative(record, label, "height", labelHeight);
    writeNative(record, label, "horizAlign", placement.align);
    writeNative(record, label, "translation", [placement.offsetX, 0]);
    writeNative(record, label, "vertAlign", "center");
    if (Number(p.maxlines) === 1) writeNative(record, label, "maxLines", 1);
    writeNative(record, label, "color", rokuColor(p.color ?? "#ffffff"));
    sizeHolder(record, labelWidth, labelHeight);
    syncHolder(record);
  } catch (error: any) {
    console.error("ROKU_NATIVE_TEXT_ERROR " + String(error?.stack || error));
  }
};

(globalThis as any).__viptvNativeTextRemove = (node: any) => {
  if (node) removeRecord(node);
};



function sameRadius(a: number | number[] | undefined, b: number | number[] | undefined): boolean {
  if (a === b) return true;
  if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}

function applyShape(record: NativeRecord, radius: number | number[], width: number, color: string) {
  if (!radius && !width) return clearEffect(record);
  if (!record.effect) {
    record.effect = createElement("effect");
    insertNode(record.visual, record.effect);
    setProp(record.visual, "effect", record.effect);
  }
  if (!sameRadius(record.effectRadius, radius)) {
    setProp(record.effect, "borderRadius", radius || 0);
    record.effectRadius = Array.isArray(radius) ? [...radius] : radius;
  }
  if (record.effectWidth !== width) {
    setProp(record.effect, "borderWidth", width);
    record.effectWidth = width;
  }
  if (width && record.effectColor !== color) {
    setProp(record.effect, "borderColor", color);
    record.effectColor = color;
  }
}

function clearEffect(record: NativeRecord) {
  if (!record.effect) return;
  try {
    tmTransaction.removeNode(record.visual, record.effect);
  } catch (error) {
    // Already removed.
  }
  try {
    setProp(record.visual, "effect", null);
  } catch (error) {
    // Optional field on this firmware.
  }
  record.effect = record.effectRadius = record.effectWidth = record.effectColor = undefined;
}

function renderQr(record: NativeRecord, uri: string, width: number, height: number) {
  const text = decodeURIComponent(uri.slice("data:image/x-viptv-qr,".length));
  const code: any = (QRCode as any).create
    ? (QRCode as any).create(text, { errorCorrectionLevel: "M" })
    : (QRCode as any)(text, { errorCorrectionLevel: "M" });
  const modules = code.modules;
  const size = Number(modules.size || (modules.size = Math.sqrt(modules.data.length)));
  const cell = Math.max(1, Math.floor(Math.min(width, height) / (size + 4)));
  const offsetX = Math.floor((width - cell * size) / 2);
  const offsetY = Math.floor((height - cell * size) / 2);
  if (!record.key || record.key !== text) {
    record.key = text;
    const previous = (record as any).qrGroup;
    if (previous) {
      try { tmTransaction.removeNode(record.visual, previous); } catch (error) { /* detached */ }
    }
    const group = createElement("group");
    insertNode(record.visual, group);
    (record as any).qrGroup = group;
    for (let row = 0; row < size; row++) {
      for (let col = 0; col < size; col++) {
        let dark = false;
        try {
          dark = typeof modules.get === "function" ? modules.get(row, col) : modules.data[row * size + col] === 1;
        } catch (error) {
          dark = false;
        }
        if (!dark) continue;
        const dot = createElement("rectangle");
        setProp(dot, "width", cell + 1);
        setProp(dot, "height", cell + 1);
        setProp(dot, "color", "0x000000FF");
        setProp(dot, "translation", [offsetX + col * cell, offsetY + row * cell]);
        insertNode(group, dot);
      }
    }
  }
}

function colorAlpha(value: any): number {
  const raw = String(value ?? "");
  if (!raw || raw === "transparent") return 0;
  const rgba = /rgba?\(([^)]+)\)/.exec(raw);
  if (rgba) {
    const parts = rgba[1].split(",").map((part) => Number(part.trim()));
    return parts.length === 4 ? Math.max(0, Math.min(1, parts[3])) : 1;
  }
  if (raw.startsWith("#")) {
    const hex = raw.slice(1);
    if (hex.length === 8)
      return parseInt(hex.slice(6, 8), 16) / 255;
    return 1;
  }
  return 1;
}

const nativeIconSizes = new Set([18, 22, 24, 28, 30, 48]);

function iconSource(svg: string, width: number, height: number): { uri: string; color: string } | undefined {
  const name = /data-icon="([^"]+)"/.exec(svg)?.[1];
  if (!name) return undefined;
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  const fill = /fill="([^"]+)"/.exec(svg)?.[1];
  const stroke = /stroke="([^"]+)"/.exec(svg)?.[1];
  const color =
    fill && fill !== "none"
      ? fill
      : stroke && stroke !== "none"
        ? stroke
        : "#FFFFFF";
  const dimensions = `${width}x${height}`;
  const sized =
    (nativeIconSizes.has(width) && height === width) || (width === 28 && height === 30)
      ? `-${dimensions}`
      : "";
  return { uri: "pkg:/assets/icons/" + slug + sized + ".png", color };
}

(globalThis as any).__viptvNativeVisual = (node: any, p: any) => {
  markModal(node, p.modal === true);
  try {
    if (!node) return;
    ensureLayers();
    const width = Math.max(1, Math.ceil(Number(p.w) || 1));
    const height = Math.max(1, Math.ceil(Number(p.h) || 1));
    const decode = imageDecodeSize(width, height, p.decodeWidth, p.decodeHeight);
    const rawSrc = typeof p.src === "string" ? p.src : p.texture?.src;
    const svg =
      typeof rawSrc === "string" && rawSrc.startsWith("data:image/svg+xml,")
        ? decodeURIComponent(rawSrc.slice("data:image/svg+xml,".length))
        : "";
    const icon = svg ? iconSource(svg, width, height) : undefined;
    const effectiveSrc = icon?.uri ?? (
      typeof rawSrc === "string" && /^https?:\/\//.test(rawSrc)
        ? imageSource(rawSrc, decode.width, decode.height, p.fit === "contain" ? "inside" : "cover")
        : rawSrc
    );
    const qr = typeof rawSrc === "string" && rawSrc.indexOf("data:image/x-viptv-qr,") === 0;
    const poster =
      !!icon ||
      (typeof rawSrc === "string" && rawSrc.length > 0 && !rawSrc.startsWith("data:"));
    const kind: NativeRecord["kind"] = qr ? "qr" : poster ? "poster" : "rect";
    const modal = p.modal === true;
    const fullScreenRect =
      kind === "rect" && width >= 1900 && height >= 1000 && !modal;
    const fillAlpha = colorAlpha(p.color) * (Number(p.alpha ?? 1) || 0);
    // Opaque page grounds would cover the separately layered backdrop art.
    if (fullScreenRect && (fillAlpha <= 0.001 || fillAlpha >= 0.999)) {
      removeRecord(node);
      return;
    }
    let record = nativeRecords.get(node);
    const band = nativeVisualLayer({kind, width, height, src: rawSrc, modal, focusRing: p.focusRing, paintBand: p.paintBand});
    const layer = band === "modal" ? modalLayer : band === "chrome" ? chromeLayer
      : band === "scrim" ? backdropScrimLayer : band === "backdrop" ? backdropLayer
      : band === "qr" ? qrLayer : visualLayer;
    if (!record || record.kind !== kind) {
      removeRecord(node);
      const holder = holderAt(node, width, height);
      insertNode(layer, holder.dom);
      const type = kind === "poster" ? "poster" : kind === "qr" ? "group" : "rectangle";
      const visual = node.claimVisual?.(type) ?? createElement(type);
      insertNode(holder.dom, visual);
      record = { kind, node, holder, visual, layer, sync: () => syncHolder(record!) };
      nativeRecords.set(node, record);
      registerSync(node);
      if (kind === "poster") writeNative(record, visual, "loadDisplayMode", p.fit === "contain" ? "scaleToFit" : p.fit === "cover" ? "scaleToZoom" : "scaleToFill");
      syncHolder(record);
    }
    moveLayer(record, layer);
    record.ownAlpha = Number(p.alpha ?? 1);
    const visual = record.visual;
    if (kind === "qr") {
      renderQr(record, String(rawSrc), width, height);
    } else if (kind === "poster") {
      const key = String(effectiveSrc);
      record.onLoad = p.onLoad;
      if (record.key !== key) {
        runtimeObserver()?.({phase:"image-start",at:performance.now(),node:node.id,width,height,decodeWidth:decode.width,decodeHeight:decode.height});
        record.key = key;
        record.loadedKey = undefined;
        record.fitWidth = undefined;
        record.fitHeight = undefined;
        record.fitY = undefined;
        record.fitX = undefined;
      }
      node.loadImage(visual, key, decode.width, decode.height, (poster: any) => {
        if (record!.key !== key) return;
        if (p.logo) {
          const bitmapWidth = Number(poster.bitmapWidth || 0);
          const bitmapHeight = Number(poster.bitmapHeight || 0);
          const geometry = logoLayout(width, height, bitmapWidth, bitmapHeight, p.centeredLogo);
          if (!geometry) return;
          {
            const fitWidth = geometry.width, fitHeight = geometry.height, fitY = geometry.y, fitX = geometry.x ?? 0;
            if (record!.fitWidth !== fitWidth || record!.fitHeight !== fitHeight || record!.fitY !== fitY || record!.fitX !== fitX) {
              record!.fitWidth = fitWidth;
              record!.fitHeight = fitHeight;
              record!.fitY = fitY;
              record!.fitX = fitX;
              writeNative(record!, visual, "width", fitWidth);
              writeNative(record!, visual, "height", fitHeight);
              writeNative(record!, visual, "translation", [fitX, fitY]);
            }
          }
        }
        if (record!.loadedKey !== key) {
          record!.loadedKey = key;
          runtimeObserver()?.({phase:"image-ready",at:performance.now(),node:node.id,width,height,decodeWidth:decode.width,decodeHeight:decode.height});
          record!.onLoad?.();
        }
      });
      writeNative(record, visual, "width", record.fitWidth ?? width);
      writeNative(record, visual, "height", record.fitHeight ?? height);
      if (p.logo)
        writeNative(record, visual, "translation", [record.fitX ?? 0, record.fitY ?? 0]);
      writeNative(record, visual, "blendColor", rokuColor(icon?.color ?? p.tint ?? "#FFFFFF"));
    } else if (kind === "rect") {
      let borderWidth = 0;
      let borderColor = "0xFFFFFFFF";
      if (svg && svg.indexOf("<rect") >= 0) {
        const stroke = /stroke=["']([^"']+)["']/.exec(svg)?.[1] ?? "#FFFFFF";
        const strokeOpacity = Number(/stroke-opacity=["']([^"']+)["']/.exec(svg)?.[1] ?? 1);
        borderColor = rokuColor(stroke);
        if (strokeOpacity < 1) {
          const base = parseInt(borderColor.slice(2), 16) >>> 0;
          borderColor = hex(((base & 0xffffff00) | Math.round(strokeOpacity * 255)) >>> 0);
        }
        borderWidth = Math.max(1, Number(/stroke-width=["']([^"']+)["']/.exec(svg)?.[1] ?? 1));
      }
      writeNative(record, visual, "color", rokuColor(p.color ?? "rgba(0,0,0,0)"));
      writeNative(record, visual, "width", record.fitWidth ?? width);
      writeNative(record, visual, "height", record.fitHeight ?? height);
      if (p.logo)
        writeNative(record, visual, "translation", [record.fitX ?? 0, record.fitY ?? 0]);
      const svgRadius = Number(/data-radius="([\d.]+)"/.exec(svg)?.[1] ?? 0);
      // SceneGraph draws the stroke outside the rectangle. Inset its path so
      // clipped shelves and fields retain their complete outer edge.
      if (borderWidth || record.effectWidth) {
        writeNative(record, visual, "width", Math.max(1, width - 2 * borderWidth));
        writeNative(record, visual, "height", Math.max(1, height - 2 * borderWidth));
        writeNative(record, visual, "translation", [borderWidth, borderWidth]);
      }
      applyShape(record, borderWidth ? Math.max(0, svgRadius - borderWidth) : p.radius, borderWidth, borderColor);
    }
    if (kind === "poster") applyShape(record, p.radius, 0, "0x00000000");
    sizeHolder(record, width, height);
    syncHolder(record);
  } catch (error: any) {
    console.error("ROKU_NATIVE_VISUAL_ERROR " + String(error?.stack || error));
  }
};

(globalThis as any).__viptvNativeVisualRemove = (node: any) => {
  if (node) removeRecord(node);
};

(globalThis as any).__viptvMarkNativeSync = (node: any, kind?: string) => {
  if (motionGroups.has(node) && (kind === "position" || kind === "alpha")) nativeSync.markShallow(node);
  else nativeSync.mark(node);
};
(globalThis as any).__viptvHasNativeSync = () => nativeSync.pending;
(globalThis as any).__viptvSyncOverlays = (deadline: number) => nativeSync.flush(deadline);

try {
  render(() => createComponent(createRemoteTvApp(api, "roku"), {}));
} catch (error: any) {
  console.error("ROKU_RENDER_ERROR " + String(error?.stack || error));
}

