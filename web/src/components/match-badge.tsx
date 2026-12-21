import { Pill, type Tone } from "@/components/pill";
import { matchLabel } from "@/lib/feed";

const TONE: Record<"Strong" | "Maybe" | "Weak", Tone> = {
  Strong: "success",
  Maybe: "accent",
  Weak: "neutral",
};

/** Strong, Maybe or Weak from the recommender's percentile score; nothing when the job isn't scored. */
export function MatchBadge({ score }: { score: number | null }) {
  const label = matchLabel(score);
  if (!label) return null;
  return (
    <Pill tone={TONE[label]} title={`Better than ${Math.round((score ?? 0) * 100)}% of jobs`}>
      {label} match
    </Pill>
  );
}
