/** R3-S2: an address split into 4-character blocks, each marked when the real address has the same block in the same place. */
export interface Block {
  text: string;
  same: boolean;
}

export function blocksOf(addr: string, other: string | null): Block[] {
  const out: Block[] = [];
  for (let i = 0; i < addr.length; i += 4) {
    const text = addr.slice(i, i + 4);
    out.push({ text, same: !!other && other.slice(i, i + 4) === text });
  }
  return out;
}
