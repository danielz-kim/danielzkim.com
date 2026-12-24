import { request as httpsRequest } from "node:https";
import { request as httpRequest } from "node:http";
import { unstable_cache } from "next/cache";

// WHOOP's OAuth access tokens last about an hour, and every refresh returns a
// NEW refresh token while invalidating the old one. So the tokens can't live
// in env vars: they're kept in Upstash Redis and rotated in place. The one
// time sign-in happens from /admin ("Connect WHOOP"), which stores the first
// pair of tokens via /api/whoop/callback.

export interface WhoopStatus {
  recoveryScore: number | null; // 0–100
  sleepPerformance: number | null; // 0–100
}

/** One night, reduced to the fields the public Night Field shows. */
export interface WhoopNight {
  date: string; // local calendar day of waking, YYYY-MM-DD
  asleepMin: number;
  bed: number; // local minutes after midnight
  wake: number; // local minutes after midnight
  recovery: number | null; // 0–100
}

export interface WhoopNights {
  end: string; // the day the field ends on, YYYY-MM-DD
  nights: WhoopNight[]; // oldest first
}

const AUTH_URL = "https://api.prod.whoop.com/oauth/oauth2/auth";
const TOKEN_URL = "https://api.prod.whoop.com/oauth/oauth2/token";
const API = "https://api.prod.whoop.com/developer/v2";
export const WHOOP_SCOPES = "offline read:recovery read:sleep";

const KEY_ACCESS = "whoop:access";
const KEY_REFRESH = "whoop:refresh";
const KEY_LOCK = "whoop:refresh-lock";
const FETCH_TIMEOUT_MS = 8000;

// ---------- HTTP ----------

// These calls go through Node's own HTTP client rather than fetch on purpose:
// Next.js wraps fetch, and an uncached fetch inside unstable_cache makes it
// give up on caching the homepage. Everything here must stay uncached (tokens
// change on every refresh), and the result is cached once, below.
function send(
  url: string,
  init: { method?: string; headers?: Record<string, string>; body?: string } = {}
): Promise<{ status: number; text: string }> {
  return new Promise((resolve, reject) => {
    const u = new URL(url);
    const request = u.protocol === "http:" ? httpRequest : httpsRequest;
    const req = request(
      u,
      { method: init.method ?? "GET", headers: init.headers, timeout: FETCH_TIMEOUT_MS },
      (res) => {
        let text = "";
        res.setEncoding("utf8");
        res.on("data", (chunk) => (text += chunk));
        res.on("end", () => resolve({ status: res.statusCode ?? 0, text }));
      }
    );
    req.on("timeout", () => req.destroy(new Error(`Request to ${u.host} timed out`)));
    req.on("error", reject);
    if (init.body) req.write(init.body);
    req.end();
  });
}

const ok = (status: number) => status >= 200 && status < 300;

// ---------- Upstash Redis (REST) ----------

function redisConfig() {
  // The Vercel Marketplace integration sets KV_REST_API_*; Upstash's own
  // dashboard uses UPSTASH_REDIS_REST_*. Accept either.
  const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
  return url && token ? { url, token } : null;
}

async function redis<T = unknown>(command: (string | number)[]): Promise<T | null> {
  const cfg = redisConfig();
  if (!cfg) throw new Error("Upstash Redis env vars are not set");
  const res = await send(cfg.url, {
    method: "POST",
    headers: { Authorization: `Bearer ${cfg.token}`, "Content-Type": "application/json" },
    body: JSON.stringify(command),
  });
  if (!ok(res.status)) throw new Error(`Redis ${command[0]} failed: ${res.status}`);
  return (JSON.parse(res.text) as { result: T | null }).result;
}

// ---------- OAuth ----------

interface TokenResponse {
  access_token: string;
  refresh_token?: string;
  expires_in: number; // seconds
}

function clientCreds() {
  const id = process.env.WHOOP_CLIENT_ID;
  const secret = process.env.WHOOP_CLIENT_SECRET;
  if (!id || !secret) throw new Error("WHOOP_CLIENT_ID / WHOOP_CLIENT_SECRET are not set");
  return { id, secret };
}

/** What still has to be set up before WHOOP can be connected, by env var name. */
export function missingWhoopConfig(): string[] {
  const missing: string[] = [];
  if (!process.env.WHOOP_CLIENT_ID) missing.push("WHOOP_CLIENT_ID");
  if (!process.env.WHOOP_CLIENT_SECRET) missing.push("WHOOP_CLIENT_SECRET");
  if (!redisConfig()) missing.push("KV_REST_API_URL and KV_REST_API_TOKEN (Upstash Redis)");
  return missing;
}

export function whoopConfigured() {
  return missingWhoopConfig().length === 0;
}

