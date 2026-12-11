import type { JSX } from "preact";
import {
  BOARD_CANDLE_FLAME,
  BOARD_FRAME_PATH,
  BOARD_KEYS,
  BOARD_PATH_TRANSFORM,
  BOARD_TITLE_PATH,
  BOARD_VIEWBOX_HEIGHT,
  BOARD_VIEWBOX_WIDTH,
} from "../utils/boardVectorData.ts";
import type { BoardTheme } from "../utils/boardThemes.ts";

type Props = {
  theme: BoardTheme;
  onRegisterKey: (key: string, el: SVGGElement | null) => void;
};

export default function SpiritBoard({ theme, onRegisterKey }: Props) {
  return (
    <svg
      class="spirit-board-svg"
      viewBox={`0 0 ${BOARD_VIEWBOX_WIDTH} ${BOARD_VIEWBOX_HEIGHT}`}
      preserveAspectRatio="xMidYMid meet"
      role="img"
      aria-label="Spirit board"
    >
      <defs>
        <radialGradient
          id="board-surface-grad"
          cx="46%"
          cy="44%"
          r="66%"
          fx="42%"
          fy="38%"
        >
          <stop offset="0%" stop-color={theme.surfaceCenter} />
          <stop offset="56%" stop-color={theme.surfaceMid} />
          <stop offset="100%" stop-color={theme.surfaceEdge} />
        </radialGradient>

        <radialGradient id="board-edge-shadow" cx="50%" cy="50%" r="58%">
          <stop offset="42%" stop-color="rgba(0,0,0,0)" />
          <stop offset="78%" stop-color="rgba(6,3,8,0.44)" />
          <stop offset="100%" stop-color="rgba(3,1,5,0.82)" />
        </radialGradient>

        <radialGradient
          id="candle-pool-grad"
          cx="50%"
          cy="50%"
          r="50%"
        >
          <stop offset="0%" stop-color={theme.candleCore} stop-opacity="0.72" />
          <stop
            offset="24%"
            stop-color={theme.candleHalo}
            stop-opacity="0.48"
          />
          <stop
            offset="62%"
            stop-color={theme.candleHalo}
            stop-opacity="0.14"
          />
          <stop offset="100%" stop-color={theme.candleHalo} stop-opacity="0" />
        </radialGradient>

        <radialGradient id="candle-flame-core" cx="50%" cy="58%" r="50%">
          <stop offset="0%" stop-color="#fffce6" stop-opacity="0.98" />
          <stop
            offset="45%"
            stop-color={theme.candleCore}
            stop-opacity="0.86"
          />
          <stop offset="100%" stop-color={theme.candleHalo} stop-opacity="0" />
        </radialGradient>

        <radialGradient id="key-aura-grad" cx="50%" cy="50%" r="50%">
          <stop
            offset="0%"
            stop-color={theme.activeGlowInner}
            stop-opacity="0.58"
          />
          <stop
            offset="42%"
            stop-color={theme.activeGlowOuter}
            stop-opacity="0.24"
          />
          <stop
            offset="100%"
            stop-color={theme.activeGlowOuter}
            stop-opacity="0"
          />
        </radialGradient>

        <filter
          id="board-paper-grain"
          x="0%"
          y="0%"
          width="100%"
          height="100%"
          color-interpolation-filters="sRGB"
        >
          <feTurbulence
            type="fractalNoise"
            baseFrequency="0.72"
            numOctaves="2"
            seed="19"
            stitchTiles="stitch"
            result="noise"
          />
          <feColorMatrix
            type="saturate"
            values="0"
            in="noise"
            result="monoNoise"
          />
          <feComponentTransfer in="monoNoise">
            <feFuncA type="linear" slope={theme.grainOpacity} />
          </feComponentTransfer>
        </filter>
      </defs>

      {/* Tactile aged surface */}
      <rect
        width={BOARD_VIEWBOX_WIDTH}
        height={BOARD_VIEWBOX_HEIGHT}
        fill="url(#board-surface-grad)"
      />

      {/* Restored vintage distressed woodcut print / slate surface */}
      <image
        href={theme.boardTexture}
        width={BOARD_VIEWBOX_WIDTH}
        height={BOARD_VIEWBOX_HEIGHT}
        preserveAspectRatio="none"
        class={`board-print-texture mode-${theme.textureMode}`}
      />

      {/* Organic paper / wood grain */}
      <rect
        width={BOARD_VIEWBOX_WIDTH}
        height={BOARD_VIEWBOX_HEIGHT}
        filter="url(#board-paper-grain)"
        class="board-surface-grain"
      />

      {/* Living candlelight wash radiating from top-left woodcut candle */}
      <g class="board-candle-light" aria-hidden="true">
        <ellipse
          cx={BOARD_CANDLE_FLAME.x + 14}
          cy={BOARD_CANDLE_FLAME.y + 12}
          rx="420"
          ry="310"
          fill="url(#candle-pool-grad)"
        />
      </g>

      {/* Subtle room falloff around edges */}
      <rect
        width={BOARD_VIEWBOX_WIDTH}
        height={BOARD_VIEWBOX_HEIGHT}
        fill="url(#board-edge-shadow)"
      />

      {/* Carved frame, corner ornaments & OUIJA header */}
      <g
        class={`board-ornaments mode-${theme.textureMode}`}
        transform={BOARD_PATH_TRANSFORM}
      >
        <path class="board-frame-art" d={BOARD_FRAME_PATH} />
        <path class="board-title-art" d={BOARD_TITLE_PATH} />
      </g>

      {/* Flickering candle flame seated inside top-left woodcut candle */}
      <g
        class="board-candle-flame"
        style={{
          transformOrigin: `${BOARD_CANDLE_FLAME.x}px ${
            BOARD_CANDLE_FLAME.y + 18
          }px`,
        } as JSX.CSSProperties}
        aria-hidden="true"
      >
        <ellipse
          cx={BOARD_CANDLE_FLAME.x}
          cy={BOARD_CANDLE_FLAME.y}
          rx="20"
          ry="34"
          fill="url(#candle-flame-core)"
        />
      </g>

      {/* Independent lifted woodcut letter components */}
      <g class={`board-keys-layer mode-${theme.textureMode}`}>
        {BOARD_KEYS.map((item) => {
          const cx = item.x * BOARD_VIEWBOX_WIDTH;
          const cy = item.y * BOARD_VIEWBOX_HEIGHT;
          const auraRx = Math.max(58, item.bbox[2] * 0.72);
          const auraRy = Math.max(54, item.bbox[3] * 0.76);
          return (
            <g
              key={item.key}
              class={`board-key-glyph group-${item.group}`}
              data-key={item.key}
              ref={(el) => onRegisterKey(item.key, el)}
            >
              <ellipse
                class="board-key-aura"
                cx={cx}
                cy={cy}
                rx={auraRx}
                ry={auraRy}
                fill="url(#key-aura-grad)"
              />
              <g
                class="board-key-ink-wrap"
                style={{
                  transformOrigin: `${cx}px ${cy}px`,
                } as JSX.CSSProperties}
              >
                <g transform={BOARD_PATH_TRANSFORM}>
                  <path class="board-key-ink" d={item.d} />
                </g>
              </g>
            </g>
          );
        })}
      </g>
    </svg>
  );
}
