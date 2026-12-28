import Text3D from "@/components/text-3d/Text3D";
import { getAllWork } from "@/lib/mdx";
import CaseStudyCard from "@/components/CaseStudyCard";
import FadeIn from "@/components/FadeIn";

export const metadata = {
  title: "Work — Daniel Kim",
  description: "A collection of product and UX problems I've been paid to solve.",
};

export default function WorkPage() {
  const studies = getAllWork();

  return (
    <div className="pt-28 pb-24">
      <div className="max-w-grid mx-auto px-6">
        <FadeIn>
          <div className="mb-16">
            <h1 className="mb-5">
              <Text3D className="text-[44px] md:text-[56px] tracking-[-0.02em] text-primary">
                Work
              </Text3D>
            </h1>
            <p className="text-lg text-secondary leading-relaxed">
              A collection of product and UX problems I've been paid to solve.
            </p>
          </div>
        </FadeIn>

        {studies.length === 0 ? (
          <div className="border-[1.5px] border-dashed border-[#dcdcda] rounded-xl p-9 flex items-center justify-center">
            <span className="font-mono text-xs tracking-[0.04em] text-faint">
              Coming soon...
            </span>
          </div>
        ) : (
          <div>
            {studies.map((study) => (
              <CaseStudyCard key={study.slug} study={study} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
