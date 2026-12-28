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
        <span className="font-mono text-xs tracking-[0.04em] text-faint">
          Coming soon...
        </span>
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
          className="group flex flex-col sm:flex-row border border-border rounded-xl bg-card overflow-hidden no-underline text-inherit"
        >
          {post.cover && (
            <div className="relative aspect-square sm:w-[46%] shrink-0 overflow-hidden">
              <Image
                src={post.cover}
                alt=""
                fill
                sizes="(min-width: 640px) 420px, 100vw"
                className="object-cover transition-transform duration-500 ease-out group-hover:scale-[1.04] motion-reduce:transform-none"
              />
            </div>
          )}
          <div className="flex flex-1 flex-col items-start justify-between gap-6 p-7">
            {post.source && (
              <span className="font-mono text-[10px] tracking-[0.1em] uppercase px-2.5 py-1 rounded-full bg-card text-muted border border-[#dcdcdc]">
                {post.source}
              </span>
            )}
            <span className="font-medium text-[clamp(18px,1.6vw,22px)] leading-[1.3] tracking-[-0.015em] text-primary">
              {post.title}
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
