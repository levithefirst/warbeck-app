import { renderToStaticMarkup } from "react-dom/server";
import { JSDOM } from "jsdom";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push() {}, refresh() {} }),
  usePathname: () => "/",
  useSearchParams: () => new URLSearchParams(),
}));

import { Shell } from "@/components/Shell";
import { CheckView } from "@/components/CheckView";
import NotFound from "@/app/not-found";
import ErrorPage from "@/app/error";
import { check } from "@/lib/check";

function doc(el: React.ReactElement) {
  return new JSDOM(renderToStaticMarkup(el)).window.document;
}
function cgLinks(d: Document) {
  return Array.from<HTMLAnchorElement>(d.querySelectorAll("footer a")).filter((a) => a.href.startsWith("https://www.coingecko.com/") && /CoinGecko/.test(a.textContent ?? ""));
}

describe("CoinGecko credit is a link on every screen", () => {
  afterEach(() => vi.unstubAllEnvs());
  for (const q of ["QRL", "qrl"]) {
    it(`verdict page ${q}`, async () => {
      const r = await check(q, { mode: "replay", snapshot: "2026-12-03" });
      const d = doc(
        <Shell query={q} mode="replay" snapshot="">
          <CheckView r={r} />
        </Shell>,
      );
      expect(cgLinks(d).length).toBe(1);
      expect(d.querySelector('footer a[href="https://www.geckoterminal.com"]')).not.toBeNull();
      const near = d.querySelector("[data-credit-near] a[data-credit=coingecko]") as HTMLAnchorElement;
      expect(near.href.startsWith("https://www.coingecko.com/")).toBe(true);
    });
  }
  it("not-found page", () => {
    expect(cgLinks(doc(<NotFound />)).length).toBe(1);
  });
  it("error page", () => {
    expect(cgLinks(doc(<ErrorPage error={new Error("x")} retry={() => {}} />)).length).toBe(1);
  });
  it("repo link only when NEXT_PUBLIC_REPO_URL is set", () => {
    expect(doc(<NotFound />).querySelector("[data-repo]")).toBeNull();
    vi.stubEnv("NEXT_PUBLIC_REPO_URL", "https://example.org/repo");
    expect(doc(<NotFound />).querySelector("[data-repo]")?.getAttribute("href")).toBe("https://example.org/repo");
  });
});
