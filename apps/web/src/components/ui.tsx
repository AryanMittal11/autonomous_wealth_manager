import type { ReactNode } from "react";

export function Card({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`rounded-2xl border border-slate-800/80 bg-[#0d1322]/90 p-5 shadow-lg shadow-black/20 backdrop-blur-sm transition-colors hover:border-slate-700/80 ${className}`}
    >
      {children}
    </div>
  );
}

export function KpiCard({
  label,
  value,
  sub,
  tone = "neutral",
  icon,
}: {
  label: string;
  value: string;
  sub?: string;
  tone?: "neutral" | "positive" | "negative" | "warning";
  icon?: ReactNode;
}) {
  const toneClass =
    tone === "positive"
      ? "text-emerald-400"
      : tone === "negative"
        ? "text-rose-400"
        : tone === "warning"
          ? "text-amber-400"
          : "text-slate-50";

  const accentBorder =
    tone === "positive"
      ? "border-t-2 border-t-emerald-500/60"
      : tone === "negative"
        ? "border-t-2 border-t-rose-500/60"
        : tone === "warning"
          ? "border-t-2 border-t-amber-500/60"
          : "border-t-2 border-t-blue-500/50";

  return (
    <Card className={`${accentBorder} flex flex-col justify-between`}>
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
          {label}
        </span>
        {icon ? <span className="text-slate-500">{icon}</span> : null}
      </div>
      <div className={`mt-2.5 text-2xl font-bold tracking-tight tabular-nums ${toneClass}`}>
        {value}
      </div>
      {sub ? <div className="mt-1.5 text-xs text-slate-400">{sub}</div> : null}
    </Card>
  );
}

export function Badge({
  children,
  variant = "default",
}: {
  children: ReactNode;
  variant?: "default" | "success" | "danger" | "warning" | "info";
}) {
  const cls =
    variant === "success"
      ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
      : variant === "danger"
        ? "border-rose-500/30 bg-rose-500/10 text-rose-300"
        : variant === "warning"
          ? "border-amber-500/30 bg-amber-500/10 text-amber-300"
          : variant === "info"
            ? "border-blue-500/30 bg-blue-500/10 text-blue-300"
            : "border-slate-700 bg-slate-800/80 text-slate-300";

  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold tracking-wide ${cls}`}
    >
      {children}
    </span>
  );
}

export function PageHeader({
  title,
  subtitle,
  actions,
}: {
  title: string;
  subtitle: string;
  actions?: ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4 border-b border-slate-800/80 pb-5">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-50 sm:text-3xl">
          {title}
        </h1>
        <p className="mt-1.5 max-w-3xl text-sm text-slate-400">{subtitle}</p>
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2.5">{actions}</div> : null}
    </div>
  );
}
