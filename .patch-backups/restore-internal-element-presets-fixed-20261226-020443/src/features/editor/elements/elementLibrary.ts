export type ElementCategory =
  | "All"
  | "Shapes"
  | "Animations"
  | "Videos"
  | "Audio"
  | "Charts"
  | "Forms"
  | "Sheets"
  | "Tables"
  | "Mockups"
  | "3D"
  | "Backgrounds";

export type ElementVisual =
  | "rectangle"
  | "circle"
  | "line"
  | "triangle"
  | "star"
  | "heart"
  | "arrow"
  | "speech-bubble"
  | "emoji"
  | "frame"
  | "polaroid"
  | "circle-frame"
  | "grid-2"
  | "grid-3"
  | "bento-grid"
  | "chart-bars"
  | "chart-pie"
  | "chart-line"
  | "form-button"
  | "form-input"
  | "form-checkbox"
  | "sheet"
  | "table"
  | "mockup-phone"
  | "mockup-shirt"
  | "mockup-laptop"
  | "sphere"
  | "cube"
  | "donut"
  | "pentagon"
  | "hexagon"
  | "diamond"
  | "trapezoid"
  | "parallelogram"
  | "chevron"
  | "plus"
  | "cross"
  | "octagon"
  | "ring"
  | "crescent"
  | "cloud"
  | "burst"
  | "tag"
  | "ribbon"
  | "arch"
  | "wave"
  | "bracket"
  | "ticket"
  | "seal"
  | "sticky-note"
  | "drawing";

export type ElementAsset = {
  id: string;
  name: string;
  category: Exclude<ElementCategory, "All" | "Videos" | "Audio">;
  visual: ElementVisual;
  preview: string;
  description: string;
  fill: string;
  stroke?: string;
  animation?: "float" | "pulse" | "spin" | "shimmer" | "bounce";
  width?: number;
  height?: number;
};

export const ELEMENT_CATEGORIES: Array<{ id: ElementCategory; icon: string; description: string }> = [
  { id: "All", icon: "✦", description: "Everything in your creative library" },
  { id: "Shapes", icon: "◧", description: "Editable vector shapes" },
  { id: "Animations", icon: "✧", description: "Motion-ready decorative elements" },
  { id: "Videos", icon: "▶", description: "Stock video sources" },
  { id: "Audio", icon: "♫", description: "Music and sound sources" },
  { id: "Charts", icon: "▥", description: "Editable charts and data visuals" },
  { id: "Forms", icon: "☑", description: "Buttons and form controls" },
  { id: "Sheets", icon: "▦", description: "Spreadsheet-style blocks" },
  { id: "Tables", icon: "▤", description: "Editable table layouts" },
  { id: "Mockups", icon: "▣", description: "Device and product mockups" },
  { id: "3D", icon: "◇", description: "3D-style decorative objects" },
  { id: "Backgrounds", icon: "▧", description: "Editable background panels and gradients" },
];

export const ELEMENT_LIBRARY: ElementAsset[] = [];

export const ELEMENT_VISUALS: ElementVisual[] = ["rectangle", "circle", "line", "triangle", "star", "heart", "arrow", "speech-bubble", "emoji", "frame", "polaroid", "circle-frame", "grid-2", "grid-3", "bento-grid", "chart-bars", "chart-pie", "chart-line", "form-button", "form-input", "form-checkbox", "sheet", "table", "mockup-phone", "mockup-shirt", "mockup-laptop", "sphere", "cube", "donut", "pentagon", "hexagon", "diamond", "trapezoid", "parallelogram", "chevron", "plus", "cross", "octagon", "ring", "crescent", "cloud", "burst", "tag", "ribbon", "arch", "wave", "bracket", "ticket", "seal", "sticky-note", "drawing"];

export const STOCK_SOURCE_LINKS = [
  { id: "pixabay", name: "Pixabay", detail: "Free stock video clips", url: "https://pixabay.com/" },
  { id: "openverse", name: "Openverse", detail: "Open-license images and audio", url: "https://openverse.org/" },
  { id: "pexels", name: "Pexels", detail: "Free stock video clips; API key availability may vary", url: "https://www.pexels.com/" },
];
