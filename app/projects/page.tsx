import Text3D from "@/components/text-3d/Text3D";
import ProjectCard from "@/components/ProjectCard";
import FadeIn from "@/components/FadeIn";
import projectsData from "@/content/projects.json";
import type { Project } from "@/lib/types";

export const metadata = {
  title: "Projects — Daniel Kim",
  description: "Things I built because I wanted them to exist.",
};

export default function ProjectsPage() {
  const projects = projectsData as Project[];

  return (
    <div className="pt-28 pb-24">
      <div className="max-w-grid mx-auto px-6">
        <FadeIn>
          <div className="mb-16">
            <h1 className="mb-5">
              <Text3D className="text-[44px] md:text-[56px] tracking-[-0.02em] text-primary">
                Projects
              </Text3D>
            </h1>
            <p className="text-lg text-secondary leading-relaxed">
              Things I built because I wanted them to exist.
            </p>
          </div>
        </FadeIn>

        {projects.length === 0 ? (
          <div className="border-[1.5px] border-dashed border-[#dcdcda] rounded-xl p-9 flex items-center justify-center">
            <span className="font-mono text-xs tracking-[0.04em] text-faint">
              Coming soon...
            </span>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {projects.map((project) => (
              <ProjectCard key={project.name} project={project} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
