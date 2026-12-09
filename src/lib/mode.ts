import { cookies } from "next/headers";
import { defaultDataMode, type DataMode } from "./config";
import { DEFAULT_SNAPSHOT, type SnapshotId } from "./sources/replay";

const SNAPS: SnapshotId[] = ["2026-12-03", "2026-12-05"];

/** ?mode= wins, then the footer toggle's cookie, then DATA_MODE (default live). */
export async function resolveMode(sp: Record<string, string | string[] | undefined>): Promise<{ mode: DataMode; snapshot: SnapshotId }> {
  const jar = await cookies();
  const qm = typeof sp.mode === "string" ? sp.mode : undefined;
  const cm = jar.get("wb_mode")?.value;
  const pick = (v?: string): DataMode | undefined => (v === "live" || v === "replay" ? v : undefined);
  const mode = pick(qm) ?? pick(cm) ?? defaultDataMode();
  const qs = typeof sp.snap === "string" ? sp.snap : jar.get("wb_snap")?.value;
  const snapshot = SNAPS.includes(qs as SnapshotId) ? (qs as SnapshotId) : DEFAULT_SNAPSHOT;
  return { mode, snapshot };
}
