import type { RouteConfig } from "$fresh/server.ts";

export const config: RouteConfig = {
  csp: true,
};

export default function Error404() {
  return (
    <main id="main-content" class="not-found-shell">
      <div class="not-found-card">
        <p class="eyebrow">Signal lost</p>
        <h1>404</h1>
        <p>
          This address is quiet. Return to the board and try the line again.
        </p>
        <a href="/" class="oracle-action">Back to the board</a>
      </div>
    </main>
  );
}
