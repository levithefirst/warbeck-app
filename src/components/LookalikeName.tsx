import type { ReactNode } from "react";
import { inspect, segments, type Inspection, type Mark } from "@/lib/lookalike";
import type { Reason } from "@/lib/match";
import { Src } from "./ui";

const KIND_WORD: Record<Mark["kind"], string> = {
  hidden: "hidden character",
  odd_space: "odd space",
  other_script: "letter from another alphabet",
  mixed: "letter from another alphabet",
  fullwidth: "full-width letter",
  styled: "styled letter",
  digit: "digit posing as a letter",
  swap: "letters posing as another letter",
  accent: "added accent",
};

/** A short label for a mark, for its tooltip and screen readers. */
function labelOf(m: Mark): string {
  if (m.kind === "hidden") return `${m.what}, not visible`;
  if (m.kind === "odd_space") return "odd space, not a plain space";
  if (m.kind === "other_script") return `${m.script} ${m.ch}, looks like ${m.latin}`;
  return `${KIND_WORD[m.kind]}${m.latin ? `, looks like ${m.latin}` : ""}`;
}

/** Digit runs in a plain string, each linked to the receipt it was read from. */
export function withSrc(text: string, id: string): ReactNode {
  return text.split(/(\d[\d,.]*)/).map((p, i) => (/^\d/.test(p) ? <Src key={i} id={id}>{p}</Src> : p));
}

/**
 * A token's name with its odd characters marked: hidden ones shown as a small box, lookalike letters
 * highlighted. A name with nothing odd renders as plain text.
 */
export function TokenName({ text, reasons, src }: { text: string; reasons?: Reason[]; src: string }) {
  const given = reasons?.find((r) => r.key === "reason.lookalike" && r.look?.text === text.normalize("NFC"))?.look;
  const ins: Inspection = given ? { text: given.text, marks: given.marks } : inspect(text);
  if (!ins.marks.length) return <>{/\d/.test(text) ? <Src id={src}>{text}</Src> : text}</>;
  return (
    <span data-lookalike-name="" data-marks={ins.marks.length}>
      {segments(ins).map((s, i) =>
        s.mark ? (
          <mark key={i} className="lookalike-mark" data-mark={s.mark.kind} title={labelOf(s.mark)}>
            {s.mark.kind === "hidden" || s.mark.kind === "odd_space" ? (
              <>
                <span aria-hidden="true" className="lookalike-box" />
                <span className="sr-only">{labelOf(s.mark)}</span>
              </>
            ) : (
              <>
                {s.text}
                <span className="sr-only"> ({labelOf(s.mark)})</span>
              </>
            )}
          </mark>
        ) : /\d/.test(s.text) ? (
          <Src key={i} id={src}>{s.text}</Src>
        ) : (
          s.text
        ),
      )}
    </span>
  );
}

/** The reason line, then the name it is about with the odd characters marked. */
export function LookalikeReason({ r, src }: { r: Reason; src: string }) {
  return (
    <span data-reason={r.key}>
      {withSrc(String(r.vars?.text ?? ""), r.src ?? src)}
      {r.look && (
        <span className="mt-1 block text-sm text-muted" data-lookalike-line="">
          <span className="sr-only">Marked: </span>
          <span className="font-medium text-ink">
            <TokenName text={r.look.text} reasons={[r]} src={r.src ?? src} />
          </span>
        </span>
      )}
    </span>
  );
}
