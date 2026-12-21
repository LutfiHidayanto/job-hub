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
import { Pill } from "@/components/pill";
import type { Card, Stage } from "@/lib/board";
import { formatDate, SOURCE_NAMES } from "@/lib/feed";
import { daysBetween, deadlineTone, relativeDays } from "@/lib/dates";

import { moveApplication } from "./actions";

export function Board({ stages, cards, today }: { stages: Stage[]; cards: Card[]; today: string }) {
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
          <Column key={stage.id} stage={stage} today={today} cards={shown.filter((c) => c.stageId === stage.id)} />
        ))}
      </div>
    </DndContext>
  );
}

function Column({ stage, cards, today }: { stage: Stage; cards: Card[]; today: string }) {
  const { setNodeRef, isOver } = useDroppable({ id: stage.id });

  return (
    <section
      ref={setNodeRef}
      className={`flex min-h-64 w-72 shrink-0 flex-col gap-2 rounded-xl border p-2.5 transition-colors ${
        isOver ? "border-primary/50 bg-primary/10" : "bg-muted/50"
      }`}
    >
      <h2 className="flex items-center justify-between px-1 text-sm font-semibold">
        {stage.name}
        <Pill tone={cards.length ? "accent" : "neutral"}>{cards.length}</Pill>
      </h2>
      {cards.map((card) => (
        <CardItem key={card.id} card={card} today={today} />
      ))}
      {cards.length === 0 && (
        <p className="grid flex-1 place-items-center rounded-lg border border-dashed p-4 text-center text-xs text-muted-foreground">
          Drop a card here
        </p>
      )}
    </section>
  );
}

function CardItem({ card, today }: { card: Card; today: string }) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, isDragging } =
    useDraggable({ id: card.id });

  return (
    <article
      ref={setNodeRef}
      style={transform ? { transform: `translate3d(${transform.x}px, ${transform.y}px, 0)` } : undefined}
      className={`flex gap-1 rounded-lg border bg-card p-3 text-sm shadow-xs ${isDragging ? "relative z-10 shadow-lg" : ""}`}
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
        <Link href={`/board/${card.id}`} className="font-medium leading-snug hover:text-primary">
          {card.title}
        </Link>
        <div className="text-xs text-muted-foreground">{card.company}</div>
        {(card.deadlineAt || card.nextActionDate) && (
          <div className="mt-1.5 flex flex-wrap gap-1">
            {card.deadlineAt && (
              <Pill tone={deadlineTone(daysBetween(today, card.deadlineAt))}>
                Deadline {formatDate(card.deadlineAt)} ({relativeDays(daysBetween(today, card.deadlineAt))})
              </Pill>
            )}
            {card.nextActionDate && (
              <Pill tone={card.nextActionDate <= today ? "warning" : "neutral"}>
                Next {formatDate(card.nextActionDate)}
              </Pill>
            )}
          </div>
        )}
        {card.nextActionNote && <div className="mt-1 truncate text-xs text-muted-foreground">{card.nextActionNote}</div>}
        <div className="mt-1 text-xs text-muted-foreground">
          via <OriginalLink href={card.applyUrl}>{SOURCE_NAMES[card.source] ?? card.source}</OriginalLink>
        </div>
      </div>
    </article>
  );
}
