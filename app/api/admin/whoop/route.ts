import { randomBytes } from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { buildAuthorizeUrl, isConnected, missingWhoopConfig, whoopConfigured } from "@/lib/whoop-api";
import { WHOOP_STATE_COOKIE, whoopRedirectUri } from "@/lib/whoop-redirect";

function checkAuth(req: NextRequest) {
  return req.headers.get("x-admin-password") === process.env.ADMIN_PASSWORD;
}

// Connection status for the admin WHOOP panel.
export async function GET(req: NextRequest) {
  if (!checkAuth(req)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const missing = missingWhoopConfig();
  if (missing.length > 0) {
    return NextResponse.json({
      configured: false,
      connected: false,
      missing,
      redirectUri: whoopRedirectUri(req),
    });
  }
  try {
    return NextResponse.json({ configured: true, connected: await isConnected() });
  } catch (err) {
    return NextResponse.json({ configured: true, connected: false, error: String(err) });
  }
}

// Start the one-time WHOOP sign-in: hand back WHOOP's authorize URL and pin a
// random state in a cookie, so the callback only accepts a sign-in that was
// started here by someone holding the admin password.
export async function POST(req: NextRequest) {
  if (!checkAuth(req)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!whoopConfigured()) {
    return NextResponse.json(
      { error: "Set WHOOP_CLIENT_ID, WHOOP_CLIENT_SECRET and the Upstash Redis env vars first" },
      { status: 400 }
    );
  }

  const state = randomBytes(16).toString("hex");
  const res = NextResponse.json({ url: buildAuthorizeUrl(whoopRedirectUri(req), state) });
  res.cookies.set(WHOOP_STATE_COOKIE, state, {
    httpOnly: true,
    secure: req.nextUrl.protocol === "https:",
    sameSite: "lax",
    path: "/api/whoop/callback",
    maxAge: 600,
  });
  return res;
}
