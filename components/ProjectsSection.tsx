import SectionHeader from "@/components/SectionHeader";
import ProjectsGrid from "@/components/ProjectsGrid";
import projectsData from "@/content/projects.json";
import type { Project } from "@/lib/types";

export default function ProjectsSection() {
  const projects = projectsData as Project[];

  return (
    <section
      id="experiments"
      className="px-6 md:px-10 pt-24 md:pt-[104px]"
    >
      <SectionHeader number="04" title="Projects" />

      {projects.length === 0 ? (
        <div className="border-[1.5px] border-dashed border-[#dcdcda] rounded-xl p-9 flex items-center justify-center">
          <span className="font-mono text-xs tracking-[0.04em] text-faint">
            Coming soon...
          </span>
        </div>
      ) : (
        <ProjectsGrid projects={projects} />
      )}
    </section>
  );
}
