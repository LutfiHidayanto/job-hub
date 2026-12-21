import { matchLabel } from "@/lib/feed";

const BADGE = {
  Strong: "bg-primary text-primary-foreground",
  Maybe: "border",
  Weak: "border border-dashed text-muted-foreground",
};

/** Strong, Maybe or Weak from the recommender's percentile score; a dash when the job isn't scored. */
export function MatchBadge({ score }: { score: number | null }) {
  const label = matchLabel(score);
  if (!label) return <span className="text-muted-foreground">—</span>;
  return (
    <span
      className={`rounded px-1.5 py-0.5 text-xs ${BADGE[label]}`}
      title={`Better than ${Math.round((score ?? 0) * 100)}% of jobs`}
    >
      {label}
    </span>
  );
}
