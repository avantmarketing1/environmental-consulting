import { Hono } from "hono";
import {
  buildLogoutCookieHeader,
  buildSessionCookieHeader,
  checkRateLimit,
  createSignedSessionToken,
  extractCookie,
  isLocalhostUrl,
  renderAdminLoginHtml,
  SESSION_COOKIE_NAME,
  verifyAdminPassword,
  verifyCloudflareAccessJwt,
  verifySignedSessionToken,
} from "../auth";
import type { WorkerAppEnv } from "../types";

export const authRoutes = new Hono<WorkerAppEnv>();

authRoutes.get("/consulting/admin-login", (c) => {
  const next = c.req.query("next") || "/consulting/app/";
  return c.html(renderAdminLoginHtml(next), 200, {
    "Cache-Control": "no-store",
    "X-Robots-Tag": "noindex, nofollow",
  });
});

authRoutes.get("/consulting/api/auth/session", async (c) => {
  const adminPassword = (c.env.ADMIN_PASSWORD || "").trim();
  const signingSecret = (c.env.SESSION_SECRET || adminPassword).trim();
  const token = extractCookie(c.req.header("cookie"), SESSION_COOKIE_NAME);
  let authenticated = adminPassword
    ? (token ? await verifySignedSessionToken(token, signingSecret) : false)
    : isLocalhostUrl(c.req.url);
  if (!authenticated && adminPassword && c.env.TRUST_CF_ACCESS === "true") {
    const accessRes = await verifyCloudflareAccessJwt(
      c.req.header("cf-access-jwt-assertion"),
      c.env.CF_ACCESS_TEAM_DOMAIN,
      c.env.CF_ACCESS_AUD,
    );
    authenticated = accessRes.valid;
  }
  return c.json({
    auth_enabled: Boolean(adminPassword),
    authenticated,
  });
});

authRoutes.post("/consulting/api/auth/login", async (c) => {
  const adminPassword = (c.env.ADMIN_PASSWORD || "").trim();
  if (!adminPassword) {
    return c.json({ error: "ADMIN_PASSWORD is not configured on this Worker." }, 503);
  }

  const clientIp = c.req.header("cf-connecting-ip") || c.req.header("x-forwarded-for") || "local";
  const rl = checkRateLimit(`login:${clientIp}`, 8, 15 * 60 * 1000);
  if (!rl.allowed) {
    return c.json(
      { error: `Too many sign-in attempts. Try again in ${rl.retryAfterSec} seconds.` },
      429,
      { "Retry-After": String(rl.retryAfterSec) },
    );
  }

  const body = await c.req.json<{ password?: string }>().catch(() => ({ password: "" }));
  const ok = await verifyAdminPassword(String(body.password || ""), adminPassword);
  if (!ok) {
    await new Promise((r) => setTimeout(r, 450));
    return c.json({ error: "Invalid administrator password." }, 401);
  }

  const signingSecret = (c.env.SESSION_SECRET || adminPassword).trim();
  const token = await createSignedSessionToken(signingSecret);
  const isHttps = new URL(c.req.url).protocol === "https:";
  c.header("Set-Cookie", buildSessionCookieHeader(token, isHttps));
  return c.json({ ok: true });
});

authRoutes.post("/consulting/api/auth/logout", (c) => {
  const isHttps = new URL(c.req.url).protocol === "https:";
  c.header("Set-Cookie", buildLogoutCookieHeader(isHttps));
  return c.json({ ok: true });
});
