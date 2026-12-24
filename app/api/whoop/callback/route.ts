import { NextRequest, NextResponse } from "next/server";
import { revalidateTag } from "next/cache";
import { exchangeCode } from "@/lib/whoop-api";
import { WHOOP_STATE_COOKIE, whoopRedirectUri } from "@/lib/whoop-redirect";

export const dynamic = "force-dynamic";

// WHOOP redirects here after the sign-in started from /admin.
export async function GET(req: NextRequest) {
  const params = req.nextUrl.searchParams;
  const done = (result: string) => {
    const res = NextResponse.redirect(new URL(`/admin?whoop=${result}`, req.nextUrl.origin));
    res.cookies.delete({ name: WHOOP_STATE_COOKIE, path: "/api/whoop/callback" });
    return res;
  };

  const expected = req.cookies.get(WHOOP_STATE_COOKIE)?.value;
  const state = params.get("state");
  const code = params.get("code");
  if (!expected || !state || state !== expected) return done("bad-state");
  if (params.get("error") || !code) return done("denied");

  try {
    await exchangeCode(code, whoopRedirectUri(req));
    revalidateTag("whoop-status");
  } catch (err) {
    console.error("WHOOP connect failed:", err);
    return done("error");
  }
  return done("connected");
}
