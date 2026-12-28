export const STORAGE_BUCKET =
  process.env.SUPABASE_STORAGE_BUCKET || 'residence_assets';

export function extractStorageObjectPath(
  publicUrl: string,
  bucket: string
): string | null {
  const marker = `/public/${bucket}/`;
  const idx = publicUrl.indexOf(marker);
  if (idx === -1) return null;
  return publicUrl.slice(idx + marker.length);
}
