'use client';

import React, { useState } from 'react';

export function ShareButton({
  url,
  title,
  text,
  className = 'inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-blue-100 hover:bg-blue-200 text-blue-700 font-semibold text-sm transition-all duration-300 hover:scale-105',
  label = 'Share',
  children,
}: {
  url: string;
  title?: string;
  text?: string;
  className?: string;
  label?: string;
  children?: React.ReactNode;
}) {
  const [feedback, setFeedback] = useState<'idle' | 'copied' | 'shared'>('idle');

  const resolveUrl = () => {
    if (!url) return '';
    if (typeof window === 'undefined') return url;
    if (url.startsWith('http://') || url.startsWith('https://')) return url;
    if (url.startsWith('/')) return `${window.location.origin}${url}`;
    return url;
  };

  const handleShare = async (event: React.MouseEvent<HTMLButtonElement>) => {
    event.preventDefault();
    event.stopPropagation();
    const shareUrl = resolveUrl();
    if (!shareUrl) return;

    const payload = {
      title: title || document.title,
      text: text || title || '',
      url: shareUrl,
    };

    try {
      if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
        await navigator.share(payload);
        setFeedback('shared');
        window.setTimeout(() => setFeedback('idle'), 2000);
        return;
      }
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') {
        return;
      }
    }

    try {
      await navigator.clipboard.writeText(shareUrl);
      setFeedback('copied');
      window.setTimeout(() => setFeedback('idle'), 2000);
    } catch (error) {
      console.error('[ShareButton] Failed to copy share URL:', error);
    }
  };

  const displayLabel =
    feedback === 'copied' ? 'Copied' : feedback === 'shared' ? 'Shared' : label;

  return (
    <button
      type="button"
      onClick={handleShare}
      className={className}
      title={displayLabel}
      aria-label={displayLabel}
    >
      {children ?? (
        <>
          {feedback === 'copied' || feedback === 'shared' ? (
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
            </svg>
          ) : (
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M8.684 13.342C8.886 12.938 9 12.482 9 12c0-.482-.114-.938-.316-1.342m0 2.684a3 3 0 110-2.684m0 2.684l6.632 3.316m-6.632-6l6.632-3.316m0 0a3 3 0 105.367-2.684 3 3 0 00-5.367 2.684zm0 9.316a3 3 0 105.368 2.684 3 3 0 00-5.368-2.684z"
              />
            </svg>
          )}
          <span className="text-xs font-semibold leading-none">{displayLabel}</span>
        </>
      )}
    </button>
  );
}
