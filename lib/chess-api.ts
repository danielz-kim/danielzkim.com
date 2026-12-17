export interface ChessStats {
  chess_rapid?: { last: { rating: number }; best: { rating: number } };
  chess_blitz?: { last: { rating: number }; best: { rating: number } };
  chess_bullet?: { last: { rating: number }; best: { rating: number } };
}

const USERNAME = "dbossehc";
const BASE = "https://api.chess.com/pub/player";

// chess.com's Cloudflare front door will occasionally stall requests from
// datacenter IP ranges (e.g. build environments) instead of failing fast.
// AbortSignal.timeout alone wasn't enough to bound this on Vercel's build
// machines, so every request is also raced against a plain timer that
// resolves to a fallback value no matter what the underlying fetch is doing.
const FETCH_TIMEOUT_MS = 8000;

function withTimeout<T>(promise: Promise<T>, fallback: T): Promise<T> {
  return Promise.race([
    promise,
    new Promise<T>((resolve) => setTimeout(() => resolve(fallback), FETCH_TIMEOUT_MS)),
  ]);
}

export async function fetchPlayerStats(
  opts: { revalidate?: number; fresh?: boolean } = {}
): Promise<ChessStats> {
  const work = (async () => {
    try {
      const res = await fetch(`${BASE}/${USERNAME}/stats`, {
        ...(opts.fresh
          ? { cache: "no-store" as const }
          : { next: { revalidate: opts.revalidate ?? 86400 } }),
        signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      });
      if (!res.ok) return {};
      return res.json();
    } catch {
      return {};
    }
  })();

  return withTimeout(work, {} as ChessStats);
}
