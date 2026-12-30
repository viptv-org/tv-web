The pinned Canvas renderer patch keeps existing pixels on a style change until
the same text is ready. A different title never inherits the previous glyphs.
Each label has at most one pending replacement. The renderer cancels obsolete
work and clears empty text. Source and distributed JavaScript
are patched together. `patch-package` applies it after installation; Canvas
browser tests exercise visible updates and resource cleanup.

Property-animation replacement also stops the retired controller. This keeps a
recycled card rail's zero-duration reset from being overwritten on later frames.

The pinned WebGL renderer 2.0.7 patch bounds each image-bitmap capability probe
and bitmap decoding at two seconds. Timed-out decodes release
late bitmap results. Blob decoding retains the image-element fallback, SVG
conversion retains its pixel fallback, and local image-element loads have a
bounded wait with object URL cleanup. The browser's global API remains intact.
Source, distributed JavaScript and internal decoder declarations are patched
together; focused tests exercise source and distribution, including the serialized
image-worker decoder.

Already-decoded ImageData bypasses image fetch/decode slots. Canvas uploads
those pixels synchronously during the tree update so focus backgrounds and baked
glyph colors reach the same painted frame. The upload retains memory guards and
source alpha; URL images retain their existing decode and upload bounds.
`canvas-manifest.json` records the pinned package integrity and patched source/
distribution hashes, checked by the local dependency integrity test.

The Canvas2D fast-path additions also avoid per-frame offscreen tint canvases for
white-RGB alpha fades, fix the `roundRect` fallback geometry for older WebKit
engines (such as PS4), fast-path solid/cached rounded surfaces without repeated
clips, draw Canvas text directly onto a right-sized canvas without a `getImageData`
round-trip, release retired shaders and bitmap/canvas surfaces deterministically,
keep bounded texture eviction enabled, and sleep when idle instead of polling at
15ms.

Fractional scaling can make an SVG edge change when its cached image arrives.
Small uncropped icons waiting for the three-per-frame cache budget share one
64×64 scratch canvas. Both draws use the same physical pixel dimensions.

The WebGL 2.0.7 SDF reader accepts the browser build's precomputed kerning
rows from `scripts/compact-font-data.ts`. It keeps typed layout tables and
materializes the original public pair list and lookup table only on inspection.
Unpacked atlas JSON still uses the upstream parser. The build test checks both
copies of the parser against every shipped font and checks the TV asset list.
