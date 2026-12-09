/* The twin-coins mark from public/brand. Light file on light backgrounds, dark file on dark. */
export function Mark({ size = 32, className = "" }: { size?: number; className?: string }) {
  return (
    <span className={`inline-block shrink-0 ${className}`} style={{ width: size, height: size }} aria-hidden="true">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/brand/warbeck-mark.svg" width={size} height={size} alt="" className="block dark:hidden" />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/brand/warbeck-mark-dark.svg" width={size} height={size} alt="" className="hidden dark:block" />
    </span>
  );
}
