import Link from "next/link";

export type Bar = { label: string; value: number; shown: string; href?: string };

/**
 * One series of horizontal bars. The label and the number are text beside each bar, so it reads
 * as a table too and needs no legend or tooltip.
 */
export function BarList({ bars, label }: { bars: Bar[]; label: string }) {
  const most = Math.max(...bars.map((bar) => bar.value), 1);
  return (
    <ul aria-label={label} className="flex flex-col">
      {bars.map((bar) => {
        const row = (
          <>
            <span className="truncate" title={bar.label}>
              {bar.label}
            </span>
            <span aria-hidden className="h-2.5">
              {bar.value > 0 && (
                <span
                  className="block h-full min-w-0.5 rounded-r-sm bg-primary"
                  style={{ width: `${(bar.value / most) * 100}%` }}
                />
              )}
            </span>
            <span className="text-right text-xs whitespace-nowrap text-muted-foreground tabular-nums">
              {bar.shown}
            </span>
          </>
        );
        const layout = "grid min-h-11 grid-cols-[8.75rem_1fr_auto] items-center gap-3 text-sm md:min-h-7 md:grid-cols-[10rem_1fr_auto]";
        return (
          <li key={bar.label}>
            {bar.href ? (
              <Link href={bar.href} className={`${layout} rounded-md hover:bg-muted/60`}>
                {row}
              </Link>
            ) : (
              <div className={layout}>{row}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