export function buildAuthorizeUrl(redirectUri: string, state: string) {
  const params = new URLSearchParams({
    response_type: "code",
    client_id: clientCreds().id,
    redirect_uri: redirectUri,
    scope: WHOOP_SCOPES,
    state,
  });
  return `${AUTH_URL}?${params}`;
}

async function requestToken(body: Record<string, string>): Promise<TokenResponse> {
  const { id, secret } = clientCreds();
  const res = await send(TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ ...body, client_id: id, client_secret: secret }).toString(),
  });
  if (!ok(res.status)) throw new Error(`WHOOP token request failed: ${res.status} ${res.text}`);
  return JSON.parse(res.text);
}

async function saveTokens(t: TokenResponse) {
  const expiresAt = Date.now() + t.expires_in * 1000;
  await redis(["SET", KEY_ACCESS, JSON.stringify({ token: t.access_token, expiresAt })]);
  if (t.refresh_token) await redis(["SET", KEY_REFRESH, t.refresh_token]);
}

/** Exchange the code from WHOOP's redirect for tokens and store them. */
export async function exchangeCode(code: string, redirectUri: string) {
  const t = await requestToken({
    grant_type: "authorization_code",
    code,
    redirect_uri: redirectUri,
  });
  if (!t.refresh_token) {
    throw new Error("WHOOP returned no refresh token — is the `offline` scope enabled for the app?");
  }
  await saveTokens(t);
}

export async function isConnected() {
  if (!redisConfig()) return false;
  return Boolean(await redis<string>(["GET", KEY_REFRESH]));
}

