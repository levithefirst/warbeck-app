import { BadInput } from "@/components/BadInput";
import { Shell } from "@/components/Shell";
import { defaultDataMode } from "@/lib/config";

/** notFound() from the page: a real HTTP 404, with the plain "not a valid signature" words instead of the generic page. */
export default function TxNotFound() {
  return (
    <Shell query="" mode={defaultDataMode()} snapshot="" windowTitle="404" chip="none">
      <BadInput kind="tx" />
    </Shell>
  );
}
