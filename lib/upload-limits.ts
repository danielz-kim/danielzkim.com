// Shared by the admin page and the upload API.

export const MAX_UPLOAD_MB = 25;
/** Vercel refuses request bodies over 4.5 MB, so files are sent in pieces. */
export const CHUNK_BYTES = 3 * 1024 * 1024;

export const UPLOAD_TYPES: Record<string, { folder: string; ext: string }> = {
  "video/mp4": { folder: "videos", ext: "mp4" },
  "image/png": { folder: "images", ext: "png" },
  "image/jpeg": { folder: "images", ext: "jpg" },
  "image/webp": { folder: "images", ext: "webp" },
};
