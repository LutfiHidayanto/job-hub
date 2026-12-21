import { cn } from "@/lib/utils";

/** A white surface with a hairline border, the basic container on a tinted page. */
export function Card({ className, ...props }: React.ComponentProps<"div">) {
  return <div className={cn("rounded-xl border bg-card text-card-foreground shadow-xs", className)} {...props} />;
}
