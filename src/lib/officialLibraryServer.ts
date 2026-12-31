import { deduplicateOfficialDocumentTreeItems } from '@/lib/downloads/deduplicateOfficialDocuments';
import { getApiBaseUrl, getTenantId } from '@/lib/env';
import {
  getOfficialDocumentProxyDownloadPath,
  getOfficialDocumentProxyThumbnailPath,
} from '@/lib/officialDocumentDownload';
import { parseHierarchyDescription } from '@/lib/officialDocumentHierarchy';
import {
  buildOfficialDocumentThumbnailCacheKey,
  hasStoredOfficialDocumentThumbnail,
} from '@/lib/officialDocumentThumbnail';
import { fetchWithJwtRetry } from '@/lib/proxyHandler';
import type { EventMediaDTO, OfficialDocumentCategoryDTO } from '@/types';

/**
 * Files and links the organization manages in admin under "Downloads and Links".
 * The service leaves out private items and private folders for these requests.
 */

export const LIBRARY_PAGE_SIZE = 20;
const BATCH_SIZE = 100;
const NO_FOLDER = -1;

export type LibraryLink = {
  label: string;
  href: string;
  /** Folder name. */
  group: string;
  description?: string;
  coverUrl?: string;
};

export type LibraryFile = {
  title: string;
  description?: string;
  fileType?: string;
  fileUrl: string;
  coverImageUrl?: string;
  /** Folder name. */
  group: string;
};

async function fetchBatch<T>(path: string, params: URLSearchParams, page: number): Promise<{ rows: T[]; total: number }> {
  const query = new URLSearchParams(params);
  query.set('page', String(page));
  query.set('size', String(BATCH_SIZE));
  const res = await fetchWithJwtRetry(`${getApiBaseUrl()}${path}?${query}`, { cache: 'no-store' });
  if (!res.ok) throw new Error(`${path} answered ${res.status}`);
  const rows = (await res.json()) as T[];
  return { rows, total: Number(res.headers.get('x-total-count')) || rows.length };
}

async function fetchAll<T>(path: string, params: URLSearchParams): Promise<T[]> {
  const first = await fetchBatch<T>(path, params, 0);
  const pages = Math.ceil(first.total / BATCH_SIZE);
  const rest = await Promise.all(
    Array.from({ length: Math.max(0, pages - 1) }, (_, i) => fetchBatch<T>(path, params, i + 1)),
  );
  return [...first.rows, ...rest.flatMap((batch) => batch.rows)];
}

type FolderedItem = { item: EventMediaDTO; folder: string };

/** Keep items whose folder is visible, in folder order and then in the order set in admin. */
async function withFolders(items: EventMediaDTO[]): Promise<FolderedItem[]> {
  if (items.length === 0) return [];
  const folders = (
    await fetchAll<OfficialDocumentCategoryDTO>(
      '/api/official-document-categories',
      new URLSearchParams({ 'tenantId.equals': getTenantId() }),
    )
  )
    .filter((folder) => folder.isActive !== false)
    .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0) || a.displayName.localeCompare(b.displayName));

  // An item with no folder is listed last; an item in a folder that is switched off is left out.
  const byFolder = new Map<number, EventMediaDTO[]>();
  for (const item of items) {
    const folderId = item.officialDocumentCategoryId ?? NO_FOLDER;
    byFolder.set(folderId, [...(byFolder.get(folderId) ?? []), item]);
  }
  const rank = (item: EventMediaDTO) => item.displayPriority ?? item.priorityRanking ?? 999999;
  return [...folders, { id: NO_FOLDER, displayName: 'Other' }].flatMap((folder) =>
    (byFolder.get(folder.id as number) ?? [])
      .sort((a, b) => rank(a) - rank(b) || String(b.createdAt).localeCompare(String(a.createdAt)))
      .map((item) => ({ item, folder: folder.displayName })),
  );
}

function coverOf(item: EventMediaDTO): string | undefined {
  if (!hasStoredOfficialDocumentThumbnail(item)) return undefined;
  // A link without an uploaded cover uses the linked page's own image, which lives on that website.
  if (item.externalUrl && !item.thumbnailPreSignedUrl) return item.thumbnailUrl;
  return getOfficialDocumentProxyThumbnailPath(item.id, buildOfficialDocumentThumbnailCacheKey(item)) ?? undefined;
}

function descriptionOf(item: EventMediaDTO): string | undefined {
  return parseHierarchyDescription(item.description).cleanDescription || undefined;
}

function fileTypeOf(item: EventMediaDTO): string | undefined {
  return item.fileUrl?.split('?')[0].match(/\.([a-z0-9]{2,5})$/i)?.[1].toUpperCase();
}

/** External links from the library, in folder order. */
export async function fetchLibraryLinksServer(): Promise<LibraryLink[]> {
  try {
    const items = await fetchAll<EventMediaDTO>(
      '/api/event-medias',
      new URLSearchParams({
        'tenantId.equals': getTenantId(),
        'isEventManagementOfficialDocument.equals': 'true',
        'externalUrl.specified': 'true',
        sort: 'id,asc',
      }),
    );
    return (await withFolders(items.filter((item) => !!item.externalUrl))).map(({ item, folder }) => ({
      label: item.title,
      href: item.externalUrl as string,
      group: folder,
      description: descriptionOf(item),
      coverUrl: coverOf(item),
    }));
  } catch (error) {
    console.error('[fetchLibraryLinksServer]', error);
    return [];
  }
}

/** Library files, in folder order. */
export async function fetchLibraryFilesServer(): Promise<LibraryFile[]> {
  try {
    // This endpoint sets its own order and rejects a sort parameter.
    const items = await fetchAll<EventMediaDTO>(
      '/api/event-medias/public-official-documents',
      new URLSearchParams({ tenantId: getTenantId() }),
    );
    const unique = deduplicateOfficialDocumentTreeItems(
      items
        .filter((item) => !!item.fileUrl)
        .map((item) => ({
          item,
          id: item.id ?? null,
          fileUrl: item.fileUrl ?? null,
          treePath: item.hierarchyPath?.trim() ?? '',
          fileName: item.title,
          officialDocumentCategoryId: item.officialDocumentCategoryId ?? null,
          priorityRanking: item.displayPriority ?? item.priorityRanking ?? 999999,
        })),
    ).map((row) => row.item);

    return (await withFolders(unique)).map(({ item, folder }) => ({
      title: item.title,
      description: descriptionOf(item),
      fileType: fileTypeOf(item),
      fileUrl: getOfficialDocumentProxyDownloadPath(item.id) ?? '',
      coverImageUrl: coverOf(item),
      group: folder,
    }));
  } catch (error) {
    console.error('[fetchLibraryFilesServer]', error);
    return [];
  }
}

/** One page of a list, split by heading. A folder that continues on the next page repeats its heading. */
export function pageByGroup<T extends { group: string }>(items: T[], pageParam?: string) {
  const lastPage = Math.max(0, Math.ceil(items.length / LIBRARY_PAGE_SIZE) - 1);
  const page = Math.min(Math.max(0, (Math.trunc(Number(pageParam)) || 1) - 1), lastPage);
  const groups: Array<{ name: string; items: T[] }> = [];
  for (const item of items.slice(page * LIBRARY_PAGE_SIZE, (page + 1) * LIBRARY_PAGE_SIZE)) {
    const existing = groups.find((group) => group.name === item.group);
    if (existing) existing.items.push(item);
    else groups.push({ name: item.group, items: [item] });
  }
  return { page, groups, total: items.length };
}
