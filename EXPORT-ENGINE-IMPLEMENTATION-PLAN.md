# Apni Studio — Professional Export Engine

## Target architecture

The agreed target is a hybrid export system:

1. **Browser renderer** for fast local exports and immediate feedback.
2. **Backend renderer** for designs/assets that cannot be reliably exported in the user's browser, larger output sizes, and controlled batch rendering.
3. **Shared export contract** so both providers consume the same Design Document snapshot, asset manifest, dimensions, output format, scale, and quality settings.
4. **Owner-scoped asset resolution**. The client sends Studio media IDs, never arbitrary Cloudinary public IDs or arbitrary proxy URLs. The backend verifies `owner_id` and resolves the private Cloudinary asset itself.

## What this first foundation patch does

- Adds a typed export contract (`ExportFormat`, `ExportScale`, provider and manifest types).
- Builds the asset manifest from the saved Design Document instead of trusting only DOM attributes.
- Resolves current `mediaId` references and legacy saved image URLs through the authenticated `/api/media/:id/export` endpoint. Legacy URLs are matched one by one, so multiple images inside one platform element do not all get replaced with the same asset.
- Rewrites matching image/SVG/CSS references in the export clone to data URLs before rasterization.
- Removes the currently empty Pixi interaction canvas from the export clone. Design layers are rendered by the DOM/SVG overlays in the supplied editor source; the empty Pixi canvas is not an artwork layer and should not be snapshotted.
- Adds PNG, JPG and WebP output plus 1x / 2x / 3x scale controls.
- Preserves `exportDesignArtboardToPng()` as a backward-compatible wrapper.
- Keeps the existing private-media proxy route. It does not introduce arbitrary URL proxying.

## What is deliberately not claimed as complete yet

This patch is **Phase 1 / browser provider foundation**, not the finished hybrid backend renderer. The backend Chromium renderer is the next phase because it needs a dedicated render-only route, a one-time render ticket, a worker lifecycle, deployment configuration and server resource limits. Those pieces should be implemented and tested together rather than adding an endpoint that merely returns a placeholder or taking an unsafe screenshot of a logged-in session.

## Implementation plan

### Phase 1 — Shared contract and reliable browser export (this patch)
- Design Document is the source of truth.
- Resolve `mediaId` and legacy Media Library URLs before drawing.
- Support PNG/JPG/WebP and 1x/2x/3x.
- Keep the old PNG API for compatibility.
- Verify text, SVG, shapes, gradients, images, masks and platform elements in a browser regression matrix.

### Phase 2 — Backend Chromium renderer
- Add Playwright/Chromium to the backend as an optional provider.
- Add a render-only route with a short-lived, single-use ticket bound to the authenticated owner and project.
- Create a renderer page that uses the same Design Document and rendering components, not a hand-recreated approximation.
- Resolve media IDs server-side from `user_media` after owner verification; do not accept arbitrary remote URLs.
- Add bounded output dimensions, payload size, layer count, timeout, concurrency and memory limits.
- Return the rendered file or a job status for large renders.

### Phase 3 — Provider orchestration and parity
- Auto mode tries the browser provider for supported documents and uses the backend provider when the browser cannot safely rasterize the document.
- Make unsupported layers explicit (external embeds, video without poster, unlicensed/unavailable fonts), not silently missing.
- Compare browser and backend renders with golden test fixtures.

### Phase 4 — Professional controls
- Transparent background for PNG/WebP; selectable matte color for JPG.
- Quality settings for lossy formats.
- Export dimensions and preset sizes.
- Progress, retry, cancellation and export history where appropriate.

### Phase 5 — Reliability and performance
- Test 1x/2x/3x at multiple artboard sizes, including the 8192 px project limit.
- Avoid loading all large assets simultaneously; add concurrency and memory limits.
- Cache resolved private assets only within an owner-scoped request/job lifecycle.
- Add structured diagnostics without logging signed asset URLs or private image contents.

## Acceptance criteria

- Existing designs remain editable and load without migration.
- Every Studio Media layer uses its `mediaId` for export; URL matching is only a legacy compatibility path.
- Cross-user media IDs return 404/403 and never expose Cloudinary `public_id` or signed delivery URLs.
- PNG supports transparency; JPG uses a matte background; WebP is verified by the browser encoder.
- 2x and 3x exports use the requested pixel dimensions, not the editor zoom level.
- Selection handles, guides, hover controls and editor chrome are absent from output.
- Unsupported/cross-origin external resources produce a clear diagnostic; they are never silently omitted.

## Cost and constraints

The planned libraries (Playwright, Chromium, Sharp) are free/open-source software. That does not guarantee zero runtime cost: backend CPU, RAM, disk, bandwidth and deployment limits still apply. A free-tier host may need strict export size/concurrency caps or local-only rendering.

## Estimated delivery effort

The following is an engineering estimate for one developer working roughly 3–4 focused hours per day. It is not a guaranteed calendar deadline and assumes the current Editor/Backend builds can be restored from the local project roots.

| Phase | Estimate | Main output |
|---|---:|---|
| Phase 1 — Browser/export foundation | 2–4 working days | Shared contract, document manifest, PNG/JPG/WebP, scale controls |
| Phase 2 — Backend Chromium renderer | 5–7 working days | Authenticated render ticket, owner-scoped asset loading, bounded Playwright worker |
| Phase 3 — Hybrid provider routing | 3–4 working days | Browser-first plus server fallback and visual parity checks |
| Phase 4 — Professional export controls | 2–4 working days | Quality, background/matte, preset sizes, progress and retry |
| Phase 5 — Regression/performance hardening | 3–7 working days | Golden renders, large-canvas limits, failure diagnostics and load checks |

**Total estimate: 15–26 working days** at that daily effort. The actual duration may change after local production builds and browser regression tests.

## Current delivery boundary

This v1 ZIP is the first foundation/integration patch. It does not yet contain the Playwright/Chromium server renderer. Do not describe Hybrid fallback as complete until Phase 2 and Phase 3 are installed, deployed and tested. No new database table or migration is required for this first phase.
