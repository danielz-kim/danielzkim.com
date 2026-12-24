import type { NextRequest } from "next/server";

export const WHOOP_STATE_COOKIE = "whoop_oauth_state";

// Must exactly match a Redirect URL registered on the WHOOP developer app.
export function whoopRedirectUri(req: NextRequest) {
  return process.env.WHOOP_REDIRECT_URI || `${req.nextUrl.origin}/api/whoop/callback`;
}
