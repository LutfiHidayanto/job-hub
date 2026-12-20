import { Suspense } from "react";

import { Nav } from "@/components/nav";
import { listCards, listStages } from "@/lib/board";

import { Board } from "./board";

export default function BoardPage() {
  return (
    <main className="flex w-full flex-col gap-3 p-4">
      <Nav />
      <Suspense fallback={<p className="text-sm text-muted-foreground">Loading board…</p>}>
        <Columns />
      </Suspense>
    </main>
  );
}

async function Columns() {
  const [stages, cards] = await Promise.all([listStages(), listCards()]);
  return <Board stages={stages} cards={cards} />;
}
