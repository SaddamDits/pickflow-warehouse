'use client';

import type { ReactNode } from 'react';

/** iPad device frame on desktop; collapses to a plain card below 700px. */
export default function IpadFrame({ children }: { children: ReactNode }) {
  return (
    <div className="ipad">
      <div className="ipad-screen">{children}</div>
    </div>
  );
}
