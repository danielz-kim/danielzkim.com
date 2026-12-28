import { unstable_cache } from "next/cache";
import { XMLParser } from "fast-xml-parser";
import { getAllWriting } from "./mdx";
import type { WritingListItem } from "./types";

const FEED_URL = "https://thedanscan.substack.com/feed";
const REVALIDATE_SECONDS = 900;
const FETCH_TIMEOUT_MS = 8000;

const parser = new XMLParser({
  ignoreAttributes: false,
  htmlEntities: true,
  parseTagValue: false,
  isArray: (name) => name === "item",
});

interface FeedItem {
  title?: string;
  description?: string; // the post's subtitle
  link?: string;
  pubDate?: string;
  enclosure?: { "@_url"?: string };
}

const NAMED: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };

/** Substack escapes punctuation inside CDATA, which the XML parser leaves alone. */
const unescape = (text: string) =>
  text
    .replace(/&(?:#(\d+)|#x([\da-f]+)|(\w+));/gi, (match, dec, hex, name) => {
      if (name) return NAMED[name] ?? match;
      const code = dec ? parseInt(dec, 10) : parseInt(hex, 16);
      return code <= 0x10ffff ? String.fromCodePoint(code) : match;
    })
    .trim();

/**
 * A post's cover picture. The feed links to a processed copy with the original's
 * address at the end; next/image does its own resizing, so use the original.
 */
function coverOf(item: FeedItem): string | undefined {
  const url = item.enclosure?.["@_url"];
  if (!url) return undefined;
  const original = url.match(/https%3A%2F%2Fsubstack-post-media\.s3\.amazonaws\.com%2F.+$/)?.[0];
  if (original) return decodeURIComponent(original);
  return url.startsWith("https://substackcdn.com/") ? url : undefined;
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
  return items.flatMap((item) => {
    const { title, description, link, pubDate } = item;
    const date = new Date(pubDate ?? "");
    if (!title || !link?.startsWith("https://") || isNaN(date.getTime())) {
      return [];
    }
    return [
      {
        title: unescape(title),
        subtitle: (description && unescape(description)) || undefined,
        href: link,
        date: date.toISOString(),
        source: "The Dan Scan",
        cover: coverOf(item),
      },
    ];
  });
}

// fetchFeed throws on failure so that a bad response is never cached: while
// Substack is down, unstable_cache keeps serving the last good list.
const getCachedFeed = unstable_cache(fetchFeed, ["substack-feed-text"], {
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
