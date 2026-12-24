import Hero from "@/components/Hero";
import NightFieldSection from "@/components/night-field/NightFieldSection";
import VitalsSection from "@/components/vitals/VitalsSection";
import WorkSection from "@/components/WorkSection";
import AboutSection from "@/components/AboutSection";
import ProjectsSection from "@/components/ProjectsSection";
import PlaySection from "@/components/PlaySection";
import WritingSection from "@/components/WritingSection";
import ReadingSection from "@/components/ReadingSection";

export default function HomePage() {
  return (
    <div className="pb-8 overflow-x-hidden">
      <Hero />
      <NightFieldSection />
      <VitalsSection />
      <WorkSection />
      <AboutSection />
      <ProjectsSection />
      <PlaySection />
      <WritingSection />
      <ReadingSection />
    </div>
  );
}
