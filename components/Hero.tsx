import Image from "next/image";
import FadeIn from "@/components/FadeIn";
import NightField from "@/components/night-field/NightField";
import { sampleNights, sampleNightsAllowed } from "@/lib/sample-nights";
import { fetchWhoopNights } from "@/lib/whoop-api";

const tags = ["biotech/neurotech", "product", "0→1", "UC Berkeley", "Georgia Tech"];

export default async function Hero() {
  const synced = await fetchWhoopNights();
  const nights = synced ?? (sampleNightsAllowed ? sampleNights() : null);

  return (
    <section
      id="top"
      className="px-6 md:px-10 pt-32 flex flex-col lg:flex-row lg:items-start gap-14 lg:gap-16 xl:gap-20"
    >
      <div className={nights ? "min-w-0 lg:w-[46%] lg:max-w-[720px] lg:shrink-0" : "min-w-0"}>
        <FadeIn delay={0}>
          <Image
            src="/images/profile.jpg"
            alt="Daniel Kim"
            width={96}
            height={96}
            className="w-24 h-24 rounded-full object-cover mb-4"
            priority
          />
        </FadeIn>
        <FadeIn delay={0}>
          <h1 className="font-medium text-[clamp(32px,4.6vw,56px)] leading-[1.05] tracking-[-0.025em] text-primary text-balance m-0">
            Hi, I am Daniel.
          </h1>
        </FadeIn>
        <FadeIn delay={0.05}>
          <p className="font-medium text-[clamp(17px,1.7vw,22px)] leading-[1.4] tracking-[-0.015em] text-primary text-balance max-w-[54ch] mt-[18px] mb-0">
            I study how humans are wired, then build things that help them
            flourish.
          </p>
        </FadeIn>
        <FadeIn delay={0.1}>
          <p className="text-[clamp(15px,1.35vw,18px)] leading-[1.62] text-secondary max-w-[54ch] mt-4 mb-0">
            Currently, I&apos;m the Founding Product Manager and first hire at
            Nightfall Health, a Khosla-backed sleep company founded by Dr.
            Matthew Walker. Alongside that, I&apos;m pursuing my MS in
            Computer Science from Georgia Tech, building on Cognitive Science
            and Data Science degrees from UC Berkeley.
          </p>
        </FadeIn>
        <FadeIn delay={0.15}>
          <div className="flex flex-wrap gap-2 mt-7">
            {tags.map((tag) => (
              <span key={tag} className="tag-pill">
                {tag}
              </span>
            ))}
          </div>
        </FadeIn>
      </div>

      {nights && (
        <FadeIn delay={0.1} className="w-full min-w-0 lg:flex-1">
          <NightField nights={nights} sample={!synced} />
        </FadeIn>
      )}
    </section>
  );
}
