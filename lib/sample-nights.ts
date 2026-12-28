import type { WhoopNight } from "./whoop-api";

// Made-up nights for working on the design where WHOOP isn't connected: Vercel
// previews and local development. The live site never uses these.
export const sampleNightsAllowed =
  process.env.VERCEL_ENV === "preview" ||
  (!process.env.VERCEL_ENV && process.env.NODE_ENV === "development");

const DAY_MS = 86_400_000;

/** The same nights every time, so design changes are easy to compare. */
export function sampleNights(count = 214): WhoopNight[] {
  let seed = 7;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const today = Math.floor(Date.now() / DAY_MS) * DAY_MS;

  return Array.from({ length: count }, (_, i) => {
    const asleepMin = Math.round(300 + random() * 130 + random() * 130);
    const wake = Math.round(420 + random() * 100);
    const recovery = Math.round((asleepMin - 240) * 0.23 + random() * 45 - 10);
    return {
      date: new Date(today - (count - i) * DAY_MS).toISOString().slice(0, 10),
      asleepMin,
      bed: (wake - asleepMin - 35 + 1440) % 1440,
      wake,
      recovery: random() < 0.03 ? null : Math.min(99, Math.max(3, recovery)),
    };
  });
}
