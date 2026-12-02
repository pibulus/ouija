import type { JSX } from "preact";
import { useCallback, useEffect, useRef, useState } from "preact/hooks";
import SpiritBoard from "../components/SpiritBoard.tsx";
import {
  type BoardTheme,
  type BoardThemeId,
  getBoardThemeById,
} from "../utils/boardThemes.ts";
import { BOARD_KEYS } from "../utils/boardVectorData.ts";
import type { HauntName, OracleReading } from "../utils/oracleEngine.ts";

type Vec2 = { x: number; y: number };
type SpelledToken = {
  id: number;
  text: string;
  kind: "char" | "word" | "space" | "sep";
};
type DustMote = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  alpha: number;
  phase: number;
  speed: number;
};
type HauntProfile = {
  name: HauntName;
  speedMultiplier: number;
  pauseMultiplier: number;
  driftMultiplier: number;
  overshootChance: number;
  hesitationChance: number;
  grainOpacity: number;
  grainContrast: number;
  toneShift: number;
  finalHoldMs: number;
};

type Props = {
  initialReading: OracleReading;
  themeId?: BoardThemeId;
  startDelayMs?: number;
  pauseMs?: number;
  speedPxPerSec?: number;
};

const PLANCHETTE_SIZE = 168;
const PLANCHETTE_EYE_ANCHOR = { x: 0.5, y: 0.37 };
const LANDING_DRIFT_PX = 1.1;
const GOODBYE_DRIFT_PX = 1.4;
const EMBER_LINGER_MS = 6500;
const WORD_PAUSE_MS = 230;
const FILM_GRAIN_MIN_FRAME_MS = 84;
const FILM_GRAIN_FRAME_JITTER_MS = 90;

const HAUNT_PROFILES: Record<HauntName, HauntProfile> = {
  restless: {
    name: "restless",
    speedMultiplier: 1.04,
    pauseMultiplier: 0.92,
    driftMultiplier: 1.15,
    overshootChance: 0.34,
    hesitationChance: 0.14,
    grainOpacity: 0.24,
    grainContrast: 1.32,
    toneShift: 1.06,
    finalHoldMs: 1350,
  },
  heavy: {
    name: "heavy",
    speedMultiplier: 0.82,
    pauseMultiplier: 1.2,
    driftMultiplier: 0.85,
    overshootChance: 0.22,
    hesitationChance: 0.14,
    grainOpacity: 0.2,
    grainContrast: 1.18,
    toneShift: 0.84,
    finalHoldMs: 1750,
  },
  shy: {
    name: "shy",
    speedMultiplier: 0.9,
    pauseMultiplier: 1.12,
    driftMultiplier: 1,
    overshootChance: 0.18,
    hesitationChance: 0.16,
    grainOpacity: 0.19,
    grainContrast: 1.14,
    toneShift: 0.94,
    finalHoldMs: 1550,
  },
  sharp: {
    name: "sharp",
    speedMultiplier: 1.0,
    pauseMultiplier: 0.96,
    driftMultiplier: 1.0,
    overshootChance: 0.26,
    hesitationChance: 0.1,
    grainOpacity: 0.22,
    grainContrast: 1.26,
    toneShift: 1.14,
    finalHoldMs: 1350,
  },
};

function buildThemeCssVars(theme: BoardTheme): JSX.CSSProperties {
  return {
    "--room-bg": theme.roomBg,
    "--room-glow-a": theme.roomGlowA,
    "--room-glow-b": theme.roomGlowB,
    "--board-frame-ink": theme.frameInk,
    "--board-title-ink": theme.titleInk,
    "--board-answer-ink": theme.answerInk,
    "--board-letter-ink": theme.letterInk,
    "--key-prox-ink": theme.proxInk,
    "--key-active-ink": theme.activeInk,
    "--key-active-glow-inner": theme.activeGlowInner,
    "--key-active-glow-outer": theme.activeGlowOuter,
    "--key-ember-ink": theme.emberInk,
    "--key-ember-glow": theme.emberGlow,
    "--key-haunted-ink": theme.hauntedInk,
    "--key-haunted-glow": theme.hauntedGlow,
    "--lantern-glow": theme.lanternGlow,
    "--board-rim": theme.borderRim,
    "--planchette-filter": theme.planchetteFilter,
  } as JSX.CSSProperties;
}

