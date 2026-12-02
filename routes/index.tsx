import type { Handlers, PageProps, RouteConfig } from "$fresh/server.ts";
import { getCookies, setCookie } from "$std/http/cookie.ts";
import PlanchetteBoard from "../islands/PlanchetteBoard.tsx";
import {
  BOARD_THEMES,
  type BoardThemeId,
  getBoardThemeAt,
  getBoardThemeCount,
} from "../utils/boardThemes.ts";
import {
  generateOracleReading,
  type OracleReading,
} from "../utils/oracleEngine.ts";

export const config: RouteConfig = {
  csp: true,
};

type HomeData = {
  reading: OracleReading;
  themeId: BoardThemeId;
};

const DEVICE_COOKIE = "ghost_note_device";
const DEVICE_COOKIE_MAX_AGE = 60 * 60 * 24 * 400;
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export const handler: Handlers<HomeData> = {
  async GET(req, ctx) {
    const url = new URL(req.url);
    const cookies = getCookies(req.headers);
    const existingDeviceId = cookies[DEVICE_COOKIE];
    const deviceId = isDeviceId(existingDeviceId)
      ? existingDeviceId
      : crypto.randomUUID();
    const readingDay = getReadingDay();

    const seedOverride = url.searchParams.get("seed")?.trim();
    const seedKey = seedOverride ? `preview:${seedOverride}` : deviceId;

    const [reading, themeIndex] = await Promise.all([
      generateOracleReading({ seedKey }),
      getDailyIndex(deviceId, readingDay, "board", getBoardThemeCount()),
    ]);

    const requestedTheme = url.searchParams.get("theme");
    const validOverride = BOARD_THEMES.find((t) => t.id === requestedTheme)?.id;
    const themeId = validOverride ?? getBoardThemeAt(themeIndex).id;

    const response = await ctx.render({
      reading,
      themeId,
    });
    const headers = new Headers(response.headers);
    headers.set("Cache-Control", "private, no-store");
    headers.append("Vary", "Cookie");

    if (deviceId !== existingDeviceId) {
      const forwardedProto = req.headers.get("x-forwarded-proto");
      setCookie(headers, {
        name: DEVICE_COOKIE,
        value: deviceId,
        path: "/",
        maxAge: DEVICE_COOKIE_MAX_AGE,
        httpOnly: true,
        sameSite: "Lax",
        secure: url.protocol === "https:" || forwardedProto === "https",
      });
    }

    return new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers,
    });
  },
};

export default function Home({ data }: PageProps<HomeData>) {
  const { reading, themeId } = data;

  return (
    <>
      <div class="spooky-vignette" aria-hidden="true"></div>

      <main id="main-content" class="page-shell" aria-label="Ghost Note oracle">
        <h1 class="sr-only">Ghost Note</h1>
        <p class="sr-only">
          A haunted spirit board oracle. Hold a question in silence, summon the
          reading, and watch the planchette spell an answer.
        </p>
        <PlanchetteBoard initialReading={reading} themeId={themeId} />
      </main>
    </>
  );
}

function isDeviceId(value: string | undefined) {
  return value !== undefined && UUID_PATTERN.test(value);
}

function getReadingDay(date = new Date()) {
  return date.toISOString().slice(0, 10);
}

async function getDailyIndex(
  deviceId: string,
  readingDay: string,
  label: string,
  length: number,
) {
  if (length <= 0) return 0;
  const encoded = new TextEncoder().encode(
    `ghost-note:${label}:${readingDay}:${deviceId}`,
  );
  const digest = await crypto.subtle.digest("SHA-256", encoded);
  return new DataView(digest).getUint32(0) % length;
}
