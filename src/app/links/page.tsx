import Link from 'next/link';
import SubpageHomeDesignBackground from '@/components/SubpageHomeDesignBackground';
import {
  fetchPublishedPublicProfileForPagesServer,
  fetchPublishedProfileWritingsServer,
  fetchProfileAffiliationsForLinksServer,
} from '@/lib/profileSiteServer';
import LinkCoverThumb from '@/components/LinkCoverThumb';
import { fetchLibraryLinksServer, LIBRARY_PAGE_SIZE, pageByGroup, type LibraryLink } from '@/lib/officialLibraryServer';
import { Pagination } from '@/components/Pagination';

function collectSocialLinks(profile: Awaited<ReturnType<typeof fetchPublishedPublicProfileForPagesServer>>): LibraryLink[] {
  if (!profile) return [];
  const entries: Array<[string, string | undefined]> = [
    ['Website', profile.websiteUrl],
    ['LinkedIn', profile.linkedinUrl],
    ['Twitter / X', profile.twitterUrl],
    ['Facebook', profile.facebookUrl],
    ['Instagram', profile.instagramUrl],
    ['YouTube', profile.youtubeUrl],
  ];
  return entries
    .filter(([, url]) => !!url?.trim())
    .map(([label, url]) => ({
      label,
      href: url!.trim(),
      group: 'Social',
    }));
}

export default async function LinksListPage({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  const [params, libraryLinks, profile, writings, affiliations] = await Promise.all([
    searchParams,
    fetchLibraryLinksServer(),
    fetchPublishedPublicProfileForPagesServer(),
    fetchPublishedProfileWritingsServer(),
    fetchProfileAffiliationsForLinksServer(),
  ]);

  const socialLinks = collectSocialLinks(profile);
  const externalWritings = writings
    .filter((w) => w.writingType === 'EXTERNAL_LINK' && !!w.externalUrl?.trim())
    .map((w) => ({
      label: w.title,
      href: w.externalUrl!.trim(),
      group: 'Featured links',
    }));
  const affiliationLinks = affiliations
    .filter((a) => !!a.url?.trim())
    .map((a) => ({
      label: a.role ? `${a.organizationName} — ${a.role}` : a.organizationName,
      href: a.url!.trim(),
      group: 'Affiliations',
    }));

  const allLinks: LibraryLink[] = [...libraryLinks, ...socialLinks, ...externalWritings, ...affiliationLinks];
  const { page, groups, total } = pageByGroup(allLinks, params.page);

  return (
    <>
      <SubpageHomeDesignBackground bodyClass="membership-page-background" />
      <main className="relative z-[1] mt-32 min-h-screen py-12 px-4 sm:px-6 lg:px-8 bg-background">
        <div className="max-w-3xl mx-auto">
          <h1 className="font-heading text-3xl md:text-4xl font-semibold text-foreground mb-3">Links</h1>
          <p className="font-body text-muted-foreground mb-10 max-w-2xl">
            Social profiles, external articles, and affiliated organizations.
          </p>

          {allLinks.length === 0 ? (
            <p className="font-body text-muted-foreground">No links available yet.</p>
          ) : (
            <div className="space-y-10">
              {groups.map((group) => (
                <section key={group.name}>
                  <h2 className="font-heading text-xl font-semibold text-foreground mb-4">{group.name}</h2>
                  <ul className="space-y-3">
                    {group.items.map((link) => (
                      <li key={`${link.group}-${link.href}-${link.label}`}>
                        <a
                          href={link.href}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex items-center justify-between gap-4 bg-card rounded-lg sacred-shadow px-5 py-4 hover:bg-muted/50 reverent-transition"
                        >
                          <span className="flex min-w-0 items-center gap-4">
                            {link.coverUrl && <LinkCoverThumb src={link.coverUrl} />}
                            <span className="min-w-0">
                              <span className="font-body font-medium text-foreground">{link.label}</span>
                              {link.description && (
                                <span className="block font-body text-sm text-muted-foreground">{link.description}</span>
                              )}
                            </span>
                          </span>
                          <span className="text-primary text-sm font-semibold flex-shrink-0">Open link</span>
                        </a>
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
            </div>
          )}
          <Pagination totalItems={total} pageSize={LIBRARY_PAGE_SIZE} currentPage={page + 1} />

          <p className="mt-12 text-sm text-muted-foreground">
            Looking for on-site articles?{' '}
            <Link href="/news" className="text-primary font-semibold hover:underline">
              Visit News
            </Link>
            .
          </p>
        </div>
      </main>
    </>
  );
}
