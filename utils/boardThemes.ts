export type BoardThemeId = "charcoal" | "parchment" | "riso" | "velvet";

export type BoardTheme = {
  id: BoardThemeId;
  label: string;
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
    id: "charcoal",
    label: "Charcoal Slate",
    roomBg: "#0b080d",
    roomGlowA: "rgba(96, 74, 110, 0.24)",
    roomGlowB: "rgba(218, 152, 74, 0.16)",
    surfaceCenter: "#241d1f",
    surfaceMid: "#181316",
    surfaceEdge: "#0d0a0d",
    grainOpacity: 0.22,
    frameInk: "#cdc0aa",
    titleInk: "#dfca9f",
    answerInk: "#d7cab4",
    letterInk: "#d5c7b0",
    proxInk: "#f3dfb9",
    activeInk: "#fff6dc",
    activeGlowInner: "rgba(255, 224, 146, 0.95)",
    activeGlowOuter: "rgba(255, 146, 56, 0.72)",
    emberInk: "#f3c984",
    emberGlow: "rgba(255, 166, 74, 0.58)",
    hauntedInk: "#efe0c2",
    hauntedGlow: "rgba(244, 214, 158, 0.45)",
    candleCore: "#fff0ba",
    candleHalo: "rgba(255, 166, 68, 0.58)",
    lanternGlow: "rgba(255, 214, 138, 0.22)",
    borderRim: "rgba(247, 226, 188, 0.16)",
    planchetteFilter:
      "drop-shadow(0 20px 36px rgba(0, 0, 0, 0.72)) drop-shadow(0 0 18px rgba(255, 198, 118, 0.14))",
  },
  {
    id: "parchment",
    label: "Candlelit Wood",
    roomBg: "#0e0908",
    roomGlowA: "rgba(132, 82, 42, 0.24)",
    roomGlowB: "rgba(224, 154, 72, 0.2)",
    surfaceCenter: "#a8875d",
    surfaceMid: "#7d5e3c",
    surfaceEdge: "#3e2b1b",
    grainOpacity: 0.28,
    frameInk: "#1b120c",
    titleInk: "#17100b",
    answerInk: "#1c130d",
    letterInk: "#1b120d",
    proxInk: "#432814",
    activeInk: "#fff2c6",
    activeGlowInner: "rgba(255, 206, 108, 1)",
    activeGlowOuter: "rgba(255, 118, 36, 0.85)",
    emberInk: "#f0b965",
    emberGlow: "rgba(242, 136, 44, 0.72)",
    hauntedInk: "#5e3618",
    hauntedGlow: "rgba(255, 196, 106, 0.5)",
    candleCore: "#fff1b8",
    candleHalo: "rgba(255, 174, 68, 0.65)",
    lanternGlow: "rgba(255, 224, 154, 0.28)",
    borderRim: "rgba(255, 222, 166, 0.22)",
    planchetteFilter:
      "drop-shadow(0 20px 34px rgba(18, 9, 4, 0.78)) drop-shadow(0 0 16px rgba(255, 196, 112, 0.16))",
  },
  {
    id: "riso",
    label: "Dusty Plum Riso",
    roomBg: "#110a12",
    roomGlowA: "rgba(128, 68, 112, 0.26)",
    roomGlowB: "rgba(222, 146, 116, 0.18)",
    surfaceCenter: "#cdb8a7",
    surfaceMid: "#a68d7f",
    surfaceEdge: "#5c4546",
    grainOpacity: 0.25,
    frameInk: "#3a2149",
    titleInk: "#381f47",
    answerInk: "#3b224b",
    letterInk: "#9f3654",
    proxInk: "#c9496b",
    activeInk: "#fff1f2",
    activeGlowInner: "rgba(255, 176, 142, 0.98)",
    activeGlowOuter: "rgba(240, 84, 126, 0.82)",
    emberInk: "#ffbd9e",
    emberGlow: "rgba(232, 92, 126, 0.66)",
    hauntedInk: "#c84f72",
    hauntedGlow: "rgba(255, 176, 154, 0.5)",
    candleCore: "#ffebd0",
    candleHalo: "rgba(255, 148, 108, 0.62)",
    lanternGlow: "rgba(255, 222, 178, 0.26)",
    borderRim: "rgba(255, 226, 214, 0.22)",
    planchetteFilter:
      "drop-shadow(0 20px 34px rgba(24, 10, 22, 0.72)) drop-shadow(0 0 18px rgba(255, 178, 152, 0.16))",
  },
  {
    id: "velvet",
    label: "Midnight Velvet",
    roomBg: "#0a0612",
    roomGlowA: "rgba(116, 48, 138, 0.28)",
    roomGlowB: "rgba(224, 112, 148, 0.16)",
    surfaceCenter: "#311a4f",
    surfaceMid: "#1e1035",
    surfaceEdge: "#0d0618",
    grainOpacity: 0.24,
    frameInk: "#be4a80",
    titleInk: "#d86b99",
    answerInk: "#cb588b",
    letterInk: "#c94e85",
    proxInk: "#f079ae",
    activeInk: "#fff2f6",
    activeGlowInner: "rgba(255, 188, 214, 0.96)",
    activeGlowOuter: "rgba(255, 106, 158, 0.76)",
    emberInk: "#f7a3c4",
    emberGlow: "rgba(244, 112, 166, 0.6)",
    hauntedInk: "#eb82b2",
    hauntedGlow: "rgba(255, 154, 198, 0.48)",
    candleCore: "#ffebd6",
    candleHalo: "rgba(255, 142, 116, 0.6)",
    lanternGlow: "rgba(255, 194, 168, 0.2)",
    borderRim: "rgba(255, 194, 218, 0.18)",
    planchetteFilter:
      "drop-shadow(0 20px 36px rgba(6, 2, 12, 0.8)) drop-shadow(0 0 18px rgba(255, 140, 184, 0.16))",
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
