import { NextRequest, NextResponse } from "next/server";
import { createBlob, getBlob, putFile } from "@/lib/github-content";
import { CHUNK_BYTES, MAX_UPLOAD_MB, UPLOAD_TYPES } from "@/lib/upload-limits";

export const maxDuration = 60;

function checkAuth(req: NextRequest) {
  return req.headers.get("x-admin-password") === process.env.ADMIN_PASSWORD;
}

/** Whether the file's first bytes match the type it claims to be. */
function looksLike(type: string, file: Buffer) {
  const text = (from: number, to: number) => file.toString("latin1", from, to);
  if (type === "video/mp4") return text(4, 8) === "ftyp";
  if (type === "image/png") return text(1, 4) === "PNG";
  if (type === "image/jpeg") return file[0] === 0xff && file[1] === 0xd8;
  return text(0, 4) === "RIFF" && text(8, 12) === "WEBP";
}

/** Store one piece of a file and return its id. */
export async function POST(req: NextRequest) {
  if (!checkAuth(req)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const piece = Buffer.from(await req.arrayBuffer());
  if (!piece.length || piece.length > CHUNK_BYTES) {
    return NextResponse.json({ error: "Bad piece size" }, { status: 400 });
  }
  return NextResponse.json({ sha: await createBlob(piece) });
}

/** Join the pieces and publish the file. Returns its address on the site. */
export async function PUT(req: NextRequest) {
  if (!checkAuth(req)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { name, type, pieces } = await req.json();
  const kind = Object.hasOwn(UPLOAD_TYPES, type) ? UPLOAD_TYPES[type] : null;
  const maxPieces = Math.ceil((MAX_UPLOAD_MB * 1024 * 1024) / CHUNK_BYTES);
  if (
    !kind ||
    !Array.isArray(pieces) ||
    !pieces.length ||
    pieces.length > maxPieces ||
    !pieces.every((sha) => typeof sha === "string" && /^[0-9a-f]{40}$/.test(sha))
  ) {
    return NextResponse.json({ error: "Unsupported file" }, { status: 400 });
  }

  const file = Buffer.concat(await Promise.all(pieces.map(getBlob)));
  if (!looksLike(type, file)) {
    return NextResponse.json({ error: `That isn't a real .${kind.ext} file` }, { status: 400 });
  }

  const slug =
    String(name)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || "project";
  // A new name each time, so browsers never show an old cached version.
  const path = `/${kind.folder}/projects/${slug}-${Date.now().toString(36)}.${kind.ext}`;
  await putFile(`public${path}`, file, `Upload ${kind.ext} for ${name}`);
  return NextResponse.json({ path });
}
