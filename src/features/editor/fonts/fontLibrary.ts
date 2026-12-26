export type FontCategory = "Sans Serif" | "Serif" | "Display" | "Handwriting" | "Monospace" | "System";

export type FontDefinition = {
  family: string;
  category: FontCategory;
  weights: string;
  style: string;
};

export const FONT_LIBRARY: FontDefinition[] = [
  { family: "Inter", category: "Sans Serif", weights: "400;500;600;700;800", style: "Modern interface" },
  { family: "DM Sans", category: "Sans Serif", weights: "400;500;600;700;800", style: "Clean and friendly" },
  { family: "Poppins", category: "Sans Serif", weights: "400;500;600;700;800", style: "Geometric" },
  { family: "Montserrat", category: "Sans Serif", weights: "400;500;600;700;800", style: "Editorial sans" },
  { family: "Roboto", category: "Sans Serif", weights: "400;500;700;900", style: "Neutral" },
  { family: "Open Sans", category: "Sans Serif", weights: "400;500;600;700;800", style: "Readable" },
  { family: "Nunito", category: "Sans Serif", weights: "400;500;600;700;800", style: "Rounded" },
  { family: "Lato", category: "Sans Serif", weights: "400;700;900", style: "Warm sans" },
  { family: "Manrope", category: "Sans Serif", weights: "400;500;600;700;800", style: "Contemporary" },
  { family: "Work Sans", category: "Sans Serif", weights: "400;500;600;700;800", style: "Minimal" },
  { family: "Space Grotesk", category: "Sans Serif", weights: "400;500;600;700", style: "Tech editorial" },
  { family: "Plus Jakarta Sans", category: "Sans Serif", weights: "400;500;600;700;800", style: "Modern" },
  { family: "Rubik", category: "Sans Serif", weights: "400;500;600;700;800", style: "Soft geometric" },
  { family: "Noto Sans Devanagari", category: "Sans Serif", weights: "400;500;600;700", style: "Hindi and Devanagari" },
  { family: "Hind", category: "Sans Serif", weights: "400;500;600;700", style: "Indian language UI" },
  { family: "Mukta", category: "Sans Serif", weights: "400;500;600;700", style: "Devanagari friendly" },
  { family: "Oswald", category: "Display", weights: "400;500;600;700", style: "Condensed" },
  { family: "Bebas Neue", category: "Display", weights: "400", style: "Poster headline" },
  { family: "Anton", category: "Display", weights: "400", style: "Heavy display" },
  { family: "Archivo Black", category: "Display", weights: "400", style: "Bold display" },
  { family: "Righteous", category: "Display", weights: "400", style: "Rounded display" },
  { family: "Bungee", category: "Display", weights: "400", style: "Street display" },
  { family: "Playfair Display", category: "Serif", weights: "400;500;600;700;800", style: "Luxury editorial" },
  { family: "Lora", category: "Serif", weights: "400;500;600;700", style: "Elegant reading" },
  { family: "Merriweather", category: "Serif", weights: "400;700;900", style: "Classic" },
  { family: "DM Serif Display", category: "Serif", weights: "400", style: "Fashion editorial" },
  { family: "Cormorant Garamond", category: "Serif", weights: "400;500;600;700", style: "High contrast" },
  { family: "Libre Baskerville", category: "Serif", weights: "400;700", style: "Traditional" },
  { family: "Dancing Script", category: "Handwriting", weights: "400;500;600;700", style: "Elegant script" },
  { family: "Caveat", category: "Handwriting", weights: "400;500;600;700", style: "Handwritten" },
  { family: "Pacifico", category: "Handwriting", weights: "400", style: "Brush script" },
  { family: "Permanent Marker", category: "Handwriting", weights: "400", style: "Marker lettering" },
  { family: "Satisfy", category: "Handwriting", weights: "400", style: "Signature script" },
  { family: "Space Mono", category: "Monospace", weights: "400;700", style: "Technical" },
  { family: "Roboto Mono", category: "Monospace", weights: "400;500;600;700", style: "Code and labels" },
  { family: "JetBrains Mono", category: "Monospace", weights: "400;500;600;700;800", style: "Developer mono" },
  { family: "Arial", category: "System", weights: "400;700", style: "System fallback" },
  { family: "Georgia", category: "System", weights: "400;700", style: "System serif" },
  { family: "Impact", category: "System", weights: "400", style: "System display" },
  { family: "Outfit", category: "Sans Serif", weights: "400;500;600;700;800;900", style: "Rounded modern display" },
  { family: "Urbanist", category: "Sans Serif", weights: "400;500;600;700;800;900", style: "Geometric contemporary" },
  { family: "Sora", category: "Sans Serif", weights: "400;500;600;700;800", style: "Sharp modern" },
  { family: "Exo 2", category: "Sans Serif", weights: "400;500;600;700;800", style: "Futuristic sans" },
  { family: "Fira Sans", category: "Sans Serif", weights: "400;500;600;700;800", style: "Humanist sans" },
  { family: "Karla", category: "Sans Serif", weights: "400;500;600;700;800", style: "Friendly grotesk" },
  { family: "Abril Fatface", category: "Display", weights: "400", style: "Editorial display" },
  { family: "Alfa Slab One", category: "Display", weights: "400", style: "Heavy slab display" },
  { family: "Teko", category: "Display", weights: "400;500;600;700", style: "Tall condensed" },
  { family: "Rajdhani", category: "Display", weights: "400;500;600;700", style: "Technical condensed" },
  { family: "Orbitron", category: "Display", weights: "400;500;600;700;800;900", style: "Futuristic sci-fi" },
  { family: "Bodoni Moda", category: "Serif", weights: "400;500;600;700;800;900", style: "Fashion editorial" },
  { family: "Fraunces", category: "Serif", weights: "400;500;600;700;800;900", style: "Expressive display serif" },
  { family: "Prata", category: "Serif", weights: "400", style: "Luxury contrast serif" },
  { family: "Yeseva One", category: "Serif", weights: "400", style: "Decorative serif" },
  { family: "Great Vibes", category: "Handwriting", weights: "400", style: "Formal calligraphy" },
  { family: "Allura", category: "Handwriting", weights: "400", style: "Elegant signature" },
  { family: "Sacramento", category: "Handwriting", weights: "400", style: "Fine signature script" },
  { family: "DM Mono", category: "Monospace", weights: "400;500", style: "Minimal technical mono" },
  { family: "Fira Code", category: "Monospace", weights: "400;500;600;700", style: "Ligature coding mono" },
];

