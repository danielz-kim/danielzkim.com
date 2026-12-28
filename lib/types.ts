export interface CaseStudyFrontmatter {
  title: string;
  subtitle: string;
  company: string;
  slug: string;
  date: string;
  tags: string[];
  featured: boolean;
  coverImage?: string;
  readTime: string;
}

export interface WritingFrontmatter {
  title: string;
  date: string;
  tags: string[];
  readTime: string;
  excerpt: string;
}

export interface Project {
  name: string;
  kind: string;
  description: string;
  status: "profitable" | "live" | "active" | "in development" | "archived";
  stat?: string;
  tags: string[];
  url?: string;
  /** Shown on the site. */
  featured: boolean;
  previewImage?: string;
  /** Plays on hover instead of the image, which then only fills in while it loads. */
  previewVideo?: string;
  caseStudy?: string;
}

export interface CaseStudyMeta extends CaseStudyFrontmatter {
  slug: string;
}

export interface WritingMeta extends WritingFrontmatter {
  slug: string;
}

/** A row in the writing list: a post on this site or one published elsewhere. */
export interface WritingListItem {
  title: string;
  date: string;
  href: string;
  /** Name of the external platform, shown as a tag; unset for posts on this site. */
  source?: string;
  subtitle?: string;
  /** Address of the cover picture, if it has one. */
  cover?: string;
}

export interface Book {
  id: string;
  title: string;
  author: string;
  coverUrl?: string;
  status: "wishlist" | "in-progress" | "finished";
  year?: number | null;
  rating?: number | null;
  notes?: string;
  addedAt: string;
}

export interface WorkHistoryEntry {
  company: string;
  period: string;
  role: string;
  desc: string;
  type: string;
  badgeType: "dark" | "light";
  showBadge: boolean;
  /** Set to a `/work/[slug]` path once a case study exists for this entry; empty otherwise. */
  href: string;
}
