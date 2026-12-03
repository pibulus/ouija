import type { Handlers } from "$fresh/server.ts";
import {
  drawRandomSeedKey,
  generateOracleReading,
} from "../../utils/oracleEngine.ts";

export const handler: Handlers = {
  async GET() {
    const reading = await generateOracleReading({
      seedKey: drawRandomSeedKey(),
    });
    return new Response(JSON.stringify({ reading }), {
      status: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "private, no-store",
        "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'",
      },
    });
  },
};
