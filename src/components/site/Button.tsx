import Link from "next/link";
import type { ReactNode } from "react";

type Variant = "primary" | "secondary" | "inverse";

/** The 40 px pill. Primary and secondary carry a sweep layer that moves on hover; the label sits above it. */
export function btnClass(variant: Variant, extra = "") {
  return `orv-btn orv-btn-${variant} t-button ${extra}`;
}

export function Sweep() {
  return <span className="orv-sweep" aria-hidden="true" />;
}

export function Button({ href, variant = "primary", children, className = "", external = false, ...rest }: { href: string; variant?: Variant; children: ReactNode; className?: string; external?: boolean } & Record<`data-${string}`, string>) {
  const inner = (
    <>
      {variant !== "inverse" && <Sweep />}
      {children}
    </>
  );
  if (external)
    return (
      <a href={href} className={btnClass(variant, className)} target="_blank" rel="noopener noreferrer" {...rest}>
        {inner}
      </a>
    );
  return (
    <Link href={href} className={btnClass(variant, className)} {...rest}>
      {inner}
    </Link>
  );
}
