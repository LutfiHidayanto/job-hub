import { Suspense } from "react";

import { PageShell } from "@/components/page-shell";
import { listCards, listStages } from "@/lib/board";

import { Board } from "./board";

export default function BoardPage() {
  return (
    <PageShell width="wide">
      <Suspense fallback={<p className="text-sm text-muted-foreground">Loading board…</p>}>
        <Columns />
      </Suspense>
    </PageShell>
  );
}

async function Columns() {
  const [stages, cards] = await Promise.all([listStages(), listCards()]);
  return <Board stages={stages} cards={cards} />;
}
