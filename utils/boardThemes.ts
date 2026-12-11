export type BoardThemeId = "charcoal" | "parchment";

export type BoardTheme = {
  id: BoardThemeId;
  label: string;
  // Tactile vintage woodcut texture layered inside the SVG board
  boardTexture: string;
  textureMode: "full-print" | "surface-only";
  // Room backdrop ambience
  roomBg: string;
  roomGlowA: string;
  roomGlowB: string;
  // Board surface radial gradient (center -> mid -> edge)
  surfaceCenter: string;
  surfaceMid: string;
  surfaceEdge: string;
  grainOpacity: number;
  // Woodcut ink colors
  frameInk: string;
  titleInk: string;
  answerInk: string;
  letterInk: string;
  // Letter glow states
  proxInk: string;
  activeInk: string;
  activeGlowInner: string;
  activeGlowOuter: string;
  emberInk: string;
  emberGlow: string;
  hauntedInk: string;
  hauntedGlow: string;
  // Candle & planchette lantern lighting
  candleCore: string;
  candleHalo: string;
  lanternGlow: string;
  borderRim: string;
  // Planchette image CSS filter tuning per surface
  planchetteFilter: string;
};

export const BOARD_THEMES: BoardTheme[] = [
  {
    id: "parchment",
    label: "Candlelit Wood",
    boardTexture: "/boards/parchment.webp",
    textureMode: "full-print",
    roomBg: "#090607",
    roomGlowA: "rgba(118, 72, 34, 0.26)",
    roomGlowB: "rgba(218, 146, 62, 0.2)",
    surfaceCenter: "#9a7a52",
    surfaceMid: "#6f5234",
    surfaceEdge: "#2d1e13",
    grainOpacity: 0.24,
    frameInk: "#170f0a",
    titleInk: "#140d09",
    answerInk: "#18100b",
    letterInk: "#170f0b",
    proxInk: "#4d2a12",
    activeInk: "#fff4cc",
    activeGlowInner: "rgba(255, 212, 118, 1)",
    activeGlowOuter: "rgba(255, 118, 36, 0.9)",
    emberInk: "#6b280a",
    emberGlow: "rgba(242, 136, 44, 0.72)",
    hauntedInk: "#5e3618",
    hauntedGlow: "rgba(255, 196, 106, 0.55)",
    candleCore: "#fff2bc",
    candleHalo: "rgba(255, 174, 68, 0.72)",
    lanternGlow: "rgba(255, 224, 154, 0.3)",
    borderRim: "rgba(255, 222, 166, 0.2)",
    planchetteFilter: "drop-shadow(0 18px 26px rgba(10, 5, 2, 0.86))",
  },
  {
    id: "charcoal",
    label: "Charcoal Slate",
    boardTexture: "/boards/charcoal.webp",
    textureMode: "surface-only",
    roomBg: "#07050a",
    roomGlowA: "rgba(86, 66, 108, 0.28)",
    roomGlowB: "rgba(218, 152, 74, 0.16)",
    surfaceCenter: "#1e181e",
    surfaceMid: "#130f14",
    surfaceEdge: "#080609",
    grainOpacity: 0.3,
    frameInk: "#d4c8b4",
    titleInk: "#e3d1ab",
    answerInk: "#dbd0bc",
    letterInk: "#dad0be",
    proxInk: "#f7e3be",
    activeInk: "#fff8e0",
    activeGlowInner: "rgba(255, 226, 150, 0.98)",
    activeGlowOuter: "rgba(255, 146, 56, 0.78)",
    emberInk: "#f5cb86",
    emberGlow: "rgba(255, 166, 74, 0.64)",
    hauntedInk: "#f2e4c8",
    hauntedGlow: "rgba(244, 214, 158, 0.5)",
    candleCore: "#fff1bc",
    candleHalo: "rgba(255, 168, 70, 0.66)",
    lanternGlow: "rgba(255, 216, 140, 0.25)",
    borderRim: "rgba(247, 226, 188, 0.15)",
    planchetteFilter: "drop-shadow(0 18px 26px rgba(0, 0, 0, 0.85))",
  },
];

export function getBoardThemeCount(): number {
  return BOARD_THEMES.length;
}

export function getBoardThemeAt(index: number): BoardTheme {
  const normalized = ((Math.trunc(index) % BOARD_THEMES.length) +
    BOARD_THEMES.length) % BOARD_THEMES.length;
  return BOARD_THEMES[normalized];
}

export function getBoardThemeById(id: string | undefined): BoardTheme {
  return BOARD_THEMES.find((t) => t.id === id) ?? BOARD_THEMES[0];
}