export const FONT_CATEGORIES = ["All", "Sans Serif", "Serif", "Display", "Handwriting", "Monospace", "Favorites"] as const;
export type FontFilter = (typeof FONT_CATEGORIES)[number];

export type FontCombination = {
  name: string;
  description: string;
  heading: string;
  body: string;
  accent: string;
  headingWeight: number;
  bodyWeight: number;
};

export const FONT_COMBINATIONS: FontCombination[] = [
  { name: "Modern Creator", description: "Clean, confident and versatile", heading: "Poppins", body: "Inter", accent: "DM Sans", headingWeight: 700, bodyWeight: 400 },
  { name: "Luxury Editorial", description: "Fashion, beauty and premium brands", heading: "Playfair Display", body: "DM Sans", accent: "Cormorant Garamond", headingWeight: 700, bodyWeight: 400 },
  { name: "Bold Poster", description: "Strong titles and campaign graphics", heading: "Bebas Neue", body: "Roboto", accent: "Montserrat", headingWeight: 400, bodyWeight: 500 },
  { name: "Friendly Social", description: "Approachable and playful content", heading: "Nunito", body: "Lato", accent: "Dancing Script", headingWeight: 800, bodyWeight: 400 },
  { name: "Tech & Digital", description: "Modern technology and product design", heading: "Space Grotesk", body: "Inter", accent: "JetBrains Mono", headingWeight: 700, bodyWeight: 400 },
  { name: "Minimal Studio", description: "Simple, balanced visual hierarchy", heading: "Manrope", body: "Open Sans", accent: "DM Sans", headingWeight: 700, bodyWeight: 400 },
  { name: "Classic Magazine", description: "Editorial layouts and storytelling", heading: "Cormorant Garamond", body: "Lato", accent: "Playfair Display", headingWeight: 700, bodyWeight: 400 },
  { name: "Fashion Campaign", description: "Elegant headlines with clean copy", heading: "DM Serif Display", body: "Montserrat", accent: "Cormorant Garamond", headingWeight: 400, bodyWeight: 500 },
  { name: "Street Culture", description: "Bold, youthful and energetic", heading: "Anton", body: "DM Sans", accent: "Bungee", headingWeight: 400, bodyWeight: 500 },
  { name: "Handmade Notes", description: "Warm, personal and expressive", heading: "Caveat", body: "Nunito", accent: "Pacifico", headingWeight: 700, bodyWeight: 400 },
  { name: "Modern Business", description: "Professional presentations and brands", heading: "Plus Jakarta Sans", body: "Inter", accent: "Manrope", headingWeight: 700, bodyWeight: 400 },
  { name: "Travel Journal", description: "Warm editorial storytelling", heading: "Lora", body: "Work Sans", accent: "Dancing Script", headingWeight: 700, bodyWeight: 400 },
  { name: "Creator Energy", description: "Punchy short-form video and creator covers", heading: "Archivo Black", body: "DM Sans", accent: "Caveat", headingWeight: 400, bodyWeight: 500 },
  { name: "Soft Luxury", description: "Beauty, wellness and premium product stories", heading: "Cormorant Garamond", body: "Manrope", accent: "DM Serif Display", headingWeight: 600, bodyWeight: 400 },
  { name: "Editorial Contrast", description: "Magazine-inspired contrast and clarity", heading: "Playfair Display", body: "Work Sans", accent: "Space Mono", headingWeight: 700, bodyWeight: 400 },
  { name: "Playful Pop", description: "Colorful social posts and fun campaigns", heading: "Righteous", body: "Nunito", accent: "Pacifico", headingWeight: 400, bodyWeight: 700 },
  { name: "Minimal Product", description: "Clean product launches and UI visuals", heading: "Manrope", body: "Inter", accent: "Roboto Mono", headingWeight: 800, bodyWeight: 400 },
  { name: "Street Poster", description: "Urban, bold and expressive headlines", heading: "Bungee", body: "Roboto", accent: "Oswald", headingWeight: 400, bodyWeight: 500 },
  { name: "Elegant Invitation", description: "Celebrations, events and invitations", heading: "DM Serif Display", body: "Lora", accent: "Dancing Script", headingWeight: 400, bodyWeight: 400 },
  { name: "Hindi Creator", description: "Hindi-first social and educational designs", heading: "Hind", body: "Noto Sans Devanagari", accent: "Mukta", headingWeight: 700, bodyWeight: 400 },
  { name: "Modern Portfolio", description: "Portfolios and personal brands", heading: "Space Grotesk", body: "Plus Jakarta Sans", accent: "Cormorant Garamond", headingWeight: 700, bodyWeight: 400 },
  { name: "News & Education", description: "Readable explainers and educational content", heading: "Roboto", body: "Noto Sans Devanagari", accent: "Roboto Mono", headingWeight: 700, bodyWeight: 400 },
  { name: "Food & Lifestyle", description: "Warm lifestyle and food content", heading: "Lora", body: "Nunito", accent: "Satisfy", headingWeight: 700, bodyWeight: 400 },
  { name: "Tech Launch", description: "Bold launches and technology storytelling", heading: "Space Grotesk", body: "Inter", accent: "Bebas Neue", headingWeight: 700, bodyWeight: 400 },
];

