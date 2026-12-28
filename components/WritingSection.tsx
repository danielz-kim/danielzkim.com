import SectionHeader from "@/components/SectionHeader";
import { getWritingList } from "@/lib/substack";
import WritingList from "@/components/WritingList";

export default async function WritingSection() {
  const posts = await getWritingList();

  return (
    <section id="signal" className="px-6 md:px-10 pt-24 md:pt-[104px]">
      <SectionHeader number="06" title="Writing" />
      <WritingList posts={posts} />
    </section>
  );
}
