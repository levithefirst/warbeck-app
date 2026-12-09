import { expect, test } from "@playwright/test";

/** R17: every element with data-src is a link that changes the hash and opens the receipts drawer at its receipt. */
test("every sourced number on /qrl?mode=replay opens its receipt", async ({ page }) => {
  await page.goto("/qrl?mode=replay");
  await expect(page.locator("#receipts")).toHaveCount(1);
  const report = await page.evaluate(() => {
    const els = Array.from(document.querySelectorAll<HTMLElement>("[data-src]"));
    const bad: string[] = [];
    const drawer = document.getElementById("receipts") as HTMLDetailsElement;
    for (const el of els) {
      const id = el.getAttribute("data-src")!;
      const what = `${el.tagName} ${id} "${(el.textContent ?? "").slice(0, 30)}"`;
      if (el.tagName !== "A" && el.tagName !== "BUTTON") bad.push(`not a link: ${what}`);
      if (el.parentElement?.closest("a")) bad.push(`inside another link: ${what}`);
      if (!el.getAttribute("aria-label")) bad.push(`no aria-label: ${what}`);
      if (el.tabIndex < 0) bad.push(`not focusable: ${what}`);
      if (!document.getElementById(`r-${id}`)) bad.push(`no receipt: ${what}`);
      drawer.open = false;
      history.replaceState(null, "", location.pathname + location.search);
      el.click();
      if (location.hash !== `#r-${id}`) bad.push(`hash did not change: ${what}`);
      if (!drawer.open) bad.push(`drawer did not open: ${what}`);
    }
    return { n: els.length, bad };
  });
  expect(report.n).toBeGreaterThan(20);
  expect(report.bad).toEqual([]);
});
