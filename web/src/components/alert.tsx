import { cn } from "@/lib/utils";

const TONES = {
  warning:
    "border-amber-300/70 bg-amber-50 text-amber-950 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200",
  danger:
    "border-red-300/70 bg-red-50 text-red-950 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-200",
  info: "border-primary/25 bg-primary/5 text-foreground",
};

/** A boxed notice: a restriction, a blocked company, documents to sort out. */
export function Alert({
  tone = "warning",
  className,
  ...props
}: React.ComponentProps<"div"> & { tone?: keyof typeof TONES }) {
  return <div className={cn("rounded-lg border px-3 py-2 text-sm", TONES[tone], className)} {...props} />;
}
