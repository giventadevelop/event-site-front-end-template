import { fetchLibraryFilesServer, type LibraryFile } from '@/lib/officialLibraryServer';
import { fetchDownloadableProfileMediaAssetsServer } from '@/lib/profileSiteServer';

/** A library file, or a profile media asset. Only assets have an `id` and a /downloads/[id] page. */
export type DownloadListItem = LibraryFile & { id?: number | null };

/** Library files by folder, followed by the profile's own downloads. */
export async function fetchDownloadListServer(): Promise<DownloadListItem[]> {
  const [files, assets] = await Promise.all([fetchLibraryFilesServer(), fetchDownloadableProfileMediaAssetsServer()]);
  // Without library files the page has a single list and needs no headings.
  const group = files.length > 0 ? 'More downloads' : '';
  return [...files, ...assets.map((asset) => ({ ...asset, group }))];
}
