import Image from "next/image";
import Link from "next/link";
import type { WritingListItem } from "@/lib/types";

interface Props {
  posts: WritingListItem[];
}

function formatDate(dateStr: string): string {
  return new Date(dateStr)
    .toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    })
    .toUpperCase();
}

export default function WritingList({ posts }: Props) {
  if (posts.length === 0) {
    return (
      <div className="border-[1.5px] border-dashed border-[#dcdcda] rounded-xl p-9 flex items-center justify-center">
        <span className="font-mono text-xs tracking-[0.04em] text-faint">Coming soon...</span>
      </div>
    );
  }

  return (
    <div className="grid gap-5 grid-cols-[repeat(auto-fit,minmax(min(100%,520px),1fr))]">
      {posts.map((post) => (
        <Link
          key={post.href}
          href={post.href}
          {...(post.source && { target: "_blank", rel: "noopener noreferrer" })}
          className="group flex flex-col sm:flex-row gap-6 border border-border rounded-xl p-5 bg-card no-underline text-inherit"
        >
          {/* A framed print: the whole picture, with a white mat around it. */}
          {post.cover && (
            <div className="aspect-square sm:w-[44%] sm:max-w-[340px] shrink-0 self-start w-full border border-border rounded-lg bg-white p-4">
              <div className="relative w-full h-full">
                <Image
                  src={post.cover}
                  alt=""
                  fill
                  sizes="(min-width: 640px) 340px, 100vw"
                  className="object-contain transition-transform duration-500 ease-out group-hover:scale-[1.03] motion-reduce:transform-none"
                />
              </div>
            </div>
          )}
          <div className="flex flex-1 flex-col items-start justify-between gap-5 min-w-0 p-1 sm:py-2">
            {post.source && (
              <span className="font-mono text-[10px] tracking-[0.1em] uppercase px-2.5 py-1 rounded-full bg-card text-muted border border-[#dcdcdc]">
                {post.source}
              </span>
            )}
            <span className="flex flex-col gap-2.5">
              <span className="font-medium text-[clamp(18px,1.6vw,22px)] leading-[1.3] tracking-[-0.015em] text-primary">
                {post.title}
              </span>
              {post.subtitle && (
                <span className="text-[14.5px] leading-[1.55] text-secondary">{post.subtitle}</span>
              )}
            </span>
            <span className="font-mono text-[11px] tracking-[0.06em] text-label whitespace-nowrap">
              {formatDate(post.date)}
            </span>
          </div>
        </Link>
      ))}
    </div>
  );
}
