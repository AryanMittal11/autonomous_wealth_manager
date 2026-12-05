import type { ReactNode } from "react";

export function Card({
  children,
  className = "",
  variant = "charcoal",
}: {
  children: ReactNode;
  className?: string;
  variant?: "charcoal" | "lime" | "violet" | "cream";
}) {
  const base =
    variant === "lime"
      ? "bento-lime"
      : variant === "violet"
        ? "bento-violet"
        : variant === "cream"
          ? "bento-cream"
          : "bento-charcoal";

  return (
    <div className={`animate-fade-up rounded-[26px] p-6 ${base} ${className}`}>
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
  variant = "charcoal",
}: {
  label: string;
  value: string;
  sub?: string;
  tone?: "neutral" | "positive" | "negative" | "warning";
  icon?: ReactNode;
  variant?: "charcoal" | "lime" | "violet" | "cream";
}) {
  const isLight = variant === "lime" || variant === "cream";

  const valueClass = isLight
    ? "text-[#09090b]"
    : variant === "violet"
      ? "text-white"
      : tone === "positive"
        ? "text-[#c8f542]"
        : tone === "negative"
          ? "text-rose-400"
          : tone === "warning"
            ? "text-amber-300"
            : "text-white";

  const labelClass = isLight
    ? "text-zinc-800"
    : variant === "violet"
      ? "text-violet-100"
      : "text-zinc-400";

  const subClass = isLight
    ? "text-zinc-700"
    : variant === "violet"
      ? "text-violet-100/90"
      : "text-zinc-400";

  return (
    <Card variant={variant} className="flex flex-col justify-between">
      <div className="flex items-center justify-between gap-2">
        <span className={`text-xs font-semibold tracking-wide ${labelClass}`}>
          {label}
        </span>
        {icon ? <span className={labelClass}>{icon}</span> : null}
      </div>
      <div
        className={`mt-3 text-3xl font-extrabold tracking-tight tabular-nums ${valueClass}`}
      >
        {value}
      </div>
      {sub ? <div className={`mt-2 text-xs font-medium ${subClass}`}>{sub}</div> : null}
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
      ? "border-[#c8f542]/40 bg-[#c8f542]/15 text-[#c8f542]"
      : variant === "danger"
        ? "border-rose-500/40 bg-rose-500/15 text-rose-300"
        : variant === "warning"
          ? "border-amber-400/40 bg-amber-400/15 text-amber-300"
          : variant === "info"
            ? "border-[#6c47ff]/50 bg-[#6c47ff]/20 text-violet-200"
            : "border-white/10 bg-white/5 text-zinc-300";

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-0.5 text-[11px] font-semibold tracking-wide ${cls}`}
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
    <div className="animate-fade-up mb-6 flex flex-wrap items-end justify-between gap-4 border-b border-white/[0.07] pb-5">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
          {title}
        </h1>
        <p className="mt-1.5 max-w-3xl text-sm text-zinc-400">{subtitle}</p>
      </div>
      {actions ? (
        <div className="flex flex-wrap items-center gap-2.5">{actions}</div>
      ) : null}
    </div>
  );
}
