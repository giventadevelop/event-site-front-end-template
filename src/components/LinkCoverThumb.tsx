'use client';

import { useState } from 'react';
import Image from 'next/image';

/** Small cover beside a link. Covers can sit on other websites, so a broken one is left out. */
export default function LinkCoverThumb({ src }: { src: string }) {
  const [failed, setFailed] = useState(false);
  if (failed) return null;
  return (
    <span className="relative block h-14 w-24 flex-shrink-0 overflow-hidden rounded">
      <Image src={src} alt="" fill className="object-cover" onError={() => setFailed(true)} unoptimized />
    </span>
  );
}
