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

export const ELEMENT_LIBRARY: ElementAsset[] = [
  // Shapes
  { id: "shape-rectangle", name: "Rounded rectangle", category: "Shapes", visual: "rectangle", preview: "▰", description: "Rounded editable shape", fill: "#7657E8", width: 260, height: 150 },
  { id: "shape-circle", name: "Circle", category: "Shapes", visual: "circle", preview: "●", description: "Editable circle", fill: "#20A7A0", width: 170, height: 170 },
  { id: "shape-line", name: "Line", category: "Shapes", visual: "line", preview: "╱", description: "Simple editable line", fill: "#182235", width: 260, height: 8 },
  { id: "shape-triangle", name: "Triangle", category: "Shapes", visual: "triangle", preview: "▲", description: "Editable triangle", fill: "#F59E0B", width: 180, height: 160 },
  { id: "shape-star", name: "Star", category: "Shapes", visual: "star", preview: "★", description: "Five-point star", fill: "#F5B82E", width: 170, height: 170 },
  { id: "shape-heart", name: "Heart", category: "Shapes", visual: "heart", preview: "♥", description: "Heart shape", fill: "#EC5B87", width: 170, height: 150 },
  { id: "shape-arrow", name: "Arrow", category: "Shapes", visual: "arrow", preview: "➜", description: "Directional arrow", fill: "#3478E5", width: 240, height: 100 },
  { id: "shape-bubble", name: "Speech bubble", category: "Shapes", visual: "speech-bubble", preview: "▱", description: "Speech callout", fill: "#E9EDF7", stroke: "#34415B", width: 240, height: 130 },
  // Animations
  { id: "animation-pulse", name: "Pulse badge", category: "Animations", visual: "circle", preview: "●", description: "Pulsing badge", fill: "#FF657A", animation: "pulse", width: 140, height: 140 },
  { id: "animation-shimmer", name: "Shimmer card", category: "Animations", visual: "rectangle", preview: "✧", description: "Animated highlight panel", fill: "#C4B5FD", animation: "shimmer", width: 220, height: 130 },
  // Charts
  { id: "chart-bars", name: "Bar chart", category: "Charts", visual: "chart-bars", preview: "▥", description: "Editable-style bar chart graphic", fill: "#6C63D9", width: 260, height: 180 },
  { id: "chart-pie", name: "Pie chart", category: "Charts", visual: "chart-pie", preview: "◕", description: "Pie chart visual", fill: "#5B8DEF", width: 180, height: 180 },
  { id: "chart-line", name: "Line chart", category: "Charts", visual: "chart-line", preview: "⌁", description: "Line chart visual", fill: "#13A89E", width: 260, height: 170 },
  // Forms
  { id: "form-button", name: "Button", category: "Forms", visual: "form-button", preview: "▰", description: "Call-to-action button", fill: "#7657E8", width: 220, height: 62 },
  { id: "form-input", name: "Input field", category: "Forms", visual: "form-input", preview: "▱", description: "Form input field", fill: "#FFFFFF", stroke: "#AAB2C3", width: 260, height: 58 },
  { id: "form-checkbox", name: "Checkbox row", category: "Forms", visual: "form-checkbox", preview: "☑", description: "Checkbox with label", fill: "#FFFFFF", stroke: "#7657E8", width: 240, height: 58 },
  // Sheets and tables
  { id: "sheet-basic", name: "Spreadsheet", category: "Sheets", visual: "sheet", preview: "▦", description: "Spreadsheet grid block", fill: "#D9F3E7", width: 280, height: 190 },
  { id: "table-pricing", name: "Pricing table", category: "Tables", visual: "table", preview: "▤", description: "Editable-style pricing table visual", fill: "#E8E7FF", width: 300, height: 190 },
  // Mockups and 3D-style assets
  { id: "mockup-phone", name: "Smartphone mockup", category: "Mockups", visual: "mockup-phone", preview: "▣", description: "Phone screen mockup", fill: "#20283A", width: 150, height: 250 },
  { id: "mockup-shirt", name: "T-shirt mockup", category: "Mockups", visual: "mockup-shirt", preview: "◇", description: "T-shirt product mockup placeholder", fill: "#E8EEF9", width: 210, height: 210 },
  { id: "mockup-laptop", name: "Laptop mockup", category: "Mockups", visual: "mockup-laptop", preview: "▤", description: "Laptop screen mockup", fill: "#DCE3EF", width: 250, height: 180 },
  { id: "3d-sphere", name: "3D sphere", category: "3D", visual: "sphere", preview: "●", description: "CSS-rendered 3D-style sphere", fill: "#7C5CFC", width: 180, height: 180 },
  { id: "3d-cube", name: "3D cube", category: "3D", visual: "cube", preview: "◇", description: "CSS-rendered 3D-style cube", fill: "#2D8CFF", width: 180, height: 180 },
  { id: "3d-donut", name: "3D donut", category: "3D", visual: "donut", preview: "◉", description: "CSS-rendered 3D-style donut", fill: "#EC6B9C", width: 180, height: 180 },

  // Expanded editable native vector shapes
  { id: "shape-pentagon", name: "Pentagon", category: "Shapes", visual: "pentagon", preview: "⬟", description: "Editable five-sided vector shape", fill: "#7657E8", width: 170, height: 160 },
  { id: "shape-hexagon", name: "Hexagon", category: "Shapes", visual: "hexagon", preview: "⬡", description: "Editable six-sided vector shape", fill: "#16A6A0", width: 190, height: 160 },
  { id: "shape-diamond", name: "Diamond", category: "Shapes", visual: "diamond", preview: "◆", description: "Editable diamond vector shape", fill: "#F0A23A", width: 150, height: 190 },
  { id: "shape-trapezoid", name: "Trapezoid", category: "Shapes", visual: "trapezoid", preview: "▱", description: "Editable trapezoid vector shape", fill: "#3985E8", width: 210, height: 150 },
  { id: "shape-parallelogram", name: "Parallelogram", category: "Shapes", visual: "parallelogram", preview: "▱", description: "Editable slanted rectangle", fill: "#B45CE2", width: 220, height: 140 },
  { id: "shape-chevron", name: "Chevron", category: "Shapes", visual: "chevron", preview: "❯", description: "Editable chevron arrow shape", fill: "#20A7A0", width: 210, height: 140 },
  { id: "shape-plus", name: "Plus", category: "Shapes", visual: "plus", preview: "＋", description: "Editable plus shape", fill: "#E65C78", width: 150, height: 150 },
  { id: "shape-cross", name: "Cross", category: "Shapes", visual: "cross", preview: "✚", description: "Editable cross shape", fill: "#7657E8", width: 150, height: 150 },
  { id: "shape-octagon", name: "Octagon", category: "Shapes", visual: "octagon", preview: "⯃", description: "Editable eight-sided vector shape", fill: "#E9A23B", width: 170, height: 170 },
  { id: "shape-ring", name: "Ring", category: "Shapes", visual: "ring", preview: "◉", description: "Editable ring with transparent center", fill: "#2984E8", width: 170, height: 170 },
  { id: "shape-crescent", name: "Crescent", category: "Shapes", visual: "crescent", preview: "☾", description: "Editable crescent moon shape", fill: "#E8B84B", width: 160, height: 170 },
  { id: "shape-cloud", name: "Cloud", category: "Shapes", visual: "cloud", preview: "☁", description: "Editable cloud shape", fill: "#8AB5E8", width: 220, height: 150 },
  { id: "shape-burst", name: "Burst", category: "Shapes", visual: "burst", preview: "✹", description: "Editable comic burst badge", fill: "#F3A23A", width: 180, height: 180 },
  { id: "shape-tag", name: "Tag", category: "Shapes", visual: "tag", preview: "◇", description: "Editable label tag shape", fill: "#D76C9D", width: 210, height: 120 },
  { id: "shape-ribbon", name: "Ribbon", category: "Shapes", visual: "ribbon", preview: "▰", description: "Editable ribbon banner", fill: "#7657E8", width: 240, height: 100 },
  { id: "shape-arch", name: "Arch", category: "Shapes", visual: "arch", preview: "⌂", description: "Editable arch shape", fill: "#D58A62", width: 180, height: 200 },
  { id: "shape-wave", name: "Wave", category: "Shapes", visual: "wave", preview: "〰", description: "Editable wave banner", fill: "#36A7A2", width: 240, height: 100 },
  { id: "shape-bracket", name: "Bracket", category: "Shapes", visual: "bracket", preview: "【", description: "Editable bracket decoration", fill: "#5764D8", width: 150, height: 190 },
  { id: "shape-ticket", name: "Ticket", category: "Shapes", visual: "ticket", preview: "▤", description: "Editable ticket badge", fill: "#E6A63D", width: 230, height: 130 },
  { id: "shape-seal", name: "Seal", category: "Shapes", visual: "seal", preview: "✹", description: "Editable seal badge", fill: "#D95B72", width: 170, height: 170 },

  // Basic notes and editable canvas drawing assets.
  { id: "shape-sticky-note", name: "Sticky note", category: "Shapes", visual: "sticky-note", preview: "Add a note...", description: "Editable note card for reminders and annotations", fill: "#FFF2A8", width: 230, height: 180 },

  // Native background presets. Uploaded images stay in the Uploads panel.
  { id: "background-lavender", name: "Lavender panel", category: "Backgrounds", visual: "rectangle", preview: "▰", description: "Editable lavender color panel", fill: "linear-gradient(135deg, #E9D5FF, #A78BFA)", width: 360, height: 220 },
  { id: "background-sunset", name: "Sunset panel", category: "Backgrounds", visual: "rectangle", preview: "▰", description: "Editable sunset gradient panel", fill: "linear-gradient(135deg, #FB7185, #F59E0B)", width: 360, height: 220 },
  { id: "background-ocean", name: "Ocean panel", category: "Backgrounds", visual: "rectangle", preview: "▰", description: "Editable ocean gradient panel", fill: "linear-gradient(135deg, #38BDF8, #2563EB)", width: 360, height: 220 },
];

export const ELEMENT_VISUALS: ElementVisual[] = ["rectangle", "circle", "line", "triangle", "star", "heart", "arrow", "speech-bubble", "emoji", "frame", "polaroid", "circle-frame", "grid-2", "grid-3", "bento-grid", "chart-bars", "chart-pie", "chart-line", "form-button", "form-input", "form-checkbox", "sheet", "table", "mockup-phone", "mockup-shirt", "mockup-laptop", "sphere", "cube", "donut", "pentagon", "hexagon", "diamond", "trapezoid", "parallelogram", "chevron", "plus", "cross", "octagon", "ring", "crescent", "cloud", "burst", "tag", "ribbon", "arch", "wave", "bracket", "ticket", "seal", "sticky-note", "drawing"];

export const STOCK_SOURCE_LINKS = [
  { id: "pixabay", name: "Pixabay", detail: "Free stock video clips", url: "https://pixabay.com/" },
  { id: "openverse", name: "Openverse", detail: "Open-license images and audio", url: "https://openverse.org/" },
  { id: "pexels", name: "Pexels", detail: "Free stock video clips; API key availability may vary", url: "https://www.pexels.com/" },
];
