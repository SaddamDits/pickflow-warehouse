import Image from 'next/image';
import type { ReactNode } from 'react';

/** Photo banner with a dark gradient so white text stays readable. */
export default function Banner({ image, title, children, actions }: { image: string; title: ReactNode; children?: ReactNode; actions?: ReactNode }) {
  return (
    <section className="banner">
      <Image src={image} alt="" fill sizes="(max-width: 1000px) 100vw, 1100px" priority />
      <div className="banner-in">
        <h2>{title}</h2>
        {children}
        {actions && <div className="row">{actions}</div>}
      </div>
    </section>
  );
}