const fontSpecs = FONT_LIBRARY
  .filter((font) => !["Arial", "Georgia", "Impact"].includes(font.family))
  .map((font) => {
    const family = encodeURIComponent(font.family).replace(/%20/g, "+");
    const weights = font.weights.split(";").filter(Boolean).join(";");
    return `family=${family}:wght@${weights}`;
  });

export const GOOGLE_FONTS_STYLESHEET_URL = `https://fonts.googleapis.com/css2?${fontSpecs.join("&")}&display=swap`;

export type TextStylePatch = {
  fontFamily?: string;
  fontSize?: number;
  fontWeight?: number;
  fontStyle?: "normal" | "italic";
  color?: string;
  fillMode?: "solid" | "gradient" | "image";
  gradientStart?: string;
  gradientEnd?: string;
  gradientStops?: Array<{ color: string; position: number }>;
  gradientAngle?: number;
  outlineEnabled?: boolean;
  outlineColor?: string;
  outlineWidth?: number;
  shadowEnabled?: boolean;
  shadowColor?: string;
  shadowBlur?: number;
  shadowX?: number;
  shadowY?: number;
  glowEnabled?: boolean;
  glowColor?: string;
  glowBlur?: number;
  letterSpacing?: number;
  textTransform?: "none" | "uppercase" | "lowercase";
};

