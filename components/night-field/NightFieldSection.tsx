import FadeIn from "@/components/FadeIn";
import { fetchWhoopNights } from "@/lib/whoop-api";
import NightField from "./NightField";

export default async function NightFieldSection() {
  const data = await fetchWhoopNights();
  if (!data) return null;

  return (
    <section aria-label="Night field" className="px-6 md:px-10 pt-14 md:pt-16">
      <FadeIn delay={0.15}>
        <NightField data={data} />
      </FadeIn>
    </section>
  );
}
