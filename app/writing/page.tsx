import Text3D from "@/components/text-3d/Text3D";
import { getWritingList } from "@/lib/substack";
import WritingList from "@/components/WritingList";
import FadeIn from "@/components/FadeIn";

export const metadata = {
  title: "Writing — Daniel Kim",
  description:
    "Thinking out loud on neuroscience, product, human performance, and everything in between.",
};

export default async function WritingPage() {
  const posts = await getWritingList();

  return (
    <div className="pt-28 pb-24">
      <div className="max-w-grid mx-auto px-6">
        <FadeIn>
          <div className="mb-16">
            <h1 className="mb-5">
              <Text3D className="text-[44px] md:text-[56px] tracking-[-0.02em] text-primary">
                Writing
              </Text3D>
            </h1>
            <p className="text-lg text-secondary leading-relaxed">
              Thinking out loud on neuroscience, product, human performance,
              and everything in between.
            </p>
          </div>
        </FadeIn>

        <WritingList posts={posts} />
      </div>
    </div>
  );
}
