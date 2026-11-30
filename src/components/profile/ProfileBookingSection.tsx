'use client';

import React, { useEffect, useRef, useState } from 'react';
import Script from 'next/script';
import { HomeSectionRail } from '@/components/HomeSectionRail';
import { HomeSectionTitle } from '@/components/HomeSectionTitle';
import type { PublicProfileDTO } from '@/types/profileSite';

/** Calendly's embed script (https://help.calendly.com/hc/en-us/articles/223147027). */
const CALENDLY_SCRIPT = 'https://assets.calendly.com/assets/external/widget.js';
const CALENDLY_CSS = 'https://assets.calendly.com/assets/external/widget.css';

interface CalendlyApi {
  initInlineWidget: (options: { url: string; parentElement: HTMLElement }) => void;
  initPopupWidget: (options: { url: string }) => void;
}

function calendlyApi(): CalendlyApi | undefined {
  return (window as unknown as { Calendly?: CalendlyApi }).Calendly;
}

/** Provider from the stored value, else from the link itself. */
export function bookingProviderOf(profile: PublicProfileDTO): string {
  const stored = (profile.bookingProvider || '').toUpperCase();
  if (stored) return stored;
  const url = (profile.bookingUrl || '').toLowerCase();
  if (url.includes('calendly.com/')) return 'CALENDLY';
  if (url.includes('cal.com/')) return 'CAL_COM';
  return 'OTHER';
}

function withParam(url: string, key: string, value: string): string {
  try {
    const u = new URL(url);
    u.searchParams.set(key, value);
    return u.toString();
  } catch {
    return url;
  }
}

/**
 * Book an appointment with the site owner on the owner's own booking page.
 * Calendly shows inline or as a pop-up, Cal.com inline; any other link (and the BUTTON mode) opens in a new tab.
 * Returns null when the profile has no booking link.
 */
export default function ProfileBookingSection({ profile }: { profile: PublicProfileDTO }) {
  const bookingUrl = profile.bookingUrl?.trim();
  const provider = bookingProviderOf(profile);
  const requestedMode = (profile.bookingDisplayMode || 'BUTTON').toUpperCase();
  const mode =
    provider === 'CALENDLY' ? requestedMode : provider === 'CAL_COM' && requestedMode === 'INLINE' ? 'INLINE' : 'BUTTON';
  const inlineRef = useRef<HTMLDivElement>(null);
  const [booked, setBooked] = useState(false);

  const calendlyUrl = bookingUrl ? withParam(bookingUrl, 'hide_gdpr_banner', '1') : '';

  const initInline = () => {
    const api = calendlyApi();
    const parent = inlineRef.current;
    if (!api || !parent || !calendlyUrl || parent.childElementCount > 0) return;
    api.initInlineWidget({ url: calendlyUrl, parentElement: parent });
  };

  // The script may already be on the page after a client-side navigation.
  useEffect(() => {
    if (provider === 'CALENDLY' && mode === 'INLINE') initInline();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [provider, mode, calendlyUrl]);

  // Calendly posts calendly.event_scheduled to the page when a visitor books.
  useEffect(() => {
    if (provider !== 'CALENDLY') return;
    const onMessage = (e: MessageEvent) => {
      if (e.origin === 'https://calendly.com' && (e.data as { event?: string })?.event === 'calendly.event_scheduled') {
        setBooked(true);
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [provider]);

  if (!bookingUrl) return null;

  const openPopup = () => {
    const api = calendlyApi();
    if (api) api.initPopupWidget({ url: calendlyUrl });
    else window.open(bookingUrl, '_blank', 'noopener,noreferrer');
  };

  return (
    <section id="book" className="py-16 bg-background scroll-mt-24">
      {provider === 'CALENDLY' && mode !== 'BUTTON' && (
        <>
          <link rel="stylesheet" href={CALENDLY_CSS} />
          <Script src={CALENDLY_SCRIPT} strategy="lazyOnload" onLoad={mode === 'INLINE' ? initInline : undefined} />
        </>
      )}
      <HomeSectionRail eyebrow="Appointments" containerClassName="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
        <HomeSectionTitle className="text-3xl font-heading font-semibold text-center mb-4">
          Book an appointment
        </HomeSectionTitle>
        <p className="font-body text-center text-muted-foreground mb-8">
          Pick a time that suits you{profile.displayName ? ` to meet ${profile.displayName}` : ''}. You get a
          confirmation by email.
        </p>
        {booked && (
          <p className="text-center font-semibold text-primary mb-6" role="status">
            Thank you, your appointment is booked. Check your email for the details.
          </p>
        )}

        {provider === 'CALENDLY' && mode === 'INLINE' && (
          <div ref={inlineRef} className="w-full rounded-lg overflow-hidden bg-card sacred-shadow" style={{ minWidth: 320, height: 720 }} />
        )}

        {provider === 'CAL_COM' && mode === 'INLINE' && (
          <iframe
            src={withParam(bookingUrl, 'embed', 'true')}
            title={`Book an appointment with ${profile.displayName}`}
            className="w-full rounded-lg bg-card sacred-shadow border-0"
            style={{ minWidth: 320, height: 720 }}
            loading="lazy"
          />
        )}

        {(mode === 'POPUP' || mode === 'BUTTON') && (
          <div className="text-center">
            {mode === 'POPUP' ? (
              <button
                type="button"
                onClick={openPopup}
                className="px-8 py-3 bg-accent text-accent-foreground rounded-sacred font-semibold reverent-hover"
              >
                See available times
              </button>
            ) : (
              <a
                href={bookingUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-block px-8 py-3 bg-accent text-accent-foreground rounded-sacred font-semibold reverent-hover"
              >
                See available times
              </a>
            )}
          </div>
        )}
      </HomeSectionRail>
    </section>
  );
}
