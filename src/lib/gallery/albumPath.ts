/**
 * Gallery album deep links stay on /gallery?album=… (modal/slideshow on the gallery page).
 * Prefer readable slug when present; numeric id still works.
 */
export interface AlbumLinkTarget {
  id?: number | string | null;
  slug?: string | null;
}

/** True when ?album= is a numeric album id rather than a slug. */
export function isAlbumIdParam(value: string | null | undefined): boolean {
  return !!value && /^\d+$/.test(value);
}

/** Public gallery deep-link for an album, preferring the readable slug. */
export function albumPath(album: AlbumLinkTarget | null | undefined): string {
  if (!album) return '/gallery';
  const slug = typeof album.slug === 'string' ? album.slug.trim() : '';
  if (slug) return `/gallery?album=${encodeURIComponent(slug)}`;
  if (album.id != null && String(album.id) !== '') {
    return `/gallery?album=${encodeURIComponent(String(album.id))}`;
  }
  return '/gallery';
}

/** Whether a ?album= query value refers to this album (by id or slug). */
export function albumMatchesParam(
  album: AlbumLinkTarget | null | undefined,
  albumParam: string | null | undefined,
): boolean {
  if (!album || !albumParam) return false;
  if (album.id != null && String(album.id) === albumParam) return true;
  const slug = typeof album.slug === 'string' ? album.slug.trim() : '';
  if (slug && slug.toLowerCase() === albumParam.toLowerCase()) return true;
  return false;
}
