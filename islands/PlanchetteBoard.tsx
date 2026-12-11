import type { JSX } from "preact";
import { useCallback, useEffect, useRef, useState } from "preact/hooks";
import SpiritBoard from "../components/SpiritBoard.tsx";
import {
  type BoardTheme,
  type BoardThemeId,
  getBoardThemeById,
} from "../utils/boardThemes.ts";
import { BOARD_KEYS } from "../utils/boardVectorData.ts";
import {
  drawRandomSeedKey,
  generateOracleReading,
  type HauntName,
  type OracleReading,
} from "../utils/oracleEngine.ts";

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
const FILM_GRAIN_MIN_FRAME_MS = 105;
const FILM_GRAIN_FRAME_JITTER_MS = 75;

const HAUNT_PROFILES: Record<HauntName, HauntProfile> = {
  restless: {
    name: "restless",
    speedMultiplier: 1.04,
    pauseMultiplier: 0.92,
    driftMultiplier: 1.15,
    overshootChance: 0.34,
    hesitationChance: 0.14,
    grainOpacity: 0.22,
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
    grainOpacity: 0.19,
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
    grainOpacity: 0.18,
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
    grainOpacity: 0.2,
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

// Group flat tokens into non-breaking word groups so narrow screens never split mid-word
function groupWhisperTokens(tokens: SpelledToken[]): SpelledToken[][] {
  const groups: SpelledToken[][] = [];
  let current: SpelledToken[] = [];
  for (const token of tokens) {
    if (token.kind === "space" || token.kind === "sep") {
      if (current.length) {
        groups.push(current);
        current = [];
      }
      groups.push([token]);
    } else {
      current.push(token);
    }
  }
  if (current.length) groups.push(current);
  return groups;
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
  const lanternRef = useRef<HTMLDivElement | null>(null);
  const planchetteRef = useRef<HTMLDivElement | null>(null);
  const filmCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const dustCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const backgroundAudioRef = useRef<HTMLAudioElement | null>(null);
  const summonButtonRef = useRef<HTMLButtonElement | null>(null);
  const resultRef = useRef<HTMLParagraphElement | null>(null);

  const hauntRef = useRef<HauntProfile>(
    HAUNT_PROFILES[initialReading.haunt] ?? HAUNT_PROFILES.heavy,
  );
  const keyElementsRef = useRef(new Map<string, SVGGElement>());
  const emberTimersRef = useRef(
    new Map<string, ReturnType<typeof setTimeout>>(),
  );
  const waitingPulseTimerRef = useRef<
    ReturnType<typeof setTimeout> | undefined
  >(undefined);
  const nearKeysRef = useRef(new Set<string>());
  const nextNearKeysRef = useRef(new Set<string>());
  const lastProxPointRef = useRef<Vec2>({ x: -9999, y: -9999 });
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
  const mutedRef = useRef(false);
  const audioStartedRef = useRef(false);
  const hasInteractedRef = useRef(false);
  const tokenCounterRef = useRef(0);

  const [reading, setReading] = useState<OracleReading>(initialReading);
  const [phase, setPhase] = useState<"summoning" | "spelling" | "complete">(
    "summoning",
  );
  const [boardReady, setBoardReady] = useState(false);
  const [drawingAnother, setDrawingAnother] = useState(false);
  const [audioStarted, setAudioStarted] = useState(false);
  const [muted, setMuted] = useState(false);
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

  // Coalesced layout observer across board, scene, window & iOS visualViewport
  useEffect(() => {
    const boardEl = boardRef.current;
    const sceneEl = sceneRef.current;
    if (!boardEl) return;
    let rafId = 0;
    const scheduleRecompute = () => {
      if (rafId) return;
      rafId = requestAnimationFrame(() => {
        rafId = 0;
        recomputeLayout();
      });
    };
    recomputeLayout();
    setBoardReady(true);
    const resizeObserver = new ResizeObserver(scheduleRecompute);
    resizeObserver.observe(boardEl);
    if (sceneEl) resizeObserver.observe(sceneEl);
    globalThis.addEventListener("resize", scheduleRecompute);
    globalThis.visualViewport?.addEventListener("resize", scheduleRecompute);
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      globalThis.removeEventListener("resize", scheduleRecompute);
      globalThis.visualViewport?.removeEventListener(
        "resize",
        scheduleRecompute,
      );
    };
  }, []);

  useEffect(() => {
    if (!boardReady || phase !== "summoning") return;
    const planchette = planchetteRef.current;
    const board = boardSizeRef.current;
    if (!planchette || !board.x || !board.y) return;
    const restPoint = { x: board.x * 0.5, y: board.y * 0.63 };
    setPlanchettePosition(planchette, restPoint);
    planchette.style.opacity = "0.78";
    setLanternVisibility(0.45);
  }, [boardReady, phase]);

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

  // Pause background loop on tab switch / phone lock
  useEffect(() => {
    const onVisibilityChange = () => {
      const audio = backgroundAudioRef.current;
      if (!audio) return;
      if (document.hidden) {
        audio.pause();
      } else if (audioStartedRef.current && !mutedRef.current) {
        const p = audio.play();
        if (p) p.catch(() => {});
      }
    };
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, []);

  // Move keyboard/SR focus cleanly after interactive phase transitions
  useEffect(() => {
    if (!hasInteractedRef.current) return;
    if (phase === "complete") {
      resultRef.current?.focus();
    } else if (phase === "summoning") {
      summonButtonRef.current?.focus();
    }
  }, [phase]);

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
      }, randomBetween(1350, 2800));
    };

    schedule();

    return () => {
      stopped = true;
      if (timer !== undefined) globalThis.clearTimeout(timer);
      if (waitingPulseTimerRef.current !== undefined) {
        globalThis.clearTimeout(waitingPulseTimerRef.current);
        waitingPulseTimerRef.current = undefined;
      }
      keyElementsRef.current.forEach((el) => el.classList.remove("is-haunted"));
    };
  }, [phase]);

  function handleSummon() {
    if (runningRef.current || phase !== "summoning") {
      return;
    }
    hasInteractedRef.current = true;
    setBoardReady(true);
    recomputeLayout();
    cancelledRef.current = false;
    setSpelledTokens([]);
    tokenCounterRef.current = 0;
    clearAllKeyStates();
    if (!mutedRef.current) {
      audioStartedRef.current = true;
      setAudioStarted(true);
      try {
        cueBackgroundAudio();
      } catch {
        // Audio autoplay policy fails gracefully
      }
      void openingTone();
    }
    beginReading(reading);
  }

  function handleToggleMute() {
    const nextMuted = !mutedRef.current;
    mutedRef.current = nextMuted;
    setMuted(nextMuted);
    const audio = backgroundAudioRef.current;
    if (audio) {
      if (nextMuted) {
        audio.pause();
      } else if (audioStartedRef.current) {
        const p = audio.play();
        if (p) p.catch(() => {});
      }
    }
  }

  async function handleAskAnother() {
    if (drawingAnother || runningRef.current) return;
    hasInteractedRef.current = true;
    setDrawingAnother(true);
    try {
      const controller = new AbortController();
      const timeout = globalThis.setTimeout(() => controller.abort(), 6000);
      let nextReading: OracleReading | undefined;
      try {
        const res = await fetch("/api/draw", {
          headers: { Accept: "application/json" },
          cache: "no-store",
          signal: controller.signal,
        });
        if (res.ok) {
          const payload = (await res.json()) as { reading?: OracleReading };
          nextReading = payload.reading;
        }
      } finally {
        globalThis.clearTimeout(timeout);
      }

      if (!nextReading) {
        // Offline / slow-network resilience: draw locally via Web Crypto
        nextReading = await generateOracleReading({
          seedKey: drawRandomSeedKey(),
        });
      }

      clearAllKeyStates();
      setSpelledTokens([]);
      tokenCounterRef.current = 0;
      setReading(nextReading);
      setPhase("summoning");
    } catch {
      try {
        const fallback = await generateOracleReading({
          seedKey: drawRandomSeedKey(),
        });
        clearAllKeyStates();
        setSpelledTokens([]);
        tokenCounterRef.current = 0;
        setReading(fallback);
        setPhase("summoning");
      } catch {
        // Stay gracefully on current omen rather than crashing offline
      }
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
    if (!activeReading.steps.length || !keyCentersRef.current.size) return;

    const getBoardPoint = (nx: number, ny: number): Vec2 => {
      const size = boardSizeRef.current;
      const pHeight = planchetteSizeRef.current.y || PLANCHETTE_SIZE;
      const margin = pHeight * 0.18;
      return {
        x: size.x * nx,
        y: Math.min(size.y - margin, size.y * ny),
      };
    };

    const haunt = HAUNT_PROFILES[activeReading.haunt] ?? HAUNT_PROFILES.heavy;
    hauntRef.current = haunt;
    const readingSpeed = speedPxPerSec * haunt.speedMultiplier;
    const readingPause = pauseMs * haunt.pauseMultiplier;

    const start = getBoardPoint(0.85, 0.84);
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
        const fakePoint = keyCentersRef.current.get(step.key);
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

      const point = keyCentersRef.current.get(step.key);
      if (!point) continue;

      if (step.spaceBefore) {
        await delay(WORD_PAUSE_MS * haunt.pauseMultiplier);
        if (cancelledRef.current) return;
      }

      const isWholeWord = step.key === "YES" || step.key === "NO";

      if (step.key === lastKey) {
        const liftPoint = constrainToBoard({
          x: cursor.x + randomBetween(-14, 14),
          y: cursor.y - randomBetween(42, 66),
        });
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
        const freshPoint = keyCentersRef.current.get(step.key) ?? point;
        const freshLanding = driftLanding(
          freshPoint,
          LANDING_DRIFT_PX * haunt.driftMultiplier,
        );
        await movePlanchetteWithSpring(
          planchette,
          liftPoint,
          freshLanding,
          readingSpeed * 0.82,
          false,
        );
        cursor = freshLanding;
      } else {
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
        const freshPoint = keyCentersRef.current.get(step.key) ?? point;
        const freshLanding = driftLanding(
          freshPoint,
          LANDING_DRIFT_PX * haunt.driftMultiplier,
        );
        await movePlanchetteWithSpring(
          planchette,
          cursor,
          freshLanding,
          isWholeWord ? readingSpeed * 0.88 : readingSpeed,
          !isWholeWord,
        );
        cursor = freshLanding;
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
      lastKey = step.key;
      lastWasWholeWord = isWholeWord;
    }

    if (activeReading.signalDecay) {
      softKnock();
      appendEllipsisToken();
      await delay(340);
      if (cancelledRef.current) return;
    }

    const goodbyePoint = keyCentersRef.current.get("GOODBYE");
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

    const exit = getBoardPoint(0.18, 0.86);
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

    planchette.style.transform = "translate3d(-9999px, -9999px, 0)";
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
            text: "·",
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

  const whisperGroups = groupWhisperTokens(spelledTokens);

  return (
    <section
      class={`board-scene theme-${theme.id} phase-${phase}`}
      style={buildThemeCssVars(theme)}
      ref={sceneRef}
      aria-label="Spirit board"
      aria-busy={phase === "spelling"}
    >
      <div class="room-candle-ambience" aria-hidden="true" />
      <div class="parlour-mist" aria-hidden="true" />
      <canvas
        ref={dustCanvasRef}
        class="dust-motes"
        aria-hidden="true"
      />
      <div class="spooky-vignette" aria-hidden="true" />

      {audioStarted && (
        <button
          type="button"
          class="sound-toggle"
          aria-pressed={muted}
          aria-label={muted ? "Sound" : "Mute"}
          onClick={handleToggleMute}
        >
          {muted ? "Sound" : "Mute"}
        </button>
      )}

      <div class="board-wrap" ref={boardWrapRef}>
        <div class="board-grid" ref={boardRef}>
          <SpiritBoard theme={theme} onRegisterKey={handleRegisterKey} />
          <div class="board-candle-wash" aria-hidden="true" />
          <div ref={lanternRef} class="board-lantern" aria-hidden="true" />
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
            {whisperGroups.map((group) => {
              const first = group[0];
              if (first.kind === "space") {
                return (
                  <span key={first.id} class="whisper-space">
                    {first.text}
                  </span>
                );
              }
              if (first.kind === "sep") {
                return (
                  <span key={first.id} class="whisper-sep">
                    {first.text}
                  </span>
                );
              }
              return (
                <span key={first.id} class="whisper-word-group">
                  {group.map((token) => (
                    <span
                      key={token.id}
                      class={token.kind === "word"
                        ? "whisper-word"
                        : "whisper-char"}
                    >
                      {token.text}
                    </span>
                  ))}
                </span>
              );
            })}
          </span>
        </div>
      )}

      <div class={`oracle-dock ${phase === "complete" ? "is-complete" : ""}`}>
        <p
          ref={resultRef}
          tabIndex={phase === "complete" ? -1 : undefined}
          class={`oracle-result ${phase === "complete" ? "is-complete" : ""}`}
          aria-live="polite"
          aria-atomic="true"
          role="status"
        >
          {phase === "complete"
            ? (
              <>
                <span class="sr-only">Omen:</span>
                <span class="oracle-omen">{reading.displayText}</span>
              </>
            )
            : phase === "spelling"
            ? "Moving"
            : ""}
        </p>

        {phase === "summoning" && (
          <div class="summon-actions">
            <button
              ref={summonButtonRef}
              class="oracle-action summon-action"
              type="button"
              disabled={!boardReady}
              onClick={handleSummon}
              aria-label="Summon"
            >
              Summon
            </button>
          </div>
        )}

        {phase === "complete" && (
          <div class="reading-actions">
            <button
              type="button"
              class="oracle-action"
              disabled={drawingAnother}
              onClick={handleAskAnother}
              aria-label="Again"
            >
              {drawingAnother ? "Wait" : "Again"}
            </button>
          </div>
        )}
      </div>
    </section>
  );

  function clearAllKeyStates() {
    if (waitingPulseTimerRef.current !== undefined) {
      globalThis.clearTimeout(waitingPulseTimerRef.current);
      waitingPulseTimerRef.current = undefined;
    }
    emberTimersRef.current.forEach((timer) => globalThis.clearTimeout(timer));
    emberTimersRef.current.clear();
    nearKeysRef.current.clear();
    nextNearKeysRef.current.clear();
    lastProxPointRef.current = { x: -9999, y: -9999 };
    keyElementsRef.current.forEach((el) => {
      el.classList.remove("is-active", "is-ember", "is-near", "is-haunted");
    });
  }

  function clearProximityKeys() {
    nearKeysRef.current.forEach((key) => {
      keyElementsRef.current.get(key)?.classList.remove("is-near");
    });
    nearKeysRef.current.clear();
    nextNearKeysRef.current.clear();
    lastProxPointRef.current = { x: -9999, y: -9999 };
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
    const wasEmber = el.classList.contains("is-ember");
    if (wasEmber) {
      el.classList.remove("is-ember");
      requestAnimationFrame(() => {
        if (!cancelledRef.current) el.classList.add("is-ember");
      });
    } else {
      el.classList.add("is-ember");
    }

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
    const last = lastProxPointRef.current;
    if (Math.abs(point.x - last.x) < 1.5 && Math.abs(point.y - last.y) < 1.5) {
      return;
    }
    lastProxPointRef.current = { x: point.x, y: point.y };

    const board = boardSizeRef.current;
    if (!board.x || !board.y) return;
    const radius = board.x * 0.088;
    const radiusSq = radius * radius;
    const centers = keyCentersRef.current;
    const prevNear = nearKeysRef.current;
    const nextNear = nextNearKeysRef.current;
    nextNear.clear();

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
    nextNearKeysRef.current = prevNear;
  }

  function setLanternVisibility(opacity: number) {
    const lantern = lanternRef.current;
    if (!lantern) return;
    lantern.style.opacity = opacity.toFixed(2);
  }

  function pulseWaitingLetter() {
    const keys = BOARD_KEYS.filter(({ key }) => key.length === 1);
    const key = keys[Math.floor(Math.random() * keys.length)]?.key;
    if (!key) return;
    setKeyHaunted(key, true);
    if (waitingPulseTimerRef.current !== undefined) {
      globalThis.clearTimeout(waitingPulseTimerRef.current);
    }
    waitingPulseTimerRef.current = globalThis.setTimeout(() => {
      setKeyHaunted(key, false);
      waitingPulseTimerRef.current = undefined;
    }, randomBetween(560, 1020));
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
    el.style.transform = `translate3d(${(point.x - anchorX).toFixed(2)}px, ${
      (point.y - anchorY).toFixed(2)
    }px, 0) rotate(${rotation.toFixed(2)}deg) scale(${scale.toFixed(3)})`;

    // GPU-composited lantern movement (zero radial-gradient repaint)
    const lantern = lanternRef.current;
    if (lantern) {
      lantern.style.transform = `translate3d(${point.x.toFixed(1)}px, ${
        point.y.toFixed(1)
      }px, 0) translate(-50%, -50%)`;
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
    // Never push a non-overflowing axis off-center (prevents tall-phone top void)
    return { min: 0, max: 0 };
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

  // Pre-baked 32x32 dust sprite (zero per-frame gradient GC) + visibility pause
  function startDustMotes(canvas: HTMLCanvasElement) {
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    let stopped = false;
    let rafId = 0;

    const sprite = document.createElement("canvas");
    sprite.width = 32;
    sprite.height = 32;
    const sCtx = sprite.getContext("2d");
    if (sCtx) {
      const grad = sCtx.createRadialGradient(16, 16, 0, 16, 16, 16);
      grad.addColorStop(0, "rgba(255, 234, 190, 1)");
      grad.addColorStop(0.45, "rgba(255, 198, 128, 0.45)");
      grad.addColorStop(1, "rgba(255, 198, 128, 0)");
      sCtx.fillStyle = grad;
      sCtx.fillRect(0, 0, 32, 32);
    }

    const motes: DustMote[] = [];
    const MOTE_COUNT = 24;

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
            r: randomBetween(1.8, 4.8),
            alpha: randomBetween(0.08, 0.26),
            phase: Math.random() * Math.PI * 2,
            speed: randomBetween(0.0005, 0.0014),
          });
        }
      }
    };

    const tick = (now: number) => {
      if (stopped || document.hidden) {
        rafId = 0;
        return;
      }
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
        ctx.globalAlpha = mote.alpha * twinkle;
        const size = mote.r * 2;
        ctx.drawImage(sprite, mote.x - mote.r, mote.y - mote.r, size, size);
      }
      ctx.globalAlpha = 1;
      rafId = requestAnimationFrame(tick);
    };

    const onVisibility = () => {
      if (stopped) return;
      if (document.hidden && rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      } else if (!document.hidden && !rafId) {
        rafId = requestAnimationFrame(tick);
      }
    };

    resize();
    globalThis.addEventListener("resize", resize);
    document.addEventListener("visibilitychange", onVisibility);
    if (!document.hidden) rafId = requestAnimationFrame(tick);

    return () => {
      stopped = true;
      if (rafId) cancelAnimationFrame(rafId);
      globalThis.removeEventListener("resize", resize);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }

  // Pre-baked 4-frame sepia grain sprite loop (zero per-tick ImageData GC)
  function startFilmGrain(
    canvas: HTMLCanvasElement,
    profileRef: { current: HauntProfile },
  ) {
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const W = 240;
    const H = 160;
    canvas.width = W;
    canvas.height = H;

    const frames: HTMLCanvasElement[] = [];
    for (let f = 0; f < 4; f += 1) {
      const off = document.createElement("canvas");
      off.width = W;
      off.height = H;
      const oCtx = off.getContext("2d");
      if (oCtx) {
        const image = oCtx.createImageData(W, H);
        const data = image.data;
        for (let i = 0; i < data.length; i += 4) {
          const v = Math.random() * 255;
          const speck = Math.random() > 0.56 ? 20 : 8;
          data[i] = Math.min(255, v * 1.06);
          data[i + 1] = v * 0.94;
          data[i + 2] = v * 0.78;
          data[i + 3] = speck;
        }
        oCtx.putImageData(image, 0, 0);
      }
      frames.push(off);
    }

    let frameIdx = 0;

    const render = () => {
      if (stopped || document.hidden) return;
      const haunt = profileRef.current;
      ctx.clearRect(0, 0, W, H);
      ctx.drawImage(frames[frameIdx], 0, 0);
      frameIdx = (frameIdx + 1) % frames.length;

      // Occasional subtle vintage scratch
      if (Math.random() > 0.72) {
        const x = Math.random() * W;
        ctx.save();
        ctx.globalAlpha = 0.04 + Math.random() * 0.08;
        ctx.strokeStyle = Math.random() > 0.3 ? "#ffedc4" : "#1c1420";
        ctx.lineWidth = 0.5 + Math.random() * 0.7;
        ctx.beginPath();
        ctx.moveTo(x, Math.random() * H * 0.14);
        ctx.lineTo(x + (Math.random() * 8 - 4), H - Math.random() * H * 0.16);
        ctx.stroke();
        ctx.restore();
      }

      canvas.style.setProperty(
        "--grain-jitter-x",
        `${(Math.random() * 5 - 2.5).toFixed(2)}px`,
      );
      canvas.style.setProperty(
        "--grain-jitter-y",
        `${(Math.random() * 4 - 2).toFixed(2)}px`,
      );
      canvas.style.setProperty(
        "--grain-opacity",
        (haunt.grainOpacity + Math.random() * 0.04).toFixed(3),
      );
    };

    const schedule = () => {
      if (stopped || document.hidden) return;
      timer = globalThis.setTimeout(() => {
        render();
        if (!stopped && !document.hidden) schedule();
      }, FILM_GRAIN_MIN_FRAME_MS + Math.random() * FILM_GRAIN_FRAME_JITTER_MS);
    };

    const onVisibility = () => {
      if (stopped) return;
      if (document.hidden) {
        if (timer !== undefined) {
          globalThis.clearTimeout(timer);
          timer = undefined;
        }
      } else {
        render();
        schedule();
      }
    };

    document.addEventListener("visibilitychange", onVisibility);
    if (!document.hidden) {
      render();
      schedule();
    }

    return () => {
      stopped = true;
      if (timer !== undefined) globalThis.clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisibility);
    };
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

  // Clamped-dt tween so sleep / tab-switch resumes smoothly instead of teleporting
  async function rafTween(
    durationMs: number,
    render: (progress: number) => void,
  ) {
    let lastNow = performance.now();
    let elapsed = 0;
    await new Promise<void>((resolve) => {
      const tick = (now: number) => {
        if (cancelledRef.current) {
          resolve();
          return;
        }
        const dt = Math.min(50, Math.max(0, now - lastNow));
        lastNow = now;
        elapsed += dt;
        const t = Math.min(1, elapsed / Math.max(durationMs, 1));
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
    if (!isMobileCameraEnabled()) {
      setCameraOffset({ x: 0, y: 0 });
    }
  }

  function cueBackgroundAudio() {
    if (mutedRef.current) return;
    try {
      const audio = backgroundAudioRef.current;
      if (!audio) return;
      audio.volume = 0.24;
      if (audio.paused) {
        const playPromise = audio.play();
        if (playPromise) playPromise.catch(() => {});
      }
    } catch {
      // Ignore background audio failures
    }
  }

  function getSpiritAudioContext() {
    if (mutedRef.current) return null;
    try {
      const spiritGlobal = globalThis as typeof globalThis & {
        __spiritAudio?: AudioContext;
      };
      const ctx = spiritGlobal.__spiritAudio ?? new AudioContext();
      spiritGlobal.__spiritAudio = ctx;
      const state = ctx.state as string;
      if (state === "suspended" || state === "interrupted") {
        void ctx.resume().catch(() => {});
      }
      return ctx;
    } catch {
      return null;
    }
  }

  async function openingTone() {
    try {
      const ctx = getSpiritAudioContext();
      if (!ctx) return;
      const state = ctx.state as string;
      if (state === "suspended" || state === "interrupted") {
        await ctx.resume().catch(() => {});
      }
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
        playTone(ctx, "sine", 196 * shift, 0.022, now, 0.05, 0.65);
        playTone(ctx, "triangle", 294 * shift, 0.012, now + 0.06, 0.08, 0.72);
      } else {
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
      osc.onended = () => {
        osc.disconnect();
        gain.disconnect();
      };
      osc.start(start);
      osc.stop(start + duration + 0.04);
    } catch {
      // Audio node scheduling safe fallback
    }
  }
}
