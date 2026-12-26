type InlineSvgStop = { color?: unknown; position?: unknown };

export type InlineSvgLayer = {
  id?: string;
  fill?: string;
  fillMode?: string;
  gradientType?: string;
  gradientAngle?: number;
  gradientStops?: InlineSvgStop[];
  gradientStart?: string;
  gradientEnd?: string;
  platformSvgRecolorEnabled?: boolean;
};

const PLATFORM_HTML_CSP = "default-src 'none'; img-src data: blob:; media-src data: blob:; style-src 'unsafe-inline'; font-src data:;";

// Keep this base stylesheet identical to the Element Maker live preview so the
// canvas iframe and the preview panel render the same HTML + CSS source equally.
const PLATFORM_PREVIEW_BASE_CSS = `
  @keyframes pv-rotate{from{transform:rotateX(-22deg) rotateY(0)}to{transform:rotateX(-22deg) rotateY(360deg)}}
  *{box-sizing:border-box}html,body{margin:0;min-height:100%;font-family:Inter,Arial,sans-serif;color:#24324a}
  body{padding:18px;background:#f4f6fa}img,svg,video{max-width:100%;height:auto}pre{white-space:pre-wrap;overflow-wrap:anywhere;font:12px/1.55 Consolas,monospace;color:#334155}
  .pv-card{max-width:360px;margin:20px auto;background:#fff;border:1px solid #e5eaf2;border-radius:16px;padding:20px;box-shadow:0 12px 32px #17233b12}
  .pv-muted{color:#8793a5;font-size:12px}.pv-title{font-size:18px;font-weight:800;margin:0 0 8px}.pv-table{width:100%;border-collapse:collapse;background:#fff}.pv-table td,.pv-table th{border:1px solid #e6eaf0;padding:8px;text-align:left;font-size:12px}
  .pv-bars{display:flex;align-items:end;gap:10px;height:170px;padding:16px;background:#fff;border-radius:12px}.pv-bar{flex:1;min-width:10px;border-radius:6px 6px 0 0;background:#2874f0;position:relative}.pv-bar span{position:absolute;top:calc(100% + 6px);left:50%;transform:translateX(-50%);font-size:10px;white-space:nowrap;color:#65738a}
  .pv-input{display:block;width:100%;margin:8px 0;padding:9px;border:1px solid #dce2eb;border-radius:7px;background:#f9fafc}
  .pv-category-card{max-width:560px;margin:0 auto;padding:14px;background:#fff;border:1px solid #e4e9f1;border-radius:16px;box-shadow:0 12px 30px #14213b12}
  .pv-category-kicker{display:block;margin-bottom:10px;font-size:9px;font-weight:800;letter-spacing:.1em;color:#8190a6;text-transform:uppercase}
  .pv-center-stage{min-height:210px;display:grid;place-items:center;background:#f7f9fc;border:1px dashed #d8e0eb;border-radius:12px}
  .pv-main-image{display:block;width:100%;max-height:320px;object-fit:contain;border-radius:10px;background:#eef2f7}
  .pv-photo-placeholder{min-height:210px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;background:linear-gradient(135deg,#eaf0fa,#f8f1e8 55%,#e8f7f3);color:#64748b;font-size:13px;width:100%}
  .pv-frame{margin:10px auto;max-width:360px;padding:10px;background:#fff;border:1px solid #d8dee8;box-shadow:0 10px 28px #15223b20}
  .pv-frame-inner{min-height:180px;display:grid;place-items:center;overflow:hidden;background:#edf1f6}
  .pv-frame-inner img{width:100%;height:100%;object-fit:cover}
  .pv-frame-placeholder{width:100%;min-height:180px;display:grid;place-items:center;color:#8b98aa;background:repeating-linear-gradient(45deg,#eef2f7,#eef2f7 10px,#f8fafc 10px,#f8fafc 20px)}
  .pv-grid-stage{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;padding:12px;background:#f1f5f9;border-radius:12px}
  .pv-grid-cell{min-height:68px;display:grid;place-items:center;overflow:hidden;background:#fff;border:1px solid #dce4ee;color:#68768b;font-size:12px}
  .pv-grid-cell img{width:100%;height:100%;object-fit:cover}
  .pv-device{width:210px;max-width:100%;margin:12px auto;padding:9px;border-radius:28px;background:#1f2937;box-shadow:0 14px 30px #18243b35}
  .pv-device--tablet{width:290px;border-radius:22px}.pv-device--laptop,.pv-device--browser{width:320px;border-radius:13px}.pv-device--billboard,.pv-device--packaging{width:300px;border-radius:10px}
  .pv-phone-screen{min-height:280px;overflow:hidden;border-radius:20px;background:#fff;padding:12px}.pv-device--tablet .pv-phone-screen{min-height:240px}.pv-device--laptop .pv-phone-screen,.pv-device--browser .pv-phone-screen{min-height:170px;border-radius:6px}
  .pv-phone-notch{width:54px;height:7px;margin:0 auto 12px;border-radius:8px;background:#202938}.pv-phone-content{display:grid;gap:10px;padding:10px}.pv-phone-content>div{height:28px;border-radius:7px;background:#e8edf5}.pv-phone-content img{width:100%;max-height:180px;object-fit:contain}
  .pv-video-placeholder{width:100%;min-height:130px;display:grid;place-items:center;gap:8px;background:#17243a;color:white;border-radius:12px;font-size:26px}.pv-video-placeholder span{font-size:12px}
  .pv-animation-stage{min-height:210px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;background:#f4f7fb;border-radius:12px}.pv-animation-stage span{font-weight:750}.pv-animation-stage small{font-size:11px;color:#748197}
  .pv-animation-object{width:66px;height:66px;border-radius:18px;background:var(--animation-color,#2874f0);box-shadow:0 12px 24px #2874f044}
  .pv-audio-card{padding:18px;border-radius:14px;background:#fff;border:1px solid #e5eaf1;text-align:center}.pv-audio-art{width:62px;height:62px;display:grid;place-items:center;margin:0 auto 10px;border-radius:16px;background:#e9efff;color:#2874f0;font-size:30px}.pv-wave{height:54px;display:flex;align-items:center;justify-content:center;gap:3px;margin:12px 0}.pv-wave i{width:4px;border-radius:5px;background:#2874f0}.pv-audio-card audio{width:100%}
  .pv-form-card{max-width:400px;margin:0 auto;padding:16px;border:1px solid #e3e9f1;border-radius:13px;background:#fff}.pv-form-card label{display:block;font-size:12px;font-weight:650}.pv-demo-button{margin-top:8px;padding:10px 16px;border:0;border-radius:8px;background:#2874f0;color:#fff;font-weight:700}
  .pv-sheet-wrap{overflow:auto;background:#fff;border:1px solid #e5eaf1;border-radius:10px}.pv-sheet-title{padding:10px 12px;font-weight:800}.pv-sheet{min-width:300px}.pv-striped tbody tr:nth-child(even){background:#f4f7fb}
  .pv-pie-layout{display:flex;align-items:center;justify-content:center;gap:18px;flex-wrap:wrap}.pv-pie{width:130px;height:130px;border-radius:50%}.pv-pie-layout ul{margin:0;padding:0;list-style:none;font-size:11px}.pv-pie-layout li{display:flex;align-items:center;gap:6px;margin:6px 0}.pv-pie-layout li i{width:8px;height:8px;border-radius:50%}
  .pv-chart-card{padding:12px;background:#fff;border:1px solid #e5eaf1;border-radius:12px}.pv-chart-labels{display:flex;justify-content:space-around;font-size:10px;color:#718097}.pv-model-stage{min-height:220px;display:grid;place-items:center;position:relative;overflow:hidden;background:radial-gradient(circle at 50% 45%,#fff,#edf2f8);border-radius:12px;perspective:700px}.pv-model-grid{position:absolute;inset:55% -20% -30%;background-image:linear-gradient(#cbd5e1 1px,transparent 1px),linear-gradient(90deg,#cbd5e1 1px,transparent 1px);background-size:18px 18px;transform:rotateX(65deg)}
  .pv-cube{position:relative;width:74px;height:74px;background:var(--cube-color,#2874f0);border:1px solid #ffffff88;box-shadow:0 12px 28px #14213b35;border-radius:12px}.pv-cube--sphere{border-radius:50%}.pv-cube--cylinder{border-radius:45%}.pv-cube--torus{border-radius:50%;background:transparent;border:14px solid var(--cube-color,#2874f0)}
  .pv-model-caption{position:absolute;bottom:10px;display:flex;flex-direction:column;align-items:center;gap:4px;font-size:11px;color:#66758b}
`;

