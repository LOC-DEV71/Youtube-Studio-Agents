import { useEffect } from "react";
import { cn } from "../ui";
import { refreshUsage, useUsage, type Account } from "./usageStore";

const when = (resets: number | string) =>
  typeof resets === "string"
    ? resets
    : new Date(resets * 1000).toLocaleString("vi-VN", { dateStyle: "short", timeStyle: "short" });

/** What is left on one account, asked again whenever `again` changes. */
export function UsageLeftList({ of, again }: { of: Account; again?: unknown }) {
  const found = useUsage((state) => state.found[of]);
  const error = useUsage((state) => state.errors[of]);

  useEffect(() => void refreshUsage(of), [of, again]);

  if (error) return <p className="text-step-12 text-text-2">{error}</p>;
  if (!found) return <p className="text-step-12 text-text-2">Checking…</p>;
  if (!found.length)
    return <p className="text-step-12 text-text-2">No figures for this account.</p>;
  return (
    <ul className="flex flex-col gap-3">
      {found.map(({ label, left, amount, resets }) => (
        <li key={label + amount} className="flex flex-col gap-1">
          <p className="flex justify-between gap-3 text-step-12 text-text-0">
            <span>{label}</span>
            <span data-no-translate>{amount ?? `còn ${left}%`}</span>
          </p>
          {left !== undefined && (
            <div className="h-2 overflow-hidden rounded-full bg-press">
              <div
                className={cn("h-full rounded-full", left > 15 ? "bg-accent-ink" : "bg-danger")}
                style={{ width: `${left}%` }}
              />
            </div>
          )}
          {resets !== undefined && (
            <p className="text-step-11 text-text-2" data-no-translate>
              Đầy lại lúc {when(resets)}
            </p>
          )}
        </li>
      ))}
    </ul>
  );
}
