import { NextRequest, NextResponse } from "next/server";
import type { Project } from "@/lib/types";
import { getFile, putFile } from "@/lib/github-content";

const projectsFile = "content/projects.json";

function checkAuth(req: NextRequest) {
  return req.headers.get("x-admin-password") === process.env.ADMIN_PASSWORD;
}

export async function PUT(req: NextRequest) {
  if (!checkAuth(req)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { names }: { names: string[] } = await req.json();
  if (!Array.isArray(names)) {
    return NextResponse.json({ error: "Expected a list of names" }, { status: 400 });
  }
  const file = await getFile(projectsFile);
  const left: Project[] = file ? JSON.parse(file.content) : [];

  const reordered = names.flatMap((name) => {
    const i = left.findIndex((p) => p.name === name);
    return i === -1 ? [] : left.splice(i, 1);
  });
  // Anything the admin page didn't know about stays, at the end.
  reordered.push(...left);

  await putFile(projectsFile, JSON.stringify(reordered, null, 2), "Reorder projects", file?.sha);
  return NextResponse.json({ success: true });
}
