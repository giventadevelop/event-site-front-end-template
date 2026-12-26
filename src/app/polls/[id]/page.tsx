import type { Metadata } from 'next';
import { auth } from '@clerk/nextjs/server';
import { notFound } from 'next/navigation';
import { PollDetailsPage } from './PollDetailsPage';
import {
  fetchEventPollServer,
  fetchEventPollBySlugServer,
  fetchEventPollOptionsServer,
} from '@/app/admin/polls/ApiServerActions';
import { fetchUserProfileServer } from '@/app/profile/ApiServerActions';
import { isPollIdParam, pollPath } from '@/lib/polls/links';
import { getAppUrl } from '@/lib/env';
import type { EventPollDTO, EventPollOptionDTO } from '@/types';

type Params = { id: string } | Promise<{ id: string }>;

async function resolvePollParam(params: Params): Promise<string> {
  const resolvedParams = typeof (params as Promise<unknown>)?.then === 'function' ? await params : params;
  let param = (resolvedParams as { id: string }).id;
  try {
    param = decodeURIComponent(param);
  } catch {
    // keep raw
  }
  return param;
}

async function loadPollByRouteParam(param: string): Promise<EventPollDTO | null> {
  if (isPollIdParam(param)) {
    return fetchEventPollServer(parseInt(param, 10));
  }
  return fetchEventPollBySlugServer(param);
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  try {
    const param = await resolvePollParam(params);
    const poll = await loadPollByRouteParam(param);
    if (!poll?.id) {
      return { title: 'Poll' };
    }

    const title = poll.title?.trim() || 'Poll';
    const description =
      poll.description?.trim() ||
      `Vote and view results for ${title}.`;
    const path = pollPath(poll);
    const canonical = `${getAppUrl()}${path}`;

    return {
      title,
      description,
      alternates: { canonical },
      openGraph: {
        title,
        description,
        url: canonical,
        type: 'website',
      },
      twitter: {
        card: 'summary',
        title,
        description,
      },
    };
  } catch {
    return { title: 'Poll' };
  }
}

interface PollPageProps {
  params: Params;
}

export default async function PollPage({ params }: PollPageProps) {
  const { userId } = await auth();

  let userProfile = null;
  if (userId) {
    try {
      userProfile = await fetchUserProfileServer(userId);
    } catch (error) {
      console.error('Error fetching user profile:', error);
    }
  }

  let poll: EventPollDTO | null = null;
  let options: EventPollOptionDTO[] = [];

  try {
    const param = await resolvePollParam(params);
    poll = await loadPollByRouteParam(param);

    if (!poll?.id) {
      notFound();
    }

    options = await fetchEventPollOptionsServer({
      'pollId.equals': poll.id,
      'isActive.equals': true,
    });
  } catch (error) {
    console.error('Error fetching poll data:', error);
    notFound();
  }

  return (
    <PollDetailsPage
      poll={poll}
      options={options}
      userId={userProfile?.id}
    />
  );
}
