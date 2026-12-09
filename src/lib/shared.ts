/**
 * What to check from a home URL: ?q= as typed, or what Android's share sheet sent
 * (url, or a link inside the shared text, or the text itself).
 */
export function queryFromShare(sp: Record<string, string | string[] | undefined>): string | null {
  const one = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string).trim() : "");
  const url = one("url");
  if (url) return url;
  const q = one("q");
  if (!q) return null;
  // shared text often wraps a link in words ("Look at this https://pump.fun/coin/...")
  const link = /\s/.test(q) ? q.match(/https?:\/\/\S+/)?.[0] : undefined;
  return link ?? q;
}
