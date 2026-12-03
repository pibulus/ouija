// Zero-AI Haunted Magic 8-Ball Oracle Engine
// Grounded in deterministic SHA-256 hashing, synodic lunar math,
// curated bilingual English/Spanish 8-ball pools, combinatorial micro-grammar,
// and controlled entropic board anomalies (YES/NO fakeouts, number-station digits,
// signal cutoffs, and rare EVP spirit signatures).

export type HauntName = "restless" | "heavy" | "shy" | "sharp";

export type ReadingPolarity =
  | "affirmative"
  | "negative"
  | "hazy"
  | "weird";

export type LunarPhaseName =
  | "new"
  | "waxing"
  | "full"
  | "waning";

export type OracleStep =
  | {
    kind: "key";
    key: string;
    display: string;
    spaceBefore?: boolean;
    holdMs?: number;
  }
  | { kind: "fakeout"; key: string }
  | { kind: "pause"; ms: number };

export type OracleReading = {
  // Human-readable final omen shown after GOODBYE
  displayText: string;
  // Structured board steps (excluding final GOODBYE, which the board appends)
  steps: OracleStep[];
  polarity: ReadingPolarity;
  haunt: HauntName;
  lunarPhase: LunarPhaseName;
  // True when transmission loses signal mid-phrase and drags to GOODBYE
  signalDecay?: boolean;
};

// Known astronomical new moon epoch: 2000-01-06 18:14 UTC
const NEW_MOON_EPOCH_MS = Date.UTC(2000, 0, 6, 18, 14, 0);
const SYNODIC_MONTH_MS = 29.53058867 * 24 * 60 * 60 * 1000;

export function getLunarPhase(date = new Date()): {
  name: LunarPhaseName;
  fraction: number; // 0 = new, 0.5 = full
} {
  const elapsed = date.getTime() - NEW_MOON_EPOCH_MS;
  const cycles = elapsed / SYNODIC_MONTH_MS;
  const fraction = ((cycles % 1) + 1) % 1;
  if (fraction < 0.08 || fraction >= 0.92) {
    return { name: "new", fraction };
  }
  if (fraction < 0.42) {
    return { name: "waxing", fraction };
  }
  if (fraction <= 0.58) {
    return { name: "full", fraction };
  }
  return { name: "waning", fraction };
}

function isDiaDeMuertosWindow(date: Date): boolean {
  const m = date.getUTCMonth() + 1;
  const d = date.getUTCDate();
  return (m === 10 && d === 31) || (m === 11 && (d === 1 || d === 2));
}

function isFriday13th(date: Date): boolean {
  return date.getUTCDay() === 5 && date.getUTCDate() === 13;
}