async function readAccess(): Promise<string | null> {
  const raw = await redis<string>(["GET", KEY_ACCESS]);
  if (!raw) return null;
  const { token, expiresAt } = JSON.parse(raw) as { token: string; expiresAt: number };
  return expiresAt - Date.now() > 60_000 ? token : null;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function getAccessToken(): Promise<string | null> {
  const cached = await readAccess();
  if (cached) return cached;

  // Refresh tokens are single-use, so two requests refreshing at once would
  // leave one of them holding a dead token. Only the lock holder refreshes;
  // everyone else waits for it to publish the new access token.
  const gotLock = await redis(["SET", KEY_LOCK, "1", "NX", "PX", 15_000]);
  if (!gotLock) {
    for (let i = 0; i < 6; i++) {
      await sleep(1000);
      const fresh = await readAccess();
      if (fresh) return fresh;
    }
    return null;
  }

  try {
    const refreshToken = await redis<string>(["GET", KEY_REFRESH]);
    if (!refreshToken) return null;
    const t = await requestToken({
      grant_type: "refresh_token",
      refresh_token: refreshToken,
      scope: "offline",
    });
    await saveTokens(t);
    return t.access_token;
  } finally {
    await redis(["DEL", KEY_LOCK]);
  }
}

// ---------- Data ----------

interface ScoredRecord<S> {
  score_state: "SCORED" | "PENDING_SCORE" | "UNSCORABLE";
  score?: S;
}
interface RecoveryRecord extends ScoredRecord<{ recovery_score: number }> {
  sleep_id: string;
}
interface SleepRecord
  extends ScoredRecord<{
    sleep_performance_percentage: number;
    stage_summary?: {
      total_light_sleep_time_milli: number;
      total_slow_wave_sleep_time_milli: number;
      total_rem_sleep_time_milli: number;
    };
  }> {
  id: string;
  nap: boolean;
  start: string;
  end: string;
  timezone_offset: string; // "-08:00", or "Z"
}

interface Page<T> {
  records?: T[];
  next_token?: string | null;
}

async function getPage<T>(path: string, token: string): Promise<Page<T>> {
  const res = await send(`${API}${path}`, { headers: { Authorization: `Bearer ${token}` } });
  if (!ok(res.status)) throw new Error(`WHOOP ${path} failed: ${res.status}`);
  return JSON.parse(res.text) as Page<T>;
}

async function getCollection<T>(path: string, token: string): Promise<T[]> {
  return (await getPage<T>(path, token)).records ?? [];
}

/** Every record between two times, following WHOOP's 25-per-page cursor. */
async function getRange<T>(path: string, start: Date, end: Date, token: string): Promise<T[]> {
  const all: T[] = [];
  let next: string | null | undefined;
  do {
    const params = new URLSearchParams({
      limit: "25",
      start: start.toISOString(),
      end: end.toISOString(),
    });
    if (next) params.set("nextToken", next);
    const page = await getPage<T>(`${path}?${params}`, token);
    all.push(...(page.records ?? []));
    next = page.next_token;
  } while (next);
  return all;
}

async function loadStatus(): Promise<WhoopStatus | null> {
  if (!whoopConfigured()) return null;
  try {
    const token = await getAccessToken();
    if (!token) return null;

    // Collections come newest first. Today's recovery/sleep can still be
    // PENDING_SCORE right after waking, so take the newest scored one; skip
    // naps so a nap doesn't stand in for last night.
    const [recoveries, sleeps] = await Promise.all([
      getCollection<RecoveryRecord>("/recovery?limit=5", token),
      getCollection<SleepRecord>("/activity/sleep?limit=10", token),
    ]);
    const recovery = recoveries.find((r) => r.score_state === "SCORED" && r.score);
    const night = sleeps.find((s) => !s.nap && s.score_state === "SCORED" && s.score);

    if (!recovery && !night) return null;
    return {
      recoveryScore: recovery?.score ? Math.round(recovery.score.recovery_score) : null,
      sleepPerformance: night?.score ? Math.round(night.score.sleep_performance_percentage) : null,
    };
  } catch (err) {
    console.error("WHOOP status unavailable:", err);
    return null;
  }
}

// Cache the whole lookup for 5 minutes, the same refresh rate the card had
// with Oura, so visitors don't each hit Redis and WHOOP.
export const fetchWhoopStatus = unstable_cache(loadStatus, ["whoop-status"], {
  revalidate: 300,
  tags: ["whoop-status"],
});

// ---------- A year of nights ----------

const DAY_MS = 86_400_000;
const HISTORY_DAYS = 378; // 53 weeks plus slack for the partial first week
const HISTORY_CHUNKS = 4;

/** Shift a UTC timestamp by WHOOP's offset, so its UTC fields read as local time. */
function toLocal(iso: string, offset: string): Date {
  const m = /^([+-])(\d{2}):?(\d{2})$/.exec(offset);
  const minutes = m ? (m[1] === "-" ? -1 : 1) * (Number(m[2]) * 60 + Number(m[3])) : 0;
  return new Date(Date.parse(iso) + minutes * 60_000);
}

const minutesOfDay = (d: Date) => d.getUTCHours() * 60 + d.getUTCMinutes();

async function loadNights(): Promise<WhoopNights> {
  const token = await getAccessToken();
  if (!token) throw new Error("WHOOP is not connected");

  // Pages within a range are sequential, so split the year and fetch the
  // pieces side by side. About 32 requests, well under WHOOP's 100 a minute.
  const now = Date.now();
  const span = (HISTORY_DAYS * DAY_MS) / HISTORY_CHUNKS;
  const chunks = Array.from({ length: HISTORY_CHUNKS }, (_, i) => ({
    start: new Date(now - (i + 1) * span),
    end: new Date(now - i * span),
  }));
  const [recoveries, sleeps] = await Promise.all([
    Promise.all(chunks.map((c) => getRange<RecoveryRecord>("/recovery", c.start, c.end, token))),
    Promise.all(chunks.map((c) => getRange<SleepRecord>("/activity/sleep", c.start, c.end, token))),
  ]);

  const recoveryBySleep = new Map<string, number>();
  for (const r of recoveries.flat()) {
    if (r.score_state === "SCORED" && r.score) {
      recoveryBySleep.set(r.sleep_id, Math.round(r.score.recovery_score));
    }
  }

  // Keyed by day: a sleep on a chunk boundary comes back twice, and a broken
  // night can be two sleeps. Keep the longest.
  const byDate = new Map<string, WhoopNight>();
  for (const s of sleeps.flat()) {
    const stages = s.score?.stage_summary;
    if (s.nap || s.score_state !== "SCORED" || !stages) continue;
    const wake = toLocal(s.end, s.timezone_offset);
    const night: WhoopNight = {
      date: wake.toISOString().slice(0, 10),
      asleepMin: Math.round(
        (stages.total_light_sleep_time_milli +
          stages.total_slow_wave_sleep_time_milli +
          stages.total_rem_sleep_time_milli) /
          60_000
      ),
      bed: minutesOfDay(toLocal(s.start, s.timezone_offset)),
      wake: minutesOfDay(wake),
      recovery: recoveryBySleep.get(s.id) ?? null,
    };
    const existing = byDate.get(night.date);
    if (!existing || night.asleepMin > existing.asleepMin) byDate.set(night.date, night);
  }

  const nights = Array.from(byDate.values()).sort((a, b) => a.date.localeCompare(b.date));
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Los_Angeles" }).format(now);
  const last = nights[nights.length - 1]?.date ?? today;
  return { end: last > today ? last : today, nights };
}

// Failures throw inside the cache so they're never stored: a WHOOP hiccup
// keeps the last good year on the page instead of blanking it for an hour.
const cachedNights = unstable_cache(loadNights, ["whoop-nights"], {
  revalidate: 3600,
  tags: ["whoop-status"],
});

export async function fetchWhoopNights(): Promise<WhoopNights | null> {
  if (!whoopConfigured()) return null;
  try {
    const data = await cachedNights();
    return data.nights.length > 0 ? data : null;
  } catch (err) {
    console.error("WHOOP nights unavailable:", err);
    return null;
  }
}
