import type { ReactNode } from "react";

/** A section's header: mono eyebrow, a two-line h2, one line of body. */
export function SectionHead({ eyebrow, line1, line2, sub, id }: { eyebrow: string; line1: string; line2: string; sub?: ReactNode; id: string }) {
  return (
    <div className="mx-auto flex max-w-[640px] flex-col items-center gap-6 text-center">
      <p className="t-mono-eyebrow" data-reveal="eyebrow">
        {eyebrow}
      </p>
      <h2 id={id} className="t-display-l" data-reveal="" data-reveal-step="1">
        <span className="block">{line1}</span>
        <span className="block">{line2}</span>
      </h2>
      {sub && (
        <p className="t-body-l max-w-[544px] text-ink-2 max-[1199px]:max-w-[480px]" data-reveal="text" data-reveal-step="2">
          {sub}
        </p>
      )}
    </div>
  );
}

export function Section({ id, labelledBy, children, className = "" }: { id?: string; labelledBy: string; children: ReactNode; className?: string }) {
  return (
    <section id={id} aria-labelledby={labelledBy} className={`orv-section ${className}`}>
      <div className="orv-content">{children}</div>
    </section>
  );
}
