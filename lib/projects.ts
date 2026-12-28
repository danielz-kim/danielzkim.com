import projectsData from "@/content/projects.json";
import type { Project } from "./types";

/** Projects to show on the site, in the order set in the admin panel. */
export const visibleProjects = (projectsData as Project[]).filter((p) => p.featured);
