import { Icon } from "./icons";

/** Bandiera della nazione; se il codice manca, un globo */
export function Flag({ code, className = "" }: { code?: string; className?: string }) {
  if (!code || !/^[A-Za-z]{2}$/.test(code)) {
    return (
      <span
        className={`flex items-center justify-center rounded-[3px] bg-ink/[0.06] text-ink-mute ring-1 ring-black/10 ${className}`}
      >
        <Icon name="globe" className="h-3.5 w-3.5" />
      </span>
    );
  }
  return (
    <span
      className={`fi fi-${code.toLowerCase()} inline-block rounded-[3px] bg-ink/[0.04] ring-1 ring-black/10 ${className}`}
      aria-hidden="true"
    />
  );
}