export type TextStylePreset = {
  id: string;
  name: string;
  category: "Glow" | "Gradient" | "Outline" | "3D & Shadow" | "Editorial" | "Display";
  description: string;
  sample: string;
  patch: TextStylePatch;
};

export const TEXT_STYLE_PRESETS: TextStylePreset[] = [
  { id: "neon-purple", name: "Neon Purple", category: "Glow", description: "Soft neon edge with purple light", sample: "MAGIC", patch: { fontFamily: "Poppins", fontWeight: 800, color: "#F8EFFF", glowEnabled: true, glowColor: "#B45CFF", glowBlur: 20, shadowEnabled: true, shadowColor: "#6D28D9", shadowBlur: 9, shadowX: 0, shadowY: 0 } },
  { id: "electric-blue", name: "Electric Blue", category: "Glow", description: "Bright blue glow for energetic titles", sample: "ENERGY", patch: { fontFamily: "Anton", fontWeight: 400, color: "#EAF5FF", glowEnabled: true, glowColor: "#168BFF", glowBlur: 24, shadowEnabled: true, shadowColor: "#0753B8", shadowBlur: 8, shadowX: 0, shadowY: 0 } },
  { id: "sunset-gradient", name: "Sunset Gradient", category: "Gradient", description: "Warm multi-stop sunset fill", sample: "VIBES", patch: { fontFamily: "Montserrat", fontWeight: 900, fillMode: "gradient", gradientStart: "#FF5D73", gradientEnd: "#FFB347", gradientStops: [{ color: "#FF4D6D", position: 0 }, { color: "#FF8A4C", position: 52 }, { color: "#FFD166", position: 100 }], gradientAngle: 90, outlineEnabled: true, outlineColor: "#8A2344", outlineWidth: 1 } },
  { id: "ocean-gradient", name: "Ocean Shine", category: "Gradient", description: "Cool blue-to-cyan title", sample: "WAVE", patch: { fontFamily: "Poppins", fontWeight: 800, fillMode: "gradient", gradientStart: "#2563EB", gradientEnd: "#67E8F9", gradientStops: [{ color: "#1D4ED8", position: 0 }, { color: "#38BDF8", position: 55 }, { color: "#A5F3FC", position: 100 }], gradientAngle: 35, shadowEnabled: true, shadowColor: "#0C4A6E", shadowBlur: 5, shadowX: 2, shadowY: 3 } },
  { id: "gold-luxe", name: "Gold Luxe", category: "Gradient", description: "Elegant metallic-inspired gold", sample: "LUXE", patch: { fontFamily: "Playfair Display", fontWeight: 700, fillMode: "gradient", gradientStart: "#8A5A16", gradientEnd: "#FFE7A3", gradientStops: [{ color: "#8A5A16", position: 0 }, { color: "#F6D477", position: 32 }, { color: "#FFF3C4", position: 54 }, { color: "#B78127", position: 100 }], gradientAngle: 90, shadowEnabled: true, shadowColor: "#49310D", shadowBlur: 3, shadowX: 1, shadowY: 2 } },
  { id: "hollow-outline", name: "Hollow Outline", category: "Outline", description: "Transparent fill with crisp stroke", sample: "HOLLOW", patch: { fontFamily: "Anton", fontWeight: 400, color: "transparent", outlineEnabled: true, outlineColor: "#1D4ED8", outlineWidth: 2 } },
  { id: "white-outline", name: "White Outline", category: "Outline", description: "White stroke for dark photos", sample: "BOLD", patch: { fontFamily: "Montserrat", fontWeight: 900, color: "transparent", outlineEnabled: true, outlineColor: "#FFFFFF", outlineWidth: 3 } },
  { id: "black-outline", name: "Black Outline", category: "Outline", description: "Black stroke for bright backgrounds", sample: "POSTER", patch: { fontFamily: "Anton", fontWeight: 400, color: "#FFFFFF", outlineEnabled: true, outlineColor: "#111111", outlineWidth: 3 } },
  { id: "retro-depth", name: "Retro Depth", category: "3D & Shadow", description: "Offset shadow for a retro print feel", sample: "RETRO", patch: { fontFamily: "Bungee", fontWeight: 400, color: "#FFE8A3", shadowEnabled: true, shadowColor: "#C2410C", shadowBlur: 0, shadowX: 8, shadowY: 8, outlineEnabled: true, outlineColor: "#7C2D12", outlineWidth: 1 } },
  { id: "color-shadow", name: "Color Shadow", category: "3D & Shadow", description: "Vibrant colored offset shadow", sample: "COLOR", patch: { fontFamily: "Bebas Neue", fontWeight: 400, color: "#0F766E", shadowEnabled: true, shadowColor: "#F43F5E", shadowBlur: 0, shadowX: 5, shadowY: 5, outlineEnabled: true, outlineColor: "#042F2E", outlineWidth: 1 } },
  { id: "soft-shadow", name: "Soft Shadow", category: "3D & Shadow", description: "Clean soft depth for readable type", sample: "ELEVATE", patch: { fontFamily: "DM Sans", fontWeight: 800, color: "#182235", shadowEnabled: true, shadowColor: "#64748B", shadowBlur: 12, shadowX: 0, shadowY: 5 } },
  { id: "double-shadow", name: "Double Shadow", category: "3D & Shadow", description: "Layered offset shadow look", sample: "IMPACT", patch: { fontFamily: "Anton", fontWeight: 400, color: "#FDE68A", shadowEnabled: true, shadowColor: "#7C2D12", shadowBlur: 0, shadowX: 7, shadowY: 7, outlineEnabled: true, outlineColor: "#431407", outlineWidth: 1 } },
  { id: "fashion-editorial", name: "Fashion Editorial", category: "Editorial", description: "High-contrast premium editorial style", sample: "FASHION", patch: { fontFamily: "DM Serif Display", fontWeight: 400, fontStyle: "italic", color: "#171717", letterSpacing: 1.2 } },
  { id: "signature-script", name: "Signature Script", category: "Editorial", description: "Expressive handwritten signature", sample: "Lovely", patch: { fontFamily: "Dancing Script", fontWeight: 700, fontStyle: "italic", color: "#A21CAF", shadowEnabled: true, shadowColor: "#F5D0FE", shadowBlur: 7, shadowX: 0, shadowY: 2 } },
  { id: "condensed-poster", name: "Condensed Poster", category: "Display", description: "Tall bold poster headline", sample: "BIG IDEA", patch: { fontFamily: "Bebas Neue", fontWeight: 400, color: "#1D4ED8", letterSpacing: 1.5, textTransform: "uppercase" } },
  { id: "bubble-pop", name: "Bubble Pop", category: "Display", description: "Rounded playful display type", sample: "HAPPY", patch: { fontFamily: "Righteous", fontWeight: 400, fillMode: "gradient", gradientStart: "#F472B6", gradientEnd: "#A78BFA", gradientStops: [{ color: "#FB7185", position: 0 }, { color: "#C084FC", position: 50 }, { color: "#60A5FA", position: 100 }], gradientAngle: 90, outlineEnabled: true, outlineColor: "#831843", outlineWidth: 1.5, shadowEnabled: true, shadowColor: "#701A75", shadowBlur: 0, shadowX: 3, shadowY: 4 } },
  { id: "mint-glow", name: "Mint Glow", category: "Glow", description: "Fresh green glow", sample: "FRESH", patch: { fontFamily: "Poppins", fontWeight: 800, color: "#D1FAE5", glowEnabled: true, glowColor: "#10B981", glowBlur: 18, shadowEnabled: true, shadowColor: "#065F46", shadowBlur: 5, shadowX: 0, shadowY: 0 } },
  { id: "minimal-caps", name: "Minimal Caps", category: "Display", description: "Spaced premium uppercase title", sample: "STUDIO", patch: { fontFamily: "Montserrat", fontWeight: 700, color: "#222222", letterSpacing: 4, textTransform: "uppercase" } },
  { id: "pastel-dream", name: "Pastel Dream", category: "Gradient", description: "Soft pastel gradient", sample: "DREAM", patch: { fontFamily: "Nunito", fontWeight: 900, fillMode: "gradient", gradientStart: "#F9A8D4", gradientEnd: "#A5B4FC", gradientStops: [{ color: "#F9A8D4", position: 0 }, { color: "#C4B5FD", position: 50 }, { color: "#A5F3FC", position: 100 }], gradientAngle: 20, shadowEnabled: true, shadowColor: "#C4B5FD", shadowBlur: 8, shadowX: 0, shadowY: 2 } },
  { id: "comic-pop", name: "Comic Pop", category: "Display", description: "Punchy comic-inspired title", sample: "WOW!", patch: { fontFamily: "Bungee", fontWeight: 400, color: "#FDE047", outlineEnabled: true, outlineColor: "#7F1D1D", outlineWidth: 3, shadowEnabled: true, shadowColor: "#991B1B", shadowBlur: 0, shadowX: 5, shadowY: 5 } },
  { id: "silver-hollow", name: "Silver Hollow", category: "Outline", description: "Light hollow lettering with silver edge", sample: "FUTURE", patch: { fontFamily: "Space Grotesk", fontWeight: 700, color: "transparent", outlineEnabled: true, outlineColor: "#94A3B8", outlineWidth: 2, shadowEnabled: true, shadowColor: "#CBD5E1", shadowBlur: 8, shadowX: 0, shadowY: 0 } },
  { id: "sunshine-script", name: "Sunshine Script", category: "Editorial", description: "Casual handwritten accent", sample: "Thank You", patch: { fontFamily: "Caveat", fontWeight: 700, color: "#F59E0B", shadowEnabled: true, shadowColor: "#FEF3C7", shadowBlur: 9, shadowX: 0, shadowY: 2 } },
];

export type FontProvider = {
  id: string;
  name: string;
  description: string;
  url: string;
  connection: "built-in" | "download-import" | "license-review";
};

export const FONT_PROVIDERS: FontProvider[] = [
  { id: "google-fonts", name: "Google Fonts", description: "Open-source web font catalog. Fonts are loaded directly in the editor.", url: "https://fonts.google.com/", connection: "built-in" },
  { id: "fontshare", name: "Fontshare", description: "Browse free font families, check the license, download the files and import them into My Fonts.", url: "https://www.fontshare.com/", connection: "download-import" },
  { id: "adobe-fonts", name: "Adobe Fonts", description: "A commercial embedding/SaaS license may be required before distributing or embedding fonts in this editor.", url: "https://fonts.adobe.com/", connection: "license-review" },
  { id: "creative-fabrica", name: "Creative Fabrica", description: "Check the exact font license and SaaS/redistribution permission before importing or sharing a font.", url: "https://www.creativefabrica.com/", connection: "license-review" },
];
