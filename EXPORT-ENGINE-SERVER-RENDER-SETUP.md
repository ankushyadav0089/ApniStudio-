# Apni Studio — Backend Chromium Screenshot Provider (v1)

## Why this exists

The current browser export serializes the artboard into an SVG `<foreignObject>`, loads that SVG as an image, draws it into an HTML canvas, and reads pixels with `getImageData`/`toBlob`. The user's screenshot shows the document manifest and asset preflight complete (`privateAssetsResolved: 1`, `privateAssetsMissing: 0`, `unresolvedExternalReferences: 0`), but the final canvas is still not origin-clean. That is a browser security boundary in the SVG/foreignObject-to-canvas raster path, not a failed Media Library lookup.

This patch retains the browser renderer for fast origin-clean designs. If the browser renderer detects a tainted canvas or cannot rasterize the SVG, it sends the **already inlined self-contained artboard markup** to the authenticated Backend renderer. Backend Chromium captures the actual DOM element with Playwright's screenshot API, so it does not call `HTMLCanvasElement.toBlob()` or read pixels back from a tainted canvas.

## New technology

- `playwright@1.66.1` — launches Chromium and captures a locator screenshot into a Buffer. Apache-2.0.
- `sharp@0.35.6` — converts the Chromium PNG buffer into WebP. Apache-2.0; requires Node.js >=20.9.

No paid export API is used. Runtime CPU, memory, storage and hosting limits still apply.

## Security model

- Endpoint is protected by the existing `requireAuth` middleware.
- Project ID is verified against `projects.owner_id`; only the current owner's non-deleted Design project can be rendered.
- Client sends a self-contained HTML artboard snapshot, not a Cloudinary public ID or arbitrary proxy URL.
- Browser JavaScript is disabled in the renderer context.
- Service workers are blocked.
- All network requests other than `data:`, `blob:` and `about:blank` are aborted. Any blocked external asset is reported instead of silently omitted.
- Active content (`script`, iframe, object, embed, video, audio) and external CSS/image references are rejected.
- Render concurrency is limited to one per backend process; output dimensions and request body size are capped.
- The server never returns private Cloudinary signed delivery URLs.

## Apply and install

From Windows PowerShell, after extracting the ZIP:

```powershell
Set-ExecutionPolicy -Scope Process Bypass -Force

$zip = Get-ChildItem "$HOME\Downloads\ApniStudio-Server-Screenshot-Export-v1*.zip" |
    Sort-Object LastWriteTime -Descending |
    Select-Object -First 1
if (!$zip) { throw "Patch ZIP not found in Downloads." }

$temp = "$env:TEMP\ApniStudio-Server-Screenshot-Export-v1"
Remove-Item $temp -Recurse -Force -ErrorAction SilentlyContinue
Expand-Archive -LiteralPath $zip.FullName -DestinationPath $temp -Force

$installer = "$temp\ApniStudio-Server-Screenshot-Export-v1\Apply-ServerScreenshotExport-v1.ps1"
& $installer -EditorRoot "D:\ApniMotionStudio" -BackendRoot "D:\ApniMotionStudioBackend"
if (!$?) { throw "Patch installation failed." }

Set-Location "D:\ApniMotionStudioBackend"
npm install
npx playwright install chromium
npm run build

Set-Location "D:\ApniMotionStudio"
npm run build
```

Then run Backend and Editor in separate terminals:

```powershell
cd D:\ApniMotionStudioBackend
npm run dev
```

```powershell
cd D:\ApniMotionStudio
npm run dev
```

## Endpoint

`POST /api/exports/:projectId/render?format=png|jpg|webp&scale=1|2|3&quality=50..100`

Request body: `text/html` containing the already-inlined `.dse-editor-page` wrapper.

Response: private, no-store image binary. `X-ApniStudio-Render-Provider: backend-playwright` identifies server-rendered output.

## Current boundaries

- This v1 is a real backend screenshot provider and automatic fallback for the exact failure currently observed. It is not a complete renderer from raw Design JSON yet; the backend captures the editor's prepared artboard snapshot to preserve parity with the existing DOM design renderer.
- External resources that cannot be inlined by the browser are blocked by design. Add assets to Studio Media Library or embed fonts/resources before export.
- Playwright's browser binary must be installed for the environment where the Backend process runs. Installing it locally does not install it on a remote production host. Production deployment needs Chromium and its OS dependencies in that host's build image/container.
- No production deployment or live user-account export is claimed by this patch. Verify local builds and a real test design first.