export default function PlanchetteBoard({
  initialReading,
  themeId = "charcoal",
  startDelayMs = 640,
  pauseMs = 520,
  speedPxPerSec = 290,
}: Props) {
  const theme = getBoardThemeById(themeId);
  const sceneRef = useRef<HTMLElement | null>(null);
  const boardWrapRef = useRef<HTMLDivElement | null>(null);
  const boardRef = useRef<HTMLDivElement | null>(null);
  const planchetteRef = useRef<HTMLDivElement | null>(null);
  const filmCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const dustCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const backgroundAudioRef = useRef<HTMLAudioElement | null>(null);
  const hauntRef = useRef<HauntProfile>(
    HAUNT_PROFILES[initialReading.haunt] ?? HAUNT_PROFILES.heavy,
  );
  const keyElementsRef = useRef(new Map<string, SVGGElement>());
  const emberTimersRef = useRef(
    new Map<string, ReturnType<typeof setTimeout>>(),
  );
  const nearKeysRef = useRef(new Set<string>());
  const keyCentersRef = useRef(new Map<string, Vec2>());
  const boardSizeRef = useRef<Vec2>({ x: 0, y: 0 });
  const sceneSizeRef = useRef<Vec2>({ x: 0, y: 0 });
  const boardWrapSizeRef = useRef<Vec2>({ x: 0, y: 0 });
  const planchetteSizeRef = useRef<Vec2>({
    x: PLANCHETTE_SIZE,
    y: Math.round((PLANCHETTE_SIZE * 2) / 3),
  });
  const cameraOffsetRef = useRef<Vec2>({ x: 0, y: 0 });
  const runningRef = useRef(false);
  const cancelledRef = useRef(false);
  const tokenCounterRef = useRef(0);

  const [reading, setReading] = useState<OracleReading>(initialReading);
  const [phase, setPhase] = useState<"summoning" | "spelling" | "complete">(
    "summoning",
  );
  const [boardReady, setBoardReady] = useState(false);
  const [drawingAnother, setDrawingAnother] = useState(false);
  const [spelledTokens, setSpelledTokens] = useState<SpelledToken[]>([]);

  const handleRegisterKey = useCallback(
    (key: string, el: SVGGElement | null) => {
      if (!el) {
        keyElementsRef.current.delete(key);
        return;
      }
      keyElementsRef.current.set(key, el);
    },
    [],
  );

  useEffect(() => {
    const boardEl = boardRef.current;
    if (!boardEl) return;
    const recompute = () => recomputeLayout();
    recompute();
    setBoardReady(true);
    const resizeObserver = new ResizeObserver(recompute);
    resizeObserver.observe(boardEl);
    globalThis.addEventListener("resize", recompute);
    return () => {
      resizeObserver.disconnect();
      globalThis.removeEventListener("resize", recompute);
    };
  }, []);

  useEffect(() => {
    const planchette = planchetteRef.current;
    if (!planchette) return;
    planchette.style.opacity = "0";
    planchette.style.transform = "translate(-9999px, -9999px)";
  }, []);

  useEffect(() => {
    const canvas = filmCanvasRef.current;
    if (!canvas || shouldReduceMotion()) return;
    return startFilmGrain(canvas, hauntRef);
  }, []);

  useEffect(() => {
    const canvas = dustCanvasRef.current;
    if (!canvas || shouldReduceMotion()) return;
    return startDustMotes(canvas);
  }, []);

  useEffect(() => {
    hauntRef.current = HAUNT_PROFILES[reading.haunt] ?? HAUNT_PROFILES.heavy;
  }, [reading]);

  useEffect(() => {
    return () => {
      cancelledRef.current = true;
      clearAllKeyStates();
      backgroundAudioRef.current?.pause();
    };
  }, []);

  useEffect(() => {
    if (phase !== "summoning" || shouldReduceMotion()) return;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const schedule = () => {
      timer = globalThis.setTimeout(() => {
        if (stopped || phase !== "summoning") return;
        pulseWaitingLetter();
        schedule();
      }, randomBetween(1250, 2700));
    };

    schedule();

    return () => {
      stopped = true;
      if (timer !== undefined) globalThis.clearTimeout(timer);
      keyElementsRef.current.forEach((el) => el.classList.remove("is-haunted"));
    };
  }, [phase]);

  function handleSummon() {
    if (runningRef.current || phase !== "summoning") {
      return;
    }
    setBoardReady(true);
    recomputeLayout();
    cancelledRef.current = false;
    setSpelledTokens([]);
    tokenCounterRef.current = 0;
    clearAllKeyStates();
    try {
      cueBackgroundAudio();
    } catch {
      // Audio autoplay policy fails gracefully
    }
    try {
      openingTone();
    } catch {
      // Web Audio fails gracefully
    }
    beginReading(reading);
  }

  async function handleAskAnother() {
    if (drawingAnother || runningRef.current) return;
    setDrawingAnother(true);
    try {
      const res = await fetch("/api/draw", {
        headers: { Accept: "application/json" },
        cache: "no-store",
      });
      if (!res.ok) throw new Error(`Draw failed: ${res.status}`);
      const payload = await res.json() as { reading?: OracleReading };
      if (!payload.reading) throw new Error("Empty reading");
      clearAllKeyStates();
      setSpelledTokens([]);
      tokenCounterRef.current = 0;
      setReading(payload.reading);
      setPhase("summoning");
    } catch {
      // Fallback: reload home if network drops
      globalThis.location.href = "/";
    } finally {
      setDrawingAnother(false);
    }
  }

  function beginReading(activeReading: OracleReading) {
    if (runningRef.current) return;
    setPhase("spelling");
    runningRef.current = true;
    void (async () => {
      try {
        if (!shouldReduceMotion()) {
          await delay(startDelayMs);
        }
        if (cancelledRef.current) return;
        await waitForBoardLayout();
        if (cancelledRef.current) return;
        if (shouldReduceMotion()) {
          setCameraOffset({ x: 0, y: 0 });
          await delay(250);
        } else {
          await animateReading(activeReading);
        }
        if (!cancelledRef.current) setPhase("complete");
      } finally {
        runningRef.current = false;
      }
    })();
  }

  async function animateReading(activeReading: OracleReading) {
    const planchette = planchetteRef.current;
    const board = boardRef.current;
    if (!planchette || !board) return;
    recomputeLayout();
    const centers = keyCentersRef.current;
    if (!activeReading.steps.length || !centers.size) return;

    const boardSize = boardSizeRef.current;
    const planchetteHeight = planchetteSizeRef.current.y || PLANCHETTE_SIZE;
    const margin = planchetteHeight * 0.18;
    const start = {
      x: boardSize.x * 0.85,
      y: Math.min(boardSize.y - margin, boardSize.y * 0.84),
    };
    const exit = {
      x: boardSize.x * 0.18,
      y: Math.min(boardSize.y - margin * 0.6, boardSize.y * 0.86),
    };

    const haunt = HAUNT_PROFILES[activeReading.haunt] ?? HAUNT_PROFILES.heavy;
    hauntRef.current = haunt;
    const readingSpeed = speedPxPerSec * haunt.speedMultiplier;
    const readingPause = pauseMs * haunt.pauseMultiplier;

    setPlanchettePosition(planchette, start);
    setLanternVisibility(1);
    await fade(planchette, 0, 1, 660);
    if (cancelledRef.current) return;

    let cursor = { ...start };
    let lastKey: string | null = null;
    let lastWasWholeWord = false;

    for (const step of activeReading.steps) {
      if (cancelledRef.current) return;

      if (step.kind === "pause") {
        await delay(step.ms * haunt.pauseMultiplier);
        continue;
      }

      if (step.kind === "fakeout") {
        const fakePoint = centers.get(step.key);
        if (!fakePoint) continue;
        const fakeLanding = driftLanding(fakePoint, LANDING_DRIFT_PX * 1.6);
        await movePlanchetteWithSpring(
          planchette,
          cursor,
          fakeLanding,
          readingSpeed * 0.84,
          false,
        );
        if (cancelledRef.current) return;
        setKeyHaunted(step.key, true);
        softKnock();
        await delay(360 * haunt.pauseMultiplier);
        if (cancelledRef.current) return;
        softKnock();
        await delay(180 * haunt.pauseMultiplier);
        if (cancelledRef.current) return;
        setKeyHaunted(step.key, false);
        cursor = fakeLanding;
        lastKey = null;
        continue;
      }

      const point = centers.get(step.key);
      if (!point) continue;

      if (step.spaceBefore) {
        await delay(WORD_PAUSE_MS * haunt.pauseMultiplier);
        if (cancelledRef.current) return;
      }

      const isWholeWord = step.key === "YES" || step.key === "NO";
      const landing = driftLanding(
        point,
        LANDING_DRIFT_PX * haunt.driftMultiplier,
      );

      if (step.key === lastKey) {
        const liftPoint = {
          x: cursor.x + randomBetween(-14, 14),
          y: cursor.y - randomBetween(42, 66),
        };
        await movePlanchetteWithSpring(
          planchette,
          cursor,
          liftPoint,
          readingSpeed * 0.78,
          false,
        );
        if (cancelledRef.current) return;
        await delay(randomBetween(140, 210));
        if (cancelledRef.current) return;
        await movePlanchetteWithSpring(
          planchette,
          liftPoint,
          landing,
          readingSpeed * 0.82,
          false,
        );
      } else {
        // Keep YES/NO strikes decisive; allow subtle eerie hesitations on letters
        if (!isWholeWord) {
          const falseTarget = pickHesitationTarget(step.key, point);
          if (falseTarget && Math.random() < haunt.hesitationChance) {
            const falseLanding = driftLanding(
              falseTarget.point,
              LANDING_DRIFT_PX * 1.4,
            );
            await movePlanchetteWithSpring(
              planchette,
              cursor,
              falseLanding,
              readingSpeed * 0.72,
              false,
            );
            if (cancelledRef.current) return;
            setKeyHaunted(falseTarget.key, true);
            softKnock();
            await delay(randomBetween(160, 270) * haunt.pauseMultiplier);
            if (cancelledRef.current) return;
            setKeyHaunted(falseTarget.key, false);
            cursor = falseLanding;
          }
        }
        if (cancelledRef.current) return;
        await movePlanchetteWithSpring(
          planchette,
          cursor,
          landing,
          isWholeWord ? readingSpeed * 0.88 : readingSpeed,
          !isWholeWord,
        );
      }

      if (cancelledRef.current) return;

      activateKeyStrike(step.key);
      appendWhisperToken(step.display, {
        spaceBefore: Boolean(step.spaceBefore),
        isWholeWord,
        afterWholeWord: lastWasWholeWord,
      });

      if (isWholeWord) {
        answerTone(step.key as "YES" | "NO");
      } else {
        softBlip();
      }

      const holdMs = step.holdMs ?? (readingPause + randomBetween(-45, 110));
      await delay(holdMs);
      if (cancelledRef.current) return;

      coolKeyToEmber(step.key);
      cursor = landing;
      lastKey = step.key;
      lastWasWholeWord = isWholeWord;
    }

    // Signal decay: spirit loses grip mid-word and shivers toward GOODBYE
    if (activeReading.signalDecay) {
      softKnock();
      appendEllipsisToken();
      await delay(340);
      if (cancelledRef.current) return;
    }

    // Final strike on GOODBYE
    const goodbyePoint = centers.get("GOODBYE");
    if (goodbyePoint) {
      const goodbyeLanding = driftLanding(
        goodbyePoint,
        GOODBYE_DRIFT_PX * haunt.driftMultiplier,
      );
      await movePlanchetteWithSpring(
        planchette,
        cursor,
        goodbyeLanding,
        activeReading.signalDecay ? readingSpeed * 0.56 : readingSpeed * 0.86,
        false,
      );
      if (cancelledRef.current) return;
      activateKeyStrike("GOODBYE");
      goodbyeTone();
      await delay(haunt.finalHoldMs);
      if (cancelledRef.current) return;
      coolKeyToEmber("GOODBYE");
      cursor = goodbyeLanding;
    }

    await delay(260);
    if (cancelledRef.current) return;

    await movePlanchetteWithSpring(
      planchette,
      cursor,
      exit,
      readingSpeed * 0.82,
      false,
    );
    if (cancelledRef.current) return;

    setLanternVisibility(0);
    clearProximityKeys();
    await fade(planchette, 1, 0, 740);
    if (cancelledRef.current) return;

    planchette.style.transform = "translate(-9999px, -9999px)";
    await settleCamera();
  }

  function appendWhisperToken(
    text: string,
    opts: {
      spaceBefore: boolean;
      isWholeWord: boolean;
      afterWholeWord: boolean;
    },
  ) {
    setSpelledTokens((prev) => {
      const additions: SpelledToken[] = [];
      if (prev.length > 0 && opts.spaceBefore) {
        if (opts.afterWholeWord) {
          tokenCounterRef.current += 1;
          additions.push({
            id: tokenCounterRef.current,
            text: "—",
            kind: "sep",
          });
        } else {
          tokenCounterRef.current += 1;
          additions.push({
            id: tokenCounterRef.current,
            text: "\u00A0",
            kind: "space",
          });
        }
      }
      tokenCounterRef.current += 1;
      additions.push({
        id: tokenCounterRef.current,
        text,
        kind: opts.isWholeWord ? "word" : "char",
      });
      return [...prev, ...additions];
    });
  }

  function appendEllipsisToken() {
    setSpelledTokens((prev) => {
      tokenCounterRef.current += 1;
      return [
        ...prev,
        { id: tokenCounterRef.current, text: "...", kind: "word" },
      ];
    });
  }

  return (
    <section
      class={`board-scene theme-${theme.id} phase-${phase}`}
      style={buildThemeCssVars(theme)}
      ref={sceneRef}
      aria-label="Spirit board reading"
      aria-busy={phase === "spelling"}
    >
      <div class="room-candle-ambience" aria-hidden="true" />
      <canvas
        ref={dustCanvasRef}
        class="dust-motes"
        aria-hidden="true"
      />

      <div class="board-wrap" ref={boardWrapRef}>
        <div class="board-grid" ref={boardRef}>
          <SpiritBoard theme={theme} onRegisterKey={handleRegisterKey} />
          <div class="board-candle-wash" aria-hidden="true" />
          <div class="board-lantern" aria-hidden="true" />
          <div ref={planchetteRef} class="planchette" aria-hidden="true">
            <img
              src="/planchette.png"
              alt=""
              aria-hidden="true"
              draggable={false}
            />
          </div>
          <canvas
            ref={filmCanvasRef}
            class="film-grain"
            aria-hidden="true"
          />
        </div>
      </div>

      <audio
        ref={backgroundAudioRef}
        src="/ambient_loop.mp3"
        preload="none"
        loop
        playsInline
        class="ambient-player"
      />

      {phase === "spelling" && (
        <div
          class={`live-whisper ${spelledTokens.length ? "has-text" : ""}`}
          aria-hidden="true"
        >
          <span class="live-whisper-track">
            {spelledTokens.map((token) => (
              <span
                key={token.id}
                class={token.kind === "space"
                  ? "whisper-space"
                  : token.kind === "sep"
                  ? "whisper-sep"
                  : token.kind === "word"
                  ? "whisper-word"
                  : "whisper-char"}
              >
                {token.text}
              </span>
            ))}
          </span>
        </div>
      )}

      <p
        class={`oracle-result ${phase === "complete" ? "is-complete" : ""}`}
        aria-live="polite"
        aria-atomic="true"
        role="status"
      >
        {phase === "complete"
          ? (
            <>
              The board says <span>{reading.displayText}</span>
            </>
          )
          : phase === "spelling"
          ? "The board is moving."
          : boardReady
          ? "The board is waiting."
          : "The board is waking."}
      </p>

      {phase === "summoning" && (
        <div class="summon-actions">
          <p class="ritual-prompt" aria-hidden="true">Ask in silence.</p>
          <button
            class="oracle-action summon-action"
            type="button"
            disabled={!boardReady}
            onClick={handleSummon}
            aria-label="Summon the board"
          >
            Summon
          </button>
        </div>
      )}

      {phase === "complete" && (
        <div class="reading-actions">
          <a
            class="oracle-action"
            href="/"
            aria-label="Return for another daily omen tomorrow"
          >
            Ask Tomorrow
          </a>
          <button
            type="button"
            class="ask-another-link"
            disabled={drawingAnother}
            onClick={handleAskAnother}
          >
            {drawingAnother ? "Listening..." : "Ask Another"}
          </button>
        </div>
      )}
    </section>
  );

  function clearAllKeyStates() {
    emberTimersRef.current.forEach((timer) => globalThis.clearTimeout(timer));
    emberTimersRef.current.clear();
    nearKeysRef.current.clear();
    keyElementsRef.current.forEach((el) => {
      el.classList.remove("is-active", "is-ember", "is-near", "is-haunted");
    });
  }

  function clearProximityKeys() {
    nearKeysRef.current.forEach((key) => {
      keyElementsRef.current.get(key)?.classList.remove("is-near");
    });
    nearKeysRef.current.clear();
  }

  function activateKeyStrike(key: string) {
    const el = keyElementsRef.current.get(key);
    if (!el) return;
    const prevTimer = emberTimersRef.current.get(key);
    if (prevTimer !== undefined) {
      globalThis.clearTimeout(prevTimer);
      emberTimersRef.current.delete(key);
    }
    el.classList.remove("is-ember", "is-haunted");
    el.classList.add("is-active");
  }

  function coolKeyToEmber(key: string) {
    const el = keyElementsRef.current.get(key);
    if (!el) return;
    el.classList.remove("is-active");
    el.classList.remove("is-ember");
    void el.getBoundingClientRect();
    el.classList.add("is-ember");

    const prevTimer = emberTimersRef.current.get(key);
    if (prevTimer !== undefined) globalThis.clearTimeout(prevTimer);

    const timer = globalThis.setTimeout(() => {
      el.classList.remove("is-ember");
      emberTimersRef.current.delete(key);
    }, EMBER_LINGER_MS);
    emberTimersRef.current.set(key, timer);
  }

  function setKeyHaunted(key: string, active: boolean) {
    const el = keyElementsRef.current.get(key);
    if (!el) return;
    el.classList.toggle("is-haunted", active);
  }

  function updateProximityGlow(point: Vec2) {
    const board = boardSizeRef.current;
    if (!board.x || !board.y) return;
    const radius = board.x * 0.088;
    const radiusSq = radius * radius;
    const centers = keyCentersRef.current;
    const prevNear = nearKeysRef.current;
    const nextNear = new Set<string>();

    for (const [key, center] of centers.entries()) {
      const dx = center.x - point.x;
      const dy = center.y - point.y;
      if (dx * dx + dy * dy <= radiusSq) {
        nextNear.add(key);
      }
    }

    for (const key of prevNear) {
      if (!nextNear.has(key)) {
        keyElementsRef.current.get(key)?.classList.remove("is-near");
      }
    }
    for (const key of nextNear) {
      if (!prevNear.has(key)) {
        keyElementsRef.current.get(key)?.classList.add("is-near");
      }
    }
    nearKeysRef.current = nextNear;
  }

  function setLanternVisibility(opacity: number) {
    const board = boardRef.current;
    if (!board) return;
    board.style.setProperty("--lantern-opacity", opacity.toFixed(2));
  }

  function pulseWaitingLetter() {
    const keys = BOARD_KEYS.filter(({ key }) => key.length === 1);
    const key = keys[Math.floor(Math.random() * keys.length)]?.key;
    if (!key) return;
    setKeyHaunted(key, true);
    globalThis.setTimeout(
      () => setKeyHaunted(key, false),
      randomBetween(560, 1020),
    );
  }

  function pickHesitationTarget(targetKey: string, targetPoint: Vec2) {
    if (targetKey === "GOODBYE") return null;
    const boardWidth = boardSizeRef.current.x || 900;
    const minDist = boardWidth * 0.055;
    const maxDist = boardWidth * 0.2;
    const candidates = Array.from(keyCentersRef.current.entries())
      .filter(([key]) => key !== targetKey && key.length === 1)
      .map(([key, point]) => ({
        key,
        point,
        distance: Math.hypot(point.x - targetPoint.x, point.y - targetPoint.y),
      }))
      .filter(({ distance }) => distance > minDist && distance < maxDist);
    if (!candidates.length) return null;
    return candidates[Math.floor(Math.random() * candidates.length)];
  }

  async function movePlanchetteWithSpring(
    el: HTMLElement,
    start: Vec2,
    end: Vec2,
    speed: number,
    allowOvershoot = true,
  ) {
    const shouldOvershoot = allowOvershoot &&
      Math.hypot(end.x - start.x, end.y - start.y) > 95 &&
      Math.random() < hauntRef.current.overshootChance;

    if (shouldOvershoot) {
      const overshoot = overshootPoint(start, end);
      await movePlanchetteArc(
        el,
        start,
        overshoot,
        speed * randomBetween(0.92, 1.04),
        randomBetween(0.1, 0.16),
      );
      if (cancelledRef.current) return;
      await delay(randomBetween(60, 120));
      if (cancelledRef.current) return;
      await movePlanchetteArc(
        el,
        overshoot,
        end,
        speed * randomBetween(0.56, 0.68),
        randomBetween(0.02, 0.06),
      );
      return;
    }

    await movePlanchetteArc(
      el,
      start,
      end,
      speed,
      randomBetween(0.08, 0.15),
    );
  }

  async function movePlanchetteArc(
    el: HTMLElement,
    start: Vec2,
    end: Vec2,
    speed: number,
    arcStrength: number,
  ) {
    const distance = Math.hypot(end.x - start.x, end.y - start.y);
    const duration = Math.max(540, (distance / Math.max(speed, 1)) * 1000);
    const control = controlForArc(start, end, arcStrength);
    await rafTween(duration, (t) => {
      if (cancelledRef.current) return;
      const eased = easeInOutSine(t);
      const point = quadBezier(start, control, end, eased);
      setPlanchettePosition(el, point);
    });
  }

  function driftLanding(point: Vec2, radius: number): Vec2 {
    const angle = Math.random() * Math.PI * 2;
    const amount = Math.random() ** 0.72 * radius;
    return constrainToBoard({
      x: point.x + Math.cos(angle) * amount,
      y: point.y + Math.sin(angle) * amount,
    });
  }

  function overshootPoint(start: Vec2, end: Vec2): Vec2 {
    const dx = end.x - start.x;
    const dy = end.y - start.y;
    const distance = Math.hypot(dx, dy);
    if (distance < 1) return { ...end };
    const stretch = randomBetween(14, 30);
    const sideSlip = randomBetween(-12, 12);
    const nx = dx / distance;
    const ny = dy / distance;
    return constrainToBoard({
      x: end.x + nx * stretch - ny * sideSlip,
      y: end.y + ny * stretch + nx * sideSlip,
    });
  }

  function constrainToBoard(point: Vec2): Vec2 {
    const board = boardSizeRef.current;
    if (!board.x || !board.y) return point;
    const padding = Math.max(14, planchetteSizeRef.current.y * 0.08);
    return {
      x: clamp(point.x, padding, board.x - padding),
      y: clamp(point.y, padding, board.y - padding),
    };
  }

  function setPlanchettePosition(el: HTMLElement, point: Vec2) {
    const { x: width, y: height } = planchetteSizeRef.current;
    const anchorX = width * PLANCHETTE_EYE_ANCHOR.x;
    const anchorY = height * PLANCHETTE_EYE_ANCHOR.y;
    const drift = performance.now();
    const rotation = Math.sin(drift / 240) * 1.2 + Math.sin(drift / 97) * 0.42;
    const scale = 1 + Math.sin(drift / 350) * 0.006;
    el.style.transform = `translate(${(point.x - anchorX).toFixed(2)}px, ${
      (point.y - anchorY).toFixed(2)
    }px) rotate(${rotation.toFixed(2)}deg) scale(${scale.toFixed(3)})`;

    const board = boardRef.current;
    const boardSize = boardSizeRef.current;
    if (board && boardSize.x > 0 && boardSize.y > 0) {
      board.style.setProperty(
        "--lantern-x",
        `${((point.x / boardSize.x) * 100).toFixed(2)}%`,
      );
      board.style.setProperty(
        "--lantern-y",
        `${((point.y / boardSize.y) * 100).toFixed(2)}%`,
      );
    }

    updateProximityGlow(point);
    setCameraForPoint(point);
  }

  function setCameraForPoint(point: Vec2) {
    if (!isMobileCameraEnabled()) {
      if (cameraOffsetRef.current.x || cameraOffsetRef.current.y) {
        setCameraOffset({ x: 0, y: 0 });
      }
      return;
    }
    setCameraOffset(cameraOffsetForPoint(point));
  }

  function cameraOffsetForPoint(point: Vec2): Vec2 {
    const scene = sceneRef.current;
    const boardWrap = boardWrapRef.current;
    if (!scene || !boardWrap) return { x: 0, y: 0 };

    const viewport = sceneSizeRef.current;
    const board = boardWrapSizeRef.current;
    if (!viewport.x || !viewport.y || !board.x || !board.y) {
      return { x: 0, y: 0 };
    }
    const base = {
      x: (viewport.x - board.x) / 2,
      y: (viewport.y - board.y) / 2,
    };

    const desired = {
      x: viewport.x * 0.5 - base.x - point.x,
      y: viewport.y * 0.44 - base.y - point.y,
    };
    const xRange = cameraRange(viewport.x, board.x, base.x);
    const yRange = cameraRange(viewport.y, board.y, base.y);

    return {
      x: clamp(desired.x, xRange.min, xRange.max),
      y: clamp(desired.y, yRange.min, yRange.max),
    };
  }

  function cameraRange(viewport: number, board: number, base: number) {
    if (board > viewport) {
      return {
        min: viewport - board - base,
        max: -base,
      };
    }
    const range = Math.min(110, Math.max(0, (viewport - board) / 2));
    return { min: -range, max: range };
  }

  function setCameraOffset(offset: Vec2) {
    if (cancelledRef.current) return;
    const boardWrap = boardWrapRef.current;
    if (!boardWrap) return;
    cameraOffsetRef.current = offset;
    boardWrap.style.setProperty("--camera-x", `${offset.x.toFixed(2)}px`);
    boardWrap.style.setProperty("--camera-y", `${offset.y.toFixed(2)}px`);
  }

  async function settleCamera() {
    if (!isMobileCameraEnabled()) {
      setCameraOffset({ x: 0, y: 0 });
      return;
    }

    const start = cameraOffsetRef.current;
    if (Math.hypot(start.x, start.y) < 1) return;
    await rafTween(700, (t) => {
      if (cancelledRef.current) return;
      const eased = easeInOutSine(t);
      setCameraOffset({
        x: start.x * (1 - eased),
        y: start.y * (1 - eased),
      });
    });
  }

  function isMobileCameraEnabled() {
    return globalThis.matchMedia?.("(max-width: 720px)").matches ?? false;
  }

  function shouldReduceMotion() {
    return globalThis.matchMedia?.("(prefers-reduced-motion: reduce)")
      .matches ?? false;
  }

  function startDustMotes(canvas: HTMLCanvasElement) {
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    let stopped = false;
    let rafId = 0;

    const motes: DustMote[] = [];
    const MOTE_COUNT = 26;

    const resize = () => {
      const w = Math.max(320, Math.floor(globalThis.innerWidth / 2));
      const h = Math.max(240, Math.floor(globalThis.innerHeight / 2));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      if (motes.length === 0) {
        for (let i = 0; i < MOTE_COUNT; i += 1) {
          motes.push({
            x: Math.random() * w,
            y: Math.random() * h,
            vx: randomBetween(-0.08, 0.14),
            vy: randomBetween(-0.18, -0.04),
            r: randomBetween(0.7, 2.1),
            alpha: randomBetween(0.08, 0.28),
            phase: Math.random() * Math.PI * 2,
            speed: randomBetween(0.0005, 0.0014),
          });
        }
      }
    };

    resize();
    globalThis.addEventListener("resize", resize);

    const tick = (now: number) => {
      if (stopped) return;
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);

      for (const mote of motes) {
        mote.x += mote.vx + Math.sin(now * mote.speed + mote.phase) * 0.12;
        mote.y += mote.vy;

        if (mote.y < -8) {
          mote.y = h + 8;
          mote.x = Math.random() * w;
        }
        if (mote.x < -8) mote.x = w + 8;
        if (mote.x > w + 8) mote.x = -8;

        const twinkle = 0.55 +
          0.45 * Math.sin(now * mote.speed * 1.9 + mote.phase);
        const alpha = mote.alpha * twinkle;
        const grad = ctx.createRadialGradient(
          mote.x,
          mote.y,
          0,
          mote.x,
          mote.y,
          mote.r * 2.4,
        );
        grad.addColorStop(0, `rgba(255, 232, 184, ${alpha.toFixed(3)})`);
        grad.addColorStop(
          0.5,
          `rgba(255, 198, 128, ${(alpha * 0.45).toFixed(3)})`,
        );
        grad.addColorStop(1, "rgba(255, 198, 128, 0)");

        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(mote.x, mote.y, mote.r * 2.4, 0, Math.PI * 2);
        ctx.fill();
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      stopped = true;
      cancelAnimationFrame(rafId);
      globalThis.removeEventListener("resize", resize);
    };
  }

  function startFilmGrain(
    canvas: HTMLCanvasElement,
    profileRef: { current: HauntProfile },
  ) {
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const resize = () => {
      const width = Math.max(
        180,
        Math.min(460, Math.floor(globalThis.innerWidth / 2.4)),
      );
      const height = Math.max(
        140,
        Math.min(320, Math.floor(globalThis.innerHeight / 2.4)),
      );
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }
    };

    const render = () => {
      if (stopped) return;
      const haunt = profileRef.current;
      resize();
      drawFilmGrainFrame(ctx, canvas.width, canvas.height);
      canvas.style.setProperty(
        "--grain-jitter-x",
        `${(Math.random() * 6 - 3).toFixed(2)}px`,
      );
      canvas.style.setProperty(
        "--grain-jitter-y",
        `${(Math.random() * 5 - 2.5).toFixed(2)}px`,
      );
      canvas.style.setProperty(
        "--grain-opacity",
        (haunt.grainOpacity + Math.random() * 0.05).toFixed(3),
      );
      canvas.style.setProperty(
        "--grain-contrast",
        (haunt.grainContrast + Math.random() * 0.14).toFixed(3),
      );
    };

    const schedule = () => {
      timer = globalThis.setTimeout(() => {
        render();
        if (!stopped) schedule();
      }, FILM_GRAIN_MIN_FRAME_MS + Math.random() * FILM_GRAIN_FRAME_JITTER_MS);
    };

    render();
    schedule();
    globalThis.addEventListener("resize", resize);

    return () => {
      stopped = true;
      if (timer !== undefined) globalThis.clearTimeout(timer);
      globalThis.removeEventListener("resize", resize);
    };
  }

  function drawFilmGrainFrame(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
  ) {
    const image = ctx.createImageData(width, height);
    const data = image.data;
    const baseAlpha = 12 + Math.random() * 11;

    for (let i = 0; i < data.length; i += 4) {
      const value = Math.random() * 255;
      const speck = Math.random() > 0.56 ? baseAlpha : baseAlpha * 0.38;
      data[i] = Math.min(255, value * 1.04);
      data[i + 1] = value * 0.96;
      data[i + 2] = value * 0.84;
      data[i + 3] = speck;
    }

    ctx.clearRect(0, 0, width, height);
    ctx.putImageData(image, 0, 0);

    ctx.save();
    drawDust(ctx, width, height);
    drawScratches(ctx, width, height);
    drawGateFlicker(ctx, width, height);
    ctx.restore();
  }

  function drawDust(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
  ) {
    const count = 6 + Math.floor(Math.random() * 12);
    for (let i = 0; i < count; i += 1) {
      const x = Math.random() * width;
      const y = Math.random() * height;
      const radius = 0.4 + Math.random() * 1.4;
      ctx.globalAlpha = 0.05 + Math.random() * 0.14;
      ctx.fillStyle = Math.random() > 0.35 ? "#f8e3b8" : "#0b0710";
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawScratches(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
  ) {
    if (Math.random() > 0.74) return;
    const count = 1 + Math.floor(Math.random() * 3);
    for (let i = 0; i < count; i += 1) {
      const x = Math.random() * width;
      const lean = Math.random() * 10 - 5;
      ctx.globalAlpha = 0.04 + Math.random() * 0.11;
      ctx.strokeStyle = Math.random() > 0.25 ? "#ffedc4" : "#1c1420";
      ctx.lineWidth = 0.45 + Math.random() * 1.05;
      ctx.beginPath();
      ctx.moveTo(x, Math.random() * height * 0.14);
      ctx.lineTo(x + lean, height - Math.random() * height * 0.18);
      ctx.stroke();
    }
  }

  function drawGateFlicker(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
  ) {
    if (Math.random() > 0.56) return;
    const y = Math.random() * height;
    const bandHeight = 2 + Math.random() * 8;
    ctx.globalAlpha = 0.025 + Math.random() * 0.045;
    ctx.fillStyle = Math.random() > 0.5 ? "#ffedc2" : "#160f1d";
    ctx.fillRect(0, y, width, bandHeight);
  }

  function clamp(value: number, min: number, max: number) {
    return Math.min(max, Math.max(min, value));
  }

  function controlForArc(a: Vec2, b: Vec2, strength = 0.2): Vec2 {
    const mid = midpoint(a, b);
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const length = Math.hypot(dx, dy);
    if (length < 2) return { ...mid };
    const nx = -dy / length;
    const ny = dx / length;
    const offset = length * strength;
    return { x: mid.x + nx * offset, y: mid.y + ny * offset };
  }

  function midpoint(a: Vec2, b: Vec2): Vec2 {
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  }

  function quadBezier(p0: Vec2, p1: Vec2, p2: Vec2, t: number): Vec2 {
    const oneMinusT = 1 - t;
    return {
      x: oneMinusT ** 2 * p0.x + 2 * oneMinusT * t * p1.x + t ** 2 * p2.x,
      y: oneMinusT ** 2 * p0.y + 2 * oneMinusT * t * p1.y + t ** 2 * p2.y,
    };
  }

  function easeInOutSine(t: number) {
    return 0.5 - 0.5 * Math.cos(Math.PI * t);
  }

  function randomBetween(min: number, max: number) {
    return min + Math.random() * (max - min);
  }

  async function rafTween(
    durationMs: number,
    render: (progress: number) => void,
  ) {
    const start = performance.now();
    await new Promise<void>((resolve) => {
      const tick = (now: number) => {
        if (cancelledRef.current) {
          resolve();
          return;
        }
        const t = Math.min(1, (now - start) / durationMs);
        render(t);
        if (t < 1) requestAnimationFrame(tick);
        else resolve();
      };
      requestAnimationFrame(tick);
    });
  }

  async function fade(
    el: HTMLElement,
    from: number,
    to: number,
    duration: number,
  ) {
    await rafTween(duration, (t) => {
      const eased = easeInOutSine(t);
      const value = from + (to - from) * eased;
      el.style.opacity = value.toString();
    });
  }

  function delay(ms: number) {
    return new Promise<void>((resolve) => {
      globalThis.setTimeout(resolve, ms);
    });
  }

  async function waitForBoardLayout() {
    for (let attempts = 0; attempts < 30; attempts += 1) {
      if (cancelledRef.current) return;
      recomputeLayout();
      const boardSize = boardSizeRef.current;
      if (boardSize.x > 0 && boardSize.y > 0 && keyCentersRef.current.size) {
        return;
      }
      await delay(50);
    }
  }

  function recomputeLayout() {
    const boardEl = boardRef.current;
    if (!boardEl) return;
    const scene = sceneRef.current;
    const boardWrap = boardWrapRef.current;
    if (scene) {
      sceneSizeRef.current = { x: scene.clientWidth, y: scene.clientHeight };
    }
    if (boardWrap) {
      boardWrapSizeRef.current = {
        x: boardWrap.offsetWidth,
        y: boardWrap.offsetHeight,
      };
    }
    const bounds = boardEl.getBoundingClientRect();
    boardSizeRef.current = { x: bounds.width, y: bounds.height };
    const planchette = planchetteRef.current;
    if (planchette) {
      const width = planchette.offsetWidth || PLANCHETTE_SIZE;
      planchetteSizeRef.current = {
        x: width,
        y: planchette.offsetHeight || Math.round((width * 2) / 3),
      };
    }
    const centers = new Map<string, Vec2>();
    for (const item of BOARD_KEYS) {
      if (keyElementsRef.current.has(item.key)) {
        centers.set(item.key, {
          x: bounds.width * item.x,
          y: bounds.height * item.y,
        });
      }
    }
    keyCentersRef.current = centers;
  }

  function cueBackgroundAudio() {
    try {
      const audio = backgroundAudioRef.current;
      if (!audio) return;
      audio.volume = 0.28;
      if (audio.paused) {
        const playPromise = audio.play();
        if (playPromise) playPromise.catch(() => {});
      }
    } catch {
      // Ignore background audio failures
    }
  }

  function getSpiritAudioContext() {
    try {
      const spiritGlobal = globalThis as typeof globalThis & {
        __spiritAudio?: AudioContext;
      };
      const ctx = spiritGlobal.__spiritAudio ?? new AudioContext();
      spiritGlobal.__spiritAudio = ctx;
      if (ctx.state === "suspended") {
        void ctx.resume().catch(() => {});
      }
      return ctx;
    } catch {
      return null;
    }
  }

  function openingTone() {
    try {
      const ctx = getSpiritAudioContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      const shift = hauntRef.current.toneShift;
      playTone(ctx, "sine", 88 * shift, 0.024, now, 0.08, 1.1);
      playTone(ctx, "triangle", 132 * shift, 0.012, now + 0.18, 0.12, 0.95);
    } catch {
      // Ignore audio error
    }
  }

  function answerTone(verdict: "YES" | "NO") {
    try {
      const ctx = getSpiritAudioContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      const shift = hauntRef.current.toneShift;
      if (verdict === "YES") {
        // Warm rising fifth
        playTone(ctx, "sine", 196 * shift, 0.022, now, 0.05, 0.65);
        playTone(ctx, "triangle", 294 * shift, 0.012, now + 0.06, 0.08, 0.72);
      } else {
        // Low ominous minor drop
        playTone(ctx, "triangle", 138 * shift, 0.024, now, 0.04, 0.72);
        playTone(ctx, "sine", 104 * shift, 0.018, now + 0.07, 0.07, 0.85);
      }
    } catch {
      // Ignore audio error
    }
  }

  function softBlip() {
    try {
      const ctx = getSpiritAudioContext();
      if (!ctx) return;
      const shift = hauntRef.current.toneShift;
      playTone(
        ctx,
        "sine",
        (285 + Math.random() * 85) * shift,
        0.017,
        ctx.currentTime,
        0.035,
        0.24,
      );
    } catch {
      // Ignore audio error
    }
  }

  function softKnock() {
    try {
      const ctx = getSpiritAudioContext();
      if (!ctx) return;
      const shift = hauntRef.current.toneShift;
      playTone(
        ctx,
        "triangle",
        (62 + Math.random() * 28) * shift,
        0.032,
        ctx.currentTime,
        0.01,
        0.18,
      );
    } catch {
      // Ignore audio error
    }
  }

  function goodbyeTone() {
    try {
      const ctx = getSpiritAudioContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      const shift = hauntRef.current.toneShift;
      playTone(ctx, "sine", 164 * shift, 0.014, now, 0.06, 0.85);
      playTone(ctx, "sine", 109 * shift, 0.016, now + 0.12, 0.08, 1.3);
    } catch {
      // Ignore audio error
    }
  }

  function playTone(
    ctx: AudioContext,
    type: OscillatorType,
    frequency: number,
    volume: number,
    start: number,
    attack: number,
    duration: number,
  ) {
    try {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.value = frequency;
      gain.gain.setValueAtTime(0.00001, start);
      gain.gain.linearRampToValueAtTime(volume, start + attack);
      gain.gain.exponentialRampToValueAtTime(0.00001, start + duration);
      osc.connect(gain).connect(ctx.destination);
      osc.start(start);
      osc.stop(start + duration + 0.04);
    } catch {
      // Audio node scheduling safe fallback
    }
  }
}
