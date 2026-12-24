import { unstable_cache } from "next/cache";
import { XMLParser } from "fast-xml-parser";
import { getAllWriting } from "./mdx";
import type { WritingListItem } from "./types";

const FEED_URL = "https://thedanscan.substack.com/feed";
const REVALIDATE_SECONDS = 900;
const FETCH_TIMEOUT_MS = 8000;

const parser = new XMLParser({
  htmlEntities: true,
  parseTagValue: false,
  isArray: (name) => name === "item",
});

interface FeedItem {
  title?: string;
  link?: string;
  pubDate?: string;
}

async function fetchFeed(): Promise<WritingListItem[]> {
  const res = await fetch(FEED_URL, {
    headers: { Accept: "application/rss+xml, application/xml" },
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`Substack feed returned ${res.status}`);

  const channel = parser.parse(await res.text())?.rss?.channel;
  if (!channel) throw new Error("Substack feed was not valid RSS");

  const items: FeedItem[] = channel.item ?? [];
  return items.flatMap(({ title, link, pubDate }) => {
    const date = new Date(pubDate ?? "");
    if (!title || !link?.startsWith("https://") || isNaN(date.getTime())) {
      return [];
    }
    return [{ title, href: link, date: date.toISOString(), source: "The Dan Scan" }];
  });
}

// fetchFeed throws on failure so that a bad response is never cached: while
// Substack is down, unstable_cache keeps serving the last good list.
const getCachedFeed = unstable_cache(fetchFeed, ["substack-feed"], {
  revalidate: REVALIDATE_SECONDS,
});

async function getSubstackPosts(): Promise<WritingListItem[]> {
  try {
    return await getCachedFeed();
  } catch (error) {
    console.error("Could not load Substack posts:", error);
    return [];
  }
}

/** Posts written on this site plus Substack posts, newest first. */
export async function getWritingList(): Promise<WritingListItem[]> {
  const local = getAllWriting().map(({ title, date, slug }) => ({
    title,
    date,
    href: `/writing/${slug}`,
  }));
  return [...local, ...(await getSubstackPosts())].sort(
    (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()
  );
}
