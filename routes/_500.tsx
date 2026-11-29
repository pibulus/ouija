import type { RouteConfig } from "$fresh/server.ts";

export const config: RouteConfig = {
  csp: true,
};

export default function Error500() {
  return (
    <main id="main-content" class="not-found-shell">
      <div class="not-found-card">
        <p class="eyebrow">Static on the line</p>
        <h1>500</h1>
        <p>
          The board went quiet for a beat. Refresh or return to the table.
        </p>
        <a href="/" class="oracle-action">Back to the board</a>
      </div>
    </main>
  );
}
