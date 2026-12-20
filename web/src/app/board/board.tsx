"use client";

import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import { GripVertical } from "lucide-react";
import Link from "next/link";
import { startTransition, useId, useOptimistic } from "react";

import { OriginalLink } from "@/components/original-link";
import type { Card, Stage } from "@/lib/board";
import { SOURCE_NAMES } from "@/lib/feed";

import { moveApplication } from "./actions";

export function Board({ stages, cards }: { stages: Stage[]; cards: Card[] }) {
  // Keeps the drag attributes the same on the server and in the browser.
  const id = useId();
  const sensors = useSensors(useSensor(PointerSensor), useSensor(KeyboardSensor));
  const [shown, move] = useOptimistic(cards, (current, moved: { id: number; stageId: number }) =>
    current.map((card) => (card.id === moved.id ? { ...card, stageId: moved.stageId } : card)),
  );

  function onDragEnd({ active, over }: DragEndEvent) {
    const card = shown.find((c) => c.id === active.id);
    if (!card || !over || card.stageId === over.id) return;
    const stageId = Number(over.id);
    startTransition(async () => {
      move({ id: card.id, stageId });
      await moveApplication(card.id, stageId);
    });
  }

  return (
    <DndContext id={id} sensors={sensors} onDragEnd={onDragEnd}>
      <div className="flex gap-3 overflow-x-auto pb-2">
        {stages.map((stage) => (
          <Column key={stage.id} stage={stage} cards={shown.filter((c) => c.stageId === stage.id)} />
        ))}
      </div>
    </DndContext>
  );
}

function Column({ stage, cards }: { stage: Stage; cards: Card[] }) {
  const { setNodeRef, isOver } = useDroppable({ id: stage.id });

  return (
    <section
      ref={setNodeRef}
      className={`flex min-h-64 w-64 shrink-0 flex-col gap-2 rounded-lg border p-2 ${isOver ? "bg-muted" : ""}`}
    >
      <h2 className="text-sm font-medium">
        {stage.name} <span className="text-muted-foreground">{cards.length}</span>
      </h2>
      {cards.map((card) => (
        <CardItem key={card.id} card={card} />
      ))}
    </section>
  );
}

function CardItem({ card }: { card: Card }) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, isDragging } =
    useDraggable({ id: card.id });

  return (
    <article
      ref={setNodeRef}
      style={transform ? { transform: `translate3d(${transform.x}px, ${transform.y}px, 0)` } : undefined}
      className={`flex gap-1 rounded-md border bg-background p-2 text-sm ${isDragging ? "relative z-10 shadow-lg" : ""}`}
    >
      {/* Only the handle drags, so links stay clickable and touch screens can still scroll. */}
      <button
        type="button"
        ref={setActivatorNodeRef}
        {...attributes}
        {...listeners}
        aria-label={`Move ${card.title}`}
        className="cursor-grab touch-none self-start text-muted-foreground"
      >
        <GripVertical className="size-4" />
      </button>
      <div className="min-w-0 flex-1">
        <Link href={`/board/${card.id}`} className="font-medium underline-offset-2 hover:underline">
          {card.title}
        </Link>
        <div className="text-xs text-muted-foreground">{card.company}</div>
        {card.deadlineAt && <div className="text-xs">Deadline {card.deadlineAt}</div>}
        {(card.nextActionDate || card.nextActionNote) && (
          <div className="truncate text-xs">
            Next: {[card.nextActionDate, card.nextActionNote].filter(Boolean).join(" · ")}
          </div>
        )}
        <div className="text-xs">
          <OriginalLink href={card.applyUrl}>{SOURCE_NAMES[card.source] ?? card.source}</OriginalLink>
        </div>
      </div>
    </article>
  );
}
