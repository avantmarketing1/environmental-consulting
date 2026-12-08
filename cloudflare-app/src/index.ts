import { Hono } from "hono";
import {
  extractCookie,
  isAdminProtectedPath,
  isLocalhostUrl,
  SESSION_COOKIE_NAME,
  verifyCloudflareAccessJwt,
  verifySignedSessionToken,
} from "./auth";
import { aiRoutes } from "./routes/ai";
import { authRoutes } from "./routes/auth";
import { enquiriesRoutes } from "./routes/enquiries";
import { filesRoutes } from "./routes/files";
import { jobsRoutes } from "./routes/jobs";
import { spatialRoutes } from "./routes/spatial";
import type { WorkerAppEnv } from "./types";

export type { Env } from "./types";

const app = new Hono<WorkerAppEnv>();

// Always return JSON for API errors so clients never fail parsing plain-text error pages
app.onError((err, c) => {
  const message = err instanceof Error ? err.message : String(err);
  return c.json({ error: message || "Internal server error" }, 500);
});

// ============================================================================
// SECURITY HEADERS & ADMIN AUTHENTICATION GUARD (DEFENSE IN DEPTH)
// ============================================================================
app.use("*", async (c, next) => {
  const url = new URL(c.req.url);
  const path = url.pathname;
  const isHttps = url.protocol === "https:";
  const isLocal = isLocalhostUrl(c.req.url);
  const adminPassword = (c.env.ADMIN_PASSWORD || "").trim();
  const signingSecret = (c.env.SESSION_SECRET || adminPassword).trim();

  if (isAdminProtectedPath(c.req.method, path)) {
    const isApiOrAsset = path.startsWith("/consulting/api/") || path.startsWith("/consulting/py/");

    if (!adminPassword) {
      if (!isLocal) {
        if (isApiOrAsset) {
          return c.json(
            { error: "Admin authentication is not configured. Set ADMIN_PASSWORD via `npx wrangler secret put ADMIN_PASSWORD`." },
            503,
          );
        }
        return c.html(
          "<h1>503 — Admin Auth Not Configured</h1><p>Run <code>npx wrangler secret put ADMIN_PASSWORD</code> in <code>cloudflare-app/</code> before accessing the private studio in production.</p>",
          503,
        );
      }
    } else {
      const token = extractCookie(c.req.header("cookie"), SESSION_COOKIE_NAME);
      const validCookie = token ? await verifySignedSessionToken(token, signingSecret) : false;

      let validAccessJwt = false;
      if (!validCookie && c.env.TRUST_CF_ACCESS === "true") {
        const accessRes = await verifyCloudflareAccessJwt(
          c.req.header("cf-access-jwt-assertion"),
          c.env.CF_ACCESS_TEAM_DOMAIN,
          c.env.CF_ACCESS_AUD,
        );
        validAccessJwt = accessRes.valid;
      }

      if (!validCookie && !validAccessJwt) {
        if (isApiOrAsset) {
          return c.json({ error: "Unauthorized — Consultant sign-in required." }, 401);
        }
        const loginUrl = `/consulting/admin-login?next=${encodeURIComponent(path)}`;
        return c.redirect(loginUrl, 302);
      }
    }
  }

  await next();

  c.header("X-Content-Type-Options", "nosniff");
  c.header("X-Frame-Options", "DENY");
  c.header("Referrer-Policy", "strict-origin-when-cross-origin");
  c.header("Permissions-Policy", "camera=(self), microphone=(self), geolocation=(self)");
  if (isHttps) {
    c.header("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
  }
  if (
    path.startsWith("/consulting/app") ||
    path.startsWith("/consulting/admin-login") ||
    path.startsWith("/consulting/py/") ||
    path.startsWith("/consulting/api/")
  ) {
    c.header("X-Robots-Tag", "noindex, nofollow");
  }
});

// Convenience redirects
app.get("/", (c) => c.redirect("/consulting/", 302));
app.get("/consulting", (c) => c.redirect("/consulting/", 301));
app.get("/consulting/app", (c) => c.redirect("/consulting/app/", 301));

// Health check
app.get("/consulting/api/health", (c) => {
  return c.json({
    status: "ok",
    brand: c.env.BRAND_NAME || "Field To Forest",
    lga: c.env.DEFAULT_LGA || "Lismore City Council",
    runtime: "cloudflare-workers-free",
    pyodide_mode: "client-web-worker-offline-pwa",
  });
});

// Mount modular route groups
app.route("/", authRoutes);
app.route("/", spatialRoutes);
app.route("/", enquiriesRoutes);
app.route("/", jobsRoutes);
app.route("/", filesRoutes);
app.route("/", aiRoutes);

// Fallback to Cloudflare Workers Static Assets for /consulting/ and /consulting/app/
app.all("*", (c) => c.env.ASSETS.fetch(c.req.raw));

export default app;
