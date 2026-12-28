import SectionHeader from "@/components/SectionHeader";
import VitalCard from "./VitalCard";
import ChessEloCard from "./ChessEloCard";
import EducationCard from "./EducationCard";
import NightfallCard from "./NightfallCard";
import SomneeCard from "./SomneeCard";
import LekkoCard from "./LekkoCard";
import AcademicsCard from "./AcademicsCard";

export default function VitalsSection() {
  return (
    <section id="vitals" className="px-6 md:px-10 pt-24 md:pt-[104px]">
      <SectionHeader number="01" title="Vitals" />

      <div className="grid grid-cols-2 md:grid-cols-4 auto-rows-[174px] gap-3.5">
        <VitalCard index={0} className="col-span-2 row-span-2">
          <ChessEloCard />
        </VitalCard>
        <VitalCard index={1} className="col-span-2 row-span-2">
          <EducationCard />
        </VitalCard>
        <VitalCard index={2} className="col-span-2">
          <NightfallCard />
        </VitalCard>
        <VitalCard index={3} className="col-span-2">
          <SomneeCard />
        </VitalCard>
        <VitalCard index={4} className="col-span-2 row-span-2">
          <LekkoCard />
        </VitalCard>
        <VitalCard index={5} className="col-span-2 row-span-2">
          <AcademicsCard />
        </VitalCard>
      </div>
    </section>
  );
}