// Remove executable markup only. Paint definitions such as <defs>, <pattern>,
// <linearGradient>, <radialGradient>, <mask> and <clipPath> are preserved.
export function sanitizePlatformMarkup(value: string): string {
  return value
    .replace(/<\s*script\b[^>]*>[\s\S]*?<\s*\/\s*script\s*>/gi, "")
    .replace(/<\s*foreignObject\b[^>]*>[\s\S]*?<\s*\/\s*foreignObject\s*>/gi, "")
    .replace(/<\s*(iframe|object|embed|applet|base|form)\b[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi, "")
    .replace(/<\s*(iframe|object|embed|applet|base|form)\b[^>]*\/?>/gi, "")
    .replace(/\s+on[a-z][a-z0-9_-]*\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(/\s+(href|src|xlink:href)\s*=\s*(["'])\s*(?:javascript:|vbscript:)[\s\S]*?\2/gi, "")
    .replace(/javascript\s*:/gi, "");
}

function sanitizeCssUrls(source: string, keepDataBlob: boolean): string {
  return source.replace(/url\(\s*(?:"([^"]*)"|'([^']*)'|([^)]*?))\s*\)/gi, (full, doubleQuoted: string | undefined, singleQuoted: string | undefined, bare: string | undefined) => {
    const target = String(doubleQuoted ?? singleQuoted ?? bare ?? "").trim();
    if (!target || target.startsWith("#")) return full;
    if (keepDataBlob && (/^data:/i.test(target) || /^blob:/i.test(target))) return full;
    return "none";
  });
}

export function sanitizePlatformCss(source: string): string {
  return sanitizeCssUrls(
    source
      .replace(/@import\s+[^;]+;?/gi, "")
      .replace(/expression\s*\([^)]*\)/gi, "")
      .replace(/-moz-binding\s*:[^;]+;?/gi, ""),
    true,
  ).replace(/<\/style/gi, "<\/style");
}

export function makeSandboxDocument(html: string, css: string): string {
  const safeHtml = sanitizePlatformMarkup(html);
  const safeCss = sanitizePlatformCss(css);
  const cssTag = safeCss.trim() ? `<style>${safeCss}</style>` : "";
  const meta = `<meta http-equiv="Content-Security-Policy" content="${PLATFORM_HTML_CSP}"><meta name="viewport" content="width=device-width,initial-scale=1"><style>${PLATFORM_PREVIEW_BASE_CSS}</style>`;
  if (/<html\b/i.test(safeHtml)) {
    let documentText = safeHtml;
    if (/<head\b[^>]*>/i.test(documentText)) {
      documentText = documentText.replace(/<head\b[^>]*>/i, (match) => `${match}${meta}`);
      if (cssTag) documentText = documentText.replace(/<\/head\s*>/i, `${cssTag}</head>`);
    } else {
      documentText = documentText.replace(/<html\b[^>]*>/i, (match) => `${match}<head>${meta}${cssTag}</head>`);
    }
    return documentText;
  }
  return `<!doctype html><html><head><meta charset="utf-8">${meta}${cssTag}</head><body>${safeHtml}</body></html>`;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

// Prefix every SVG id and every local reference to it so multiple instances of
// the same element can live in the same document without id collisions.
export function prefixSvgIds(markup: string, prefix: string): string {
  const idAttribute = /\bid\s*=\s*(["'])([^"']+)\1/g;
  const idMap = new Map<string, string>();
  for (const match of markup.matchAll(idAttribute)) {
    const original = match[2];
    if (!original || idMap.has(original)) continue;
    idMap.set(original, `${prefix}${original.replace(/[^a-zA-Z0-9_-]/g, "_")}`);
  }
  if (idMap.size === 0) return markup;

  let next = markup.replace(idAttribute, (full, quote: string, id: string) => {
    const mapped = idMap.get(id);
    return mapped ? `id=${quote}${mapped}${quote}` : full;
  });
  next = next.replace(/(url\(\s*)(["']?)(#)\s*([^)"'\s]+)(\s*\2\s*\))/gi, (full, head: string, quote: string, hash: string, id: string, tail: string) => {
    const mapped = idMap.get(id);
    return mapped ? `${head}${quote}${hash}${mapped}${tail}` : full;
  });
  next = next.replace(/\b(xlink:href|href)\s*=\s*(["'])\s*#([^"']+)\2/gi, (full, attribute: string, quote: string, id: string) => {
    const mapped = idMap.get(id);
    return mapped ? `${attribute}=${quote}#${mapped}${quote}` : full;
  });
  return next;
}

// Run a transform only on visible markup, leaving every definition block
// (<defs>, <pattern>, gradients, masks, clip paths, filters, symbols and
// markers) byte-for-byte intact. This keeps pattern colors and textures.
export function transformOutsideSvgDefinitions(markup: string, transform: (segment: string) => string): string {
  const definitionBlock = /<\s*(defs|pattern|linearGradient|radialGradient|clipPath|mask|symbol|filter|marker)\b[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi;
  let result = "";
  let cursor = 0;
  let match: RegExpExecArray | null;
  while ((match = definitionBlock.exec(markup))) {
    result += transform(markup.slice(cursor, match.index));
    result += match[0];
    cursor = match.index + match[0].length;
  }
  result += transform(markup.slice(cursor));
  return result;
}

export function safeSvgColor(value: unknown, fallback: string): string {
  const color = typeof value === "string" ? value.trim() : "";
  if (!color || color.length > 64) return fallback;
  if (
    /^#[0-9a-f]{3,8}$/i.test(color)
    || /^(?:rgb|rgba|hsl|hsla)\(\s*[-+\d.%\s,/]+\)$/i.test(color)
    || /^(?:transparent|currentcolor|[a-z]{1,24})$/i.test(color)
  ) return color;
  return fallback;
}

function makeSvgGradientDefinition(layer: InlineSvgLayer, gradientId: string): string {
  const fallbackStops = [
    { color: layer.gradientStart || layer.fill || "#7C5CFC", position: 0 },
    { color: layer.gradientEnd || "#27C2D1", position: 100 },
  ];
  const sourceStops = layer.gradientStops && layer.gradientStops.length >= 2
    ? layer.gradientStops
    : fallbackStops;
  const stops = sourceStops.map((stop, index) => {
    const fallbackPosition = Math.round((index / Math.max(1, sourceStops.length - 1)) * 100);
    const rawPosition = Number(stop.position);
    const position = Number.isFinite(rawPosition) ? Math.max(0, Math.min(100, rawPosition)) : fallbackPosition;
    const color = safeSvgColor(stop.color, index === 0 ? "#7C5CFC" : "#27C2D1");
    return `<stop offset="${position}%" stop-color="${color}" />`;
  }).join("");

  if (layer.gradientType === "radial") {
    return `<radialGradient id="${gradientId}" cx="50%" cy="50%" r="70%">${stops}</radialGradient>`;
  }

  // Match the editor's CSS gradient angle convention: 90deg runs left-to-right.
  const rawAngle = Number(layer.gradientAngle ?? 90);
  const angle = ((Number.isFinite(rawAngle) ? rawAngle : 90) % 360 + 360) % 360;
  const radians = ((angle - 90) * Math.PI) / 180;
  const dx = Math.cos(radians) * 50;
  const dy = Math.sin(radians) * 50;
  return `<linearGradient id="${gradientId}" x1="${50 - dx}%" y1="${50 - dy}%" x2="${50 + dx}%" y2="${50 + dy}%">${stops}</linearGradient>`;
}

const STYLE_PAINT_KEEP_PATTERN = /\sstyle\s*=\s*(["'])(.*?)\1/gi;

export function makeSafeInlineSvg(markup: string, layer: InlineSvgLayer): string {
  let svg = markup.trim();
  if (!/^<svg(?:\s|>)/i.test(svg)) return "";
  const recolor = layer.platformSvgRecolorEnabled !== false;
  const useGradient = recolor && layer.fillMode === "gradient";
  const safeFill = safeSvgColor(layer.fill, "#2874F0");
  const idToken = String(layer.id || "element").replace(/[^a-zA-Z0-9_-]/g, "") || "element";
  const gradientId = `ams-platform-fill-${idToken}`;

  svg = svg
    .replace(/<\s*(script|foreignObject|iframe|object|embed|applet|base|form|audio|video)\b[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi, "")
    .replace(/<\s*(script|foreignObject|iframe|object|embed|applet|base|form|audio|video)\b[^>]*\/?>/gi, "")
    .replace(/<style\b[^>]*>([\s\S]*?)<\/style>/gi, (_match, css: string) => {
      const safeCss = css
        .replace(/@import[^;]+;?/gi, "")
        .replace(/@font-face\s*\{[^}]*\}/gi, "")
        .replace(/expression\s*\([^)]*\)/gi, "none");
      return `<style>${sanitizeCssUrls(safeCss, true)}</style>`;
    })
    .replace(/<\?xml[^>]*\?>/gi, "")
    .replace(/<!DOCTYPE[\s\S]*?>/gi, "")
    .replace(/\s+on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(/(?:href|xlink:href|src)\s*=\s*(["'])\s*(?:javascript:|vbscript:|https?:|\/\/|data:(?!image\/(?:png|jpeg|gif|webp|svg\+xml);base64,))[\s\S]*?\1/gi, "")
    .replace(/url\(\s*(["']?)\s*(?:https?:|\/\/|javascript:|vbscript:|data:(?!image\/(?:png|jpeg|gif|webp|svg\+xml);base64,))[^)]+\)/gi, "none");

  // Make every pattern, gradient, mask and clip-path id unique for this layer.
  svg = prefixSvgIds(svg, `ams-${idToken}-`);
  const hasPattern = /<\s*pattern\b/i.test(svg);

  if (recolor) {
    if (useGradient) {
      const gradientFill = `url(#${gradientId})`;
      svg = transformOutsideSvgDefinitions(svg, (segment) => {
        let next = segment
          .replace(/\sfill\s*=\s*(["'])(?!\s*none\b|\s*url\()[^"']*\1/gi, ` fill="${gradientFill}"`)
          .replace(/\sstroke\s*=\s*(["'])(?!\s*none\b|\s*url\()[^"']*\1/gi, ' stroke="currentColor"')
          .replace(STYLE_PAINT_KEEP_PATTERN, (_match, quote: string, style: string) => {
            const nextStyle = style
              .replace(/fill\s*:\s*(?!none\b|url\()[^;]+/gi, `fill:${gradientFill}`)
              .replace(/stroke\s*:\s*(?!none\b|url\()[^;]+/gi, "stroke:currentColor");
            return ` style=${quote}${nextStyle}${quote}`;
          });
        if (!hasPattern) {
          next = next.replace(/(<style\b[^>]*>)([\s\S]*?)(<\/style>)/gi, (_match, open: string, css: string, close: string) => {
            const nextCss = css
              .replace(/(\bfill\s*:\s*)(?!none\b|url\()[^;}]+/gi, `$1${gradientFill}`)
              .replace(/(\bstroke\s*:\s*)(?!none\b|url\()[^;}]+/gi, "$1currentColor");
            return `${open}${nextCss}${close}`;
          });
        }
        return next;
      });
      const gradientDefinition = makeSvgGradientDefinition(layer, gradientId);
      svg = svg.replace(/(<svg\b[^>]*>)/i, `$1<defs>${gradientDefinition}</defs>`);
    } else {
      svg = transformOutsideSvgDefinitions(svg, (segment) => segment
        .replace(/\sfill\s*=\s*(["'])(?!\s*none\b|\s*url\()[^"']*\1/gi, ' fill="currentColor"')
        .replace(/\sstroke\s*=\s*(["'])(?!\s*none\b|\s*url\()[^"']*\1/gi, ' stroke="currentColor"')
        .replace(STYLE_PAINT_KEEP_PATTERN, (_match, quote: string, style: string) => ` style=${quote}${style.replace(/fill\s*:\s*(?!none\b|url\()[^;]+/gi, "fill:currentColor").replace(/stroke\s*:\s*(?!none\b|url\()[^;]+/gi, "stroke:currentColor")}${quote}`));
    }
  }

  const rootStyle = `color:${safeFill};width:100%;height:100%;max-width:100%;max-height:100%;display:block`;
  return svg.replace(/<svg\b([^>]*)>/i, (_match, attributes: string) => {
    const styleMatch = attributes.match(/\sstyle\s*=\s*(["'])(.*?)\1/i);
    let nextAttributes = styleMatch
      ? attributes.replace(styleMatch[0], ` style="${styleMatch[2]};${rootStyle}"`)
      : `${attributes} style="${rootStyle}"`;
    if (useGradient && !/\sfill\s*=/i.test(nextAttributes)) {
      nextAttributes += ` fill="url(#${gradientId})"`;
    }
    return `<svg${nextAttributes}>`;
  });
}

export { escapeRegExp };
