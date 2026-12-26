import type { MetadataRoute } from 'next';
import { fetchEventPollsServer } from '@/app/admin/polls/ApiServerActions';
import { fetchAlbumsForGallery } from '@/app/gallery/ApiServerActions';
import { pollPath } from '@/lib/polls/links';
import { albumPath } from '@/lib/gallery/albumPath';
import type { EventPollDTO } from '@/types';

const SITE_URL = (process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000').replace(/\/$/, '');

/** Public, content-bearing pages for search engines. */
const PUBLIC_PATHS: {
  path: string;
  priority: number;
  changeFrequency: MetadataRoute.Sitemap[number]['changeFrequency'];
}[] = [
  { path: '/', priority: 1.0, changeFrequency: 'weekly' },
  { path: '/events', priority: 0.9, changeFrequency: 'daily' },
  { path: '/polls', priority: 0.8, changeFrequency: 'daily' },
  { path: '/gallery', priority: 0.7, changeFrequency: 'weekly' },
  { path: '/sponsors', priority: 0.6, changeFrequency: 'monthly' },
  { path: '/membership', priority: 0.6, changeFrequency: 'monthly' },
  { path: '/privacy', priority: 0.3, changeFrequency: 'yearly' },
  { path: '/terms', priority: 0.3, changeFrequency: 'yearly' },
];

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const now = new Date();
  const entries: MetadataRoute.Sitemap = PUBLIC_PATHS.map(({ path, priority, changeFrequency }) => ({
    url: `${SITE_URL}${path}`,
    lastModified: now,
    changeFrequency,
    priority,
  }));

  try {
    const pollsResult = await fetchEventPollsServer({
      'isActive.equals': true,
      size: 200,
      sort: 'updatedAt,desc',
    });
    const polls: EventPollDTO[] = Array.isArray(pollsResult.data) ? pollsResult.data : [];
    for (const poll of polls) {
      const path = pollPath(poll);
      if (!path || path === '/polls') continue;
      entries.push({
        url: `${SITE_URL}${path}`,
        lastModified: poll.updatedAt ? new Date(poll.updatedAt) : now,
        changeFrequency: 'weekly',
        priority: 0.7,
      });
    }
  } catch (error) {
    console.error('[sitemap] Failed to load polls:', error);
  }

  try {
    const albumsResult = await fetchAlbumsForGallery(0, 200, '', undefined, undefined);
    for (const { album } of albumsResult.albumsWithMedia || []) {
      const path = albumPath(album);
      if (!path || path === '/gallery') continue;
      entries.push({
        url: `${SITE_URL}${path}`,
        lastModified: album.updatedAt ? new Date(album.updatedAt) : now,
        changeFrequency: 'weekly',
        priority: 0.6,
      });
    }
  } catch (error) {
    console.error('[sitemap] Failed to load albums:', error);
  }

  return entries;
}
