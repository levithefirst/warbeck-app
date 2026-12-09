import { HeaderSkeleton, Progress } from "@/components/Progress";
import { Shell } from "@/components/Shell";

/** While a page loads: the real header and search box (with what was typed), and the shape of the verdict. */
export default function Loading() {
  return (
    <Shell query="" mode="live" snapshot="" toggle={false} chip="reading">
      <div className="space-y-5" data-loading="">
        <HeaderSkeleton />
        <Progress runKey="loading" steps={[{ key: "progress.coins", done: false }]} />
      </div>
    </Shell>
  );
}