// Fast deterministic PRNG (Mulberry32) fed by SHA-256 seed bytes
class SeededRng {
  private state: number;
  constructor(seed: number) {
    this.state = seed >>> 0;
  }
  next(): number {
    this.state = (this.state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(this.state ^ (this.state >>> 15), 1 | this.state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  int(min: number, maxInclusive: number): number {
    return min + Math.floor(this.next() * (maxInclusive - min + 1));
  }
  pick<T>(list: readonly T[]): T {
    return list[Math.floor(this.next() * list.length)];
  }
  chance(probability: number): boolean {
    return this.next() < probability;
  }
}

async function seedFromStrings(parts: string[]): Promise<number> {
  const bytes = new TextEncoder().encode(parts.join(":"));
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  const view = new DataView(digest);
  // XOR two 32-bit words for wide spread
  return (view.getUint32(0) ^ view.getUint32(8)) >>> 0;
}

// ══════════════════════════════════════════════════════════
// 🎱 CURATED MAGIC 8-BALL POOLS (Short, crisp, punchy)
// ══════════════════════════════════════════════════════════

const YES_QUALIFIERS = [
  "GO SOFTLY",
  "BEFORE DARK",
  "TAKE IT",
  "DO NOT WAIT",
  "SAY IT",
  "TRUST IT",
  "ONCE ONLY",
  "SOON",
  "BY NIGHT",
  "LEAN IN",
  "IT HOLDS",
  "WORTH IT",
  "KEEP QUIET",
  "WITHOUT FEAR",
  "OPEN IT",
  "CALL FIRST",
  "SIN DUDA",
  "AHORA",
  "SIN MIEDO",
] as const;

const IMPLICIT_YES_EN = [
  "THE DOOR IS OPEN",
  "THE COIN FALLS TRUE",
  "IT ALREADY BEGAN",
  "WORTH THE COST",
  "THE SIGN HOLDS",
  "THE LADDER HOLDS",
  "YOUR TURN",
  "SAY IT TONIGHT",
  "THE SEED TOOK ROOT",
  "A SEAT WAS KEPT",
  "IT MENDS FROM HERE",
  "GOOD NEWS RIDES SLOW",
  "HELP IS NEAR",
  "THE LATCH GIVES",
  "FOLLOW THE HUM",
  "THE SONG IS TRUE",
  "A WARM HAND WAITS",
  "THE DREAM WAS TRUE",
  "CARRY THE MATCH",
  "CROSS TOMORROW",
] as const;

const IMPLICIT_YES_ES = [
  "EL CAMINO ABRE",
  "EL AMOR VUELVE",
  "SI PERO DESPACIO",
  "LA PUERTA CEDE",
  "HOY TE TOCA",
  "LA SUERTE CANTA",
] as const;

const NO_QUALIFIERS = [
  "NOT YET",
  "WALK AWAY",
  "WRONG DOOR",
  "SAVE IT",
  "ASK LATER",
  "LEAVE IT",
  "TOO SOON",
  "DO NOT BET",
  "STAY HOME",
  "NOT WORTH IT",
  "KEEP IT SHUT",
  "LET IT GO",
  "COLD TRAIL",
  "WRONG TIME",
  "NOT THIS ONE",
  "NUNCA",
  "OTRO DIA",
  "DEJALO IR",
] as const;

const IMPLICIT_NO_EN = [
  "DO NOT SIGN",
  "LEAVE IT SHUT",
  "THE WELL IS DRY",
  "NOT THIS TIME",
  "DO NOT BARGAIN",
  "SPEND NOTHING",
  "DO NOT DIG THERE",
  "WAIT IT OUT",
  "COST IS TOO HIGH",
  "THE LATCH HOLDS",
  "DO NOT LOOK BACK",
  "DO NOT ANSWER",
  "LOCK BOTH LOCKS",
  "BURY THE KEY",
  "THE MIRROR LIED",
  "CLOSE THE BOX",
  "BURN THE OLD LIST",
  "LET IT PASS",
] as const;

const IMPLICIT_NO_ES = [
  "HOY NO PROMETAS",
  "NO FUE TU CULPA",
  "CIERRA LA PUERTA",
  "NO ABRAS HOY",
  "ESPERA LA LLUVIA",
  "NO MIRES ATRAS",
] as const;

const HAZY_EN = [
  "TOO MUCH SMOKE",
  "HALF TRUE",
  "WRONG QUESTION",
  "ASK THE LIVING",
  "FLIP THE COIN",
  "BOTH ARE TRUE",
  "TRY AFTER RAIN",
  "NOT CLEAR YET",
  "ASK TWICE",
  "ASK WHAT IT COST",
  "WAIT FOR RAIN",
  "WORSE THEN BETTER",
  "SOON IS NOT TIME",
  "TELL NO ONE YET",
  "TRY THE SMALL DOOR",
  "TAKE THE LONG WAY",
  "THE GATE IS SHY",
  "THE ROAD BENDS",
  "NOT IN THIS LIGHT",
  "WAIT FOR NIGHT",
] as const;

const HAZY_ES = [
  "CENIZA NO DICE",
  "OTRA PREGUNTA",
  "ESPERA LA LUNA",
  "CASI PERO NO",
  "CANTA MAS BAJO",
] as const;

// Curated object-state pairs (every combination reads cleanly, zero Mad-Libs)
const GRAMMAR_YES_PAIRS: readonly (readonly [string, readonly string[]])[] = [
  ["DOOR", ["OPENS", "WAITS", "IS WARM"]],
  ["PATH", ["IS CLEAR", "OPENS", "HOLDS"]],
  ["LATCH", ["GIVES", "IS WARM", "HUMS"]],
  ["BRIDGE", ["HOLDS", "IS CLEAR"]],
  ["THREAD", ["HOLDS", "HUMS"]],
  ["COIN", ["IS WARM", "AGREES"]],
  ["FLAME", ["HOLDS", "IS CLEAR", "WAITS"]],
  ["BELL", ["HUMS", "AGREES"]],
  ["KEY", ["IS WARM", "WAITS"]],
];

const GRAMMAR_NO_PAIRS: readonly (readonly [string, readonly string[]])[] = [
  ["DOOR", ["IS SHUT", "IS COLD", "REFUSES"]],
  ["WATER", ["IS COLD", "IS EMPTY"]],
  ["BRIDGE", ["IS COLD", "SLIPS", "REFUSES"]],
  ["ROOM", ["IS EMPTY", "IS COLD", "WAITS"]],
  ["LATCH", ["IS COLD", "REFUSES", "IS SHUT"]],
  ["TRAIL", ["IS COLD", "SLIPS"]],
  ["LOCK", ["IS SHUT", "REFUSES", "IS COLD"]],
  ["KEY", ["IS COLD", "SLIPS"]],
  ["HOUSE", ["IS TIRED", "REFUSES", "IS SHUT"]],
];

const TIMING_HOURS = ["3", "4", "6", "7", "9", "11", "12"] as const;
const TIMING_DAYS = ["2", "3", "4", "5", "7", "9"] as const;
const TIMING_STEPS = ["2", "3", "4", "7", "9"] as const;

const SIDEWAYS_WEIRD_EN = [
  "YOU KNOW",
  "ALREADY DONE",
  "LOOK BEHIND",
  "NEITHER",
  "ASK HER",
  "ASK HIM",
  "WRONG NAME",
  "TOO LATE",
  "NOT ALONE",
  "CHECK POCKET",
  "LISTEN",
  "IT HEARD YOU",
  "KEEP ONE LIGHT",
  "THE HOUSE KNOWS",
  "COUNT THE CROWS",
  "SOMEONE KNOCKED",
] as const;

const SIDEWAYS_WEIRD_ES = [
  "YA SABES",
  "MIRA ATRAS",
  "LA CASA OYO",
  "ALGUIEN REZA",
  "NI UNO NI OTRO",
] as const;

// Signal-decay stems (the spirit starts answering clearly, then fades mid-word)
const DECAY_STEMS = [
  "DO NOT OPE",
  "WAIT FOR T",
  "YES IF YOU",
  "NO BEFORE",
  "CHECK THE",
  "TELL HER N",
  "NOT THE FI",
  "LOOK UNDER",
  "ASK BEFORE",
  "STAY AWAY",
] as const;

// Hand-tuned EVP / spirit name syllables (ancient, pronounceable, never clipped)
const EVP_ONSET = ["V", "K", "M", "Z", "S", "N", "T", "R", "L", "H"] as const;
const EVP_VOWEL = ["A", "E", "O", "U", "I"] as const;
const EVP_MID = ["R", "L", "N", "V", "Z", "K", "M"] as const;
const EVP_END = ["A", "EN", "OR", "U", "EL", "IS", "ON"] as const;

function makeSpiritName(rng: SeededRng): string {
  return rng.pick(EVP_ONSET) +
    rng.pick(EVP_VOWEL) +
    rng.pick(EVP_MID) +
    rng.pick(EVP_END);
}

// ══════════════════════════════════════════════════════════
// 🔡 STEP BUILDERS (Convert answers into board choreography)
// ══════════════════════════════════════════════════════════

function textToSteps(
  text: string,
  options?: { leadingPause?: boolean },
): OracleStep[] {
  const steps: OracleStep[] = [];
  const cleaned = text.trim().replace(/\s+/g, " ").toUpperCase();
  let pendingSpace = Boolean(options?.leadingPause);

  for (const ch of cleaned) {
    if (ch === " ") {
      if (steps.length > 0) pendingSpace = true;
      continue;
    }
    if (/^[A-Z0-9]$/.test(ch)) {
      steps.push({
        kind: "key",
        key: ch,
        display: ch,
        spaceBefore: pendingSpace,
      });
      pendingSpace = false;
    }
  }
  return steps;
}

function buildDirectAnswer(
  answerKey: "YES" | "NO",
  qualifier?: string,
  fakeoutOpposite = false,
): { displayText: string; steps: OracleStep[] } {
  const steps: OracleStep[] = [];
  if (fakeoutOpposite) {
    steps.push({ kind: "fakeout", key: answerKey === "YES" ? "NO" : "YES" });
  }
  steps.push({
    kind: "key",
    key: answerKey,
    display: answerKey,
    holdMs: qualifier ? 760 : 1250,
  });

  if (!qualifier) {
    return { displayText: answerKey, steps };
  }

  steps.push({ kind: "pause", ms: 260 });
  const tailSteps = textToSteps(qualifier);
  if (tailSteps.length > 0 && tailSteps[0].kind === "key") {
    tailSteps[0].spaceBefore = true;
  }
  steps.push(...tailSteps);

  return {
    displayText: `${answerKey} · ${qualifier}`,
    steps,
  };
}

// ══════════════════════════════════════════════════════════
// 🌙 GENERATORS PER POLARITY
// ══════════════════════════════════════════════════════════

function generateAffirmative(
  rng: SeededRng,
  lunar: LunarPhaseName,
  spanishWeight: number,
): OracleReading {
  const roll = rng.next();

  // 18%: Pure stark YES
  if (roll < 0.18) {
    const built = buildDirectAnswer("YES");
    return {
      ...built,
      polarity: "affirmative",
      haunt: lunar === "waning" ? "heavy" : "sharp",
      lunarPhase: lunar,
    };
  }

  // 40%: YES + crisp qualifier (or digit timing)
  if (roll < 0.58) {
    const qualifier = rng.chance(0.22)
      ? `IN ${rng.pick(TIMING_DAYS)} DAYS`
      : rng.pick(YES_QUALIFIERS);
    const built = buildDirectAnswer("YES", qualifier);
    return {
      ...built,
      polarity: "affirmative",
      haunt: rng.chance(0.5) ? "sharp" : "restless",
      lunarPhase: lunar,
    };
  }

  // 18%: Combinatorial affirmative grammar
  if (roll < 0.76) {
    const [obj, states] = rng.pick(GRAMMAR_YES_PAIRS);
    const text = `THE ${obj} ${rng.pick(states)}`;
    return {
      displayText: text,
      steps: textToSteps(text),
      polarity: "affirmative",
      haunt: lunar === "new" ? "shy" : "heavy",
      lunarPhase: lunar,
    };
  }

  // 24%: Curated implicit yes (EN / ES)
  const text = rng.chance(spanishWeight)
    ? rng.pick(IMPLICIT_YES_ES)
    : rng.pick(IMPLICIT_YES_EN);
  return {
    displayText: text,
    steps: textToSteps(text),
    polarity: "affirmative",
    haunt: rng.chance(0.5) ? "heavy" : "shy",
    lunarPhase: lunar,
  };
}

function generateNegative(
  rng: SeededRng,
  lunar: LunarPhaseName,
  spanishWeight: number,
): OracleReading {
  const roll = rng.next();

  // 18%: Pure blunt NO
  if (roll < 0.18) {
    const built = buildDirectAnswer("NO");
    return {
      ...built,
      polarity: "negative",
      haunt: "heavy",
      lunarPhase: lunar,
    };
  }

  // 42%: NO + crisp warning
  if (roll < 0.6) {
    const qualifier = rng.chance(0.2)
      ? `WAIT ${rng.pick(TIMING_DAYS)} DAYS`
      : rng.pick(NO_QUALIFIERS);
    const built = buildDirectAnswer("NO", qualifier);
    return {
      ...built,
      polarity: "negative",
      haunt: rng.chance(0.55) ? "heavy" : "sharp",
      lunarPhase: lunar,
    };
  }

  // 16%: Combinatorial negative grammar
  if (roll < 0.76) {
    const [obj, states] = rng.pick(GRAMMAR_NO_PAIRS);
    const text = `THE ${obj} ${rng.pick(states)}`;
    return {
      displayText: text,
      steps: textToSteps(text),
      polarity: "negative",
      haunt: "heavy",
      lunarPhase: lunar,
    };
  }

  // 24%: Curated implicit no (EN / ES)
  const text = rng.chance(spanishWeight)
    ? rng.pick(IMPLICIT_NO_ES)
    : rng.pick(IMPLICIT_NO_EN);
  return {
    displayText: text,
    steps: textToSteps(text),
    polarity: "negative",
    haunt: rng.chance(0.5) ? "heavy" : "shy",
    lunarPhase: lunar,
  };
}

function generateHazy(
  rng: SeededRng,
  lunar: LunarPhaseName,
  spanishWeight: number,
): OracleReading {
  const roll = rng.next();

  // 40%: Digit-powered Magic 8-Ball timing / condition (uses 0–9!)
  if (roll < 0.4) {
    const chanceCount = rng.pick(["1", "2", "3"]);
    const templates = [
      `ASK AT ${rng.pick(TIMING_HOURS)}`,
      `WAIT ${rng.pick(TIMING_DAYS)} DAYS`,
      `COUNT TO ${rng.pick(TIMING_STEPS)}`,
      `${rng.pick(TIMING_STEPS)} SIGNS FIRST`,
      `TRY IN ${rng.pick(TIMING_DAYS)} NIGHTS`,
      `ONLY ${chanceCount} ${chanceCount === "1" ? "CHANCE" : "CHANCES"}`,
    ];
    const text = rng.pick(templates);
    return {
      displayText: text,
      steps: textToSteps(text),
      polarity: "hazy",
      haunt: "shy",
      lunarPhase: lunar,
    };
  }

  // 60%: Classic haunted hazy answers (EN / ES)
  const text = rng.chance(spanishWeight)
    ? rng.pick(HAZY_ES)
    : rng.pick(HAZY_EN);
  return {
    displayText: text,
    steps: textToSteps(text),
    polarity: "hazy",
    haunt: rng.chance(0.6) ? "shy" : "restless",
    lunarPhase: lunar,
  };
}

function generateWeird(
  rng: SeededRng,
  lunar: LunarPhaseName,
  spanishWeight: number,
): OracleReading {
  const roll = rng.next();

  // 28%: Dramatic YES/NO mind-change fakeout!
  if (roll < 0.28) {
    const finalAnswer: "YES" | "NO" = rng.chance(0.45) ? "YES" : "NO";
    const qualifier = rng.chance(0.55)
      ? (finalAnswer === "YES"
        ? rng.pick(["WAIT", "BARELY", "AT A COST", "ONCE ONLY"])
        : rng.pick(["NOT YET", "TURN BACK", "WRONG DOOR", "TOO SOON"]))
      : undefined;
    const built = buildDirectAnswer(finalAnswer, qualifier, true);
    return {
      ...built,
      polarity: "weird",
      haunt: "restless",
      lunarPhase: lunar,
    };
  }

  // 24%: Shortwave number-station transmission (heavily uses 0–9!)
  if (roll < 0.52) {
    const d1 = rng.int(1, 9);
    const d2 = rng.int(0, 9);
    const d3 = rng.int(0, 9);
    const times = rng.pick(["3", "7", "9"]);
    const days = rng.pick(TIMING_DAYS);
    const variants: { displayText: string; steps: OracleStep[] }[] = [
      {
        displayText: `ROOM ${d1}${d2}${d3}`,
        steps: textToSteps(`ROOM ${d1}${d2}${d3}`),
      },
      {
        displayText: `${d1} ${d2} ${d1} WAIT`,
        steps: textToSteps(`${d1} ${d2} ${d1} WAIT`),
      },
      {
        displayText: `${times} TIMES NO`,
        steps: [
          ...textToSteps(`${times} TIMES`),
          { kind: "pause", ms: 200 },
          {
            kind: "key",
            key: "NO",
            display: "NO",
            spaceBefore: true,
            holdMs: 820,
          },
        ],
      },
      {
        displayText: `${days} DAYS THEN YES`,
        steps: [
          ...textToSteps(`${days} DAYS THEN`),
          { kind: "pause", ms: 200 },
          {
            kind: "key",
            key: "YES",
            display: "YES",
            spaceBefore: true,
            holdMs: 820,
          },
        ],
      },
      {
        displayText: `0 CHANCE`,
        steps: textToSteps(`0 CHANCE`),
      },
    ];
    const picked = rng.pick(variants);
    return {
      ...picked,
      polarity: "weird",
      haunt: "sharp",
      lunarPhase: lunar,
    };
  }

  // 20%: Signal decay cutoff (spirit loses strength mid-word -> drags to GOODBYE)
  if (roll < 0.72) {
    const stem = rng.pick(DECAY_STEMS);
    return {
      displayText: `${stem}...`,
      steps: textToSteps(stem),
      polarity: "weird",
      haunt: "restless",
      lunarPhase: lunar,
      signalDecay: true,
    };
  }

  // 14%: Rare EVP spirit signature + YES/NO or warning
  if (roll < 0.86) {
    const spirit = makeSpiritName(rng);
    const verdict: "YES" | "NO" = rng.chance(0.5) ? "YES" : "NO";
    if (rng.chance(0.65)) {
      return {
        displayText: `${spirit} SAYS ${verdict}`,
        steps: [
          ...textToSteps(`${spirit} SAYS`),
          { kind: "pause", ms: 200 },
          {
            kind: "key",
            key: verdict,
            display: verdict,
            spaceBefore: true,
            holdMs: 820,
          },
        ],
        polarity: "weird",
        haunt: "sharp",
        lunarPhase: lunar,
      };
    }
    const text = `${spirit} WAITS`;
    return {
      displayText: text,
      steps: textToSteps(text),
      polarity: "weird",
      haunt: "shy",
      lunarPhase: lunar,
    };
  }

  // 14%: Uncanny sideways 8-Ball answer (EN / ES)
  const text = rng.chance(spanishWeight)
    ? rng.pick(SIDEWAYS_WEIRD_ES)
    : rng.pick(SIDEWAYS_WEIRD_EN);
  return {
    displayText: text,
    steps: textToSteps(text),
    polarity: "weird",
    haunt: "restless",
    lunarPhase: lunar,
  };
}

// ══════════════════════════════════════════════════════════
// 🔮 PUBLIC ENTRY POINTS
// ══════════════════════════════════════════════════════════

export async function generateOracleReading(params: {
  seedKey: string;
  date?: Date;
}): Promise<OracleReading> {
  const date = params.date ?? new Date();
  const dayStr = date.toISOString().slice(0, 10);
  const lunar = getLunarPhase(date);

  // Combine global daily "room climate" with personal seed
  const [personalSeed, climateSeed] = await Promise.all([
    seedFromStrings(["ghost-note-8ball-v2", dayStr, params.seedKey]),
    seedFromStrings(["ghost-note-climate-v2", dayStr]),
  ]);

  const rng = new SeededRng((personalSeed ^ (climateSeed >>> 3)) >>> 0);

  // Balanced haunted 8-Ball distribution:
  // Baseline: ~34% affirmative, ~26% negative, ~20% hazy, ~20% entropic weirdness
  // Full/New moon & Friday 13th nudge weirdness up slightly (~26%)
  let weirdChance = 0.2;
  if (lunar.name === "full" || lunar.name === "new") weirdChance += 0.05;
  if (isFriday13th(date)) weirdChance += 0.07;

  // Spanish voice naturally weaves in (~16% normal, ~42% around Dia de Muertos)
  const spanishWeight = isDiaDeMuertosWindow(date) ? 0.42 : 0.16;

  // Remaining weight split across affirmative / negative / hazy with subtle lunar bias
  const clearPool = 1 - weirdChance;
  const affShare = lunar.name === "waxing"
    ? 0.45
    : lunar.name === "waning"
    ? 0.39
    : 0.42;
  const negShare = lunar.name === "waning" ? 0.36 : 0.33;

  const roll = rng.next();
  if (roll < weirdChance) {
    return generateWeird(rng, lunar.name, spanishWeight);
  }
  const clearRoll = (roll - weirdChance) / clearPool;
  if (clearRoll < affShare) {
    return generateAffirmative(rng, lunar.name, spanishWeight);
  }
  if (clearRoll < affShare + negShare) {
    return generateNegative(rng, lunar.name, spanishWeight);
  }
  return generateHazy(rng, lunar.name, spanishWeight);
}

export function drawRandomSeedKey(): string {
  const bytes = new Uint8Array(12);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}
