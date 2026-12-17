import PageArt, { type PageArtName } from "@components/PageArt";
import { ArrowTopRightOnSquareIcon, WalletIcon, XMarkIcon } from "@heroicons/react/24/outline";
import Link from "next/link";
import { ReactNode } from "react";

export const inputClass = "input w-full border-line bg-base-300 focus-within:border-primary";
/** An amount field without the little arrows: nobody steps to the amount to send */
export const amountClass = `${inputClass} [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none`;
export const textareaClass = "textarea w-full border-line bg-base-300 focus-within:border-primary";
export const secondaryButtonClass = "btn btn-sm gap-2 border-line bg-base-300 hover:border-line-strong";

/** The part of the menu a page belongs to, named in cyan above its title. */
const SECTIONS: Record<PageArtName, string> = {
  check: "Your ADA",
  wrapped: "Your ADA",
  governance: "Your ADA",
  treasury: "Your ADA",
  tax: "Your ADA",
  statement: "Your ADA",
  gift: "Your ADA",
  timelock: "Your ADA",
  tidy: "Your ADA",
  close: "Your ADA",
  tokens: "Tokens",
  browse: "Tokens",
  mint: "For creators",
  drops: "For creators",
  burn: "For creators",
  rewards: "For pool operators",
  retired: "For pool operators",
  koios: "For developers",
  submit: "For developers",
  mcp: "For developers",
  guides: "This site",
};

/**
 * The head of a page, a card: its section in cyan, the title heavy and tight, a sentence below, and at the right the
 * drawing of the page (left out on a phone). `art` names the page, which tells the section and the drawing. `compact` is for a page that shows a result: on a phone the sentence is left out, so that the
 * result starts on the first screen.
 */
export function PageHeader({ title, children, art, compact }: { title: string; children?: ReactNode; art?: PageArtName; compact?: boolean }) {
  return (
    <div className="relative mb-5 flex items-center gap-6 overflow-hidden rounded-box border border-line bg-base-200 px-5 py-5 sm:mb-8 sm:min-h-[170px] sm:px-[34px] sm:py-[30px]">
      {/* a cyan glow in the upper right corner and a glowing edge along the bottom */}
      <div aria-hidden="true" className="pointer-events-none absolute -top-24 -right-16 h-[340px] w-[460px] bg-[radial-gradient(closest-side,rgb(34_211_238/0.13),transparent)]" />
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 h-0.5 bg-[linear-gradient(90deg,transparent,#0e7490_35%,#22d3ee_70%,transparent)] opacity-80" />
      <div className="relative min-w-0 flex-1">
        {art ? <p className="section-label mb-1.5 text-primary">{SECTIONS[art]}</p> : null}
        <h1 className="text-brand text-3xl leading-tight sm:text-4xl">{title}</h1>
        {children ? <p className={`mt-2 max-w-2xl text-sm leading-relaxed text-base-content/60 sm:text-[15.5px] ${compact ? "hidden sm:block" : ""}`}>{children}</p> : null}
      </div>
      {art ? <PageArt name={art} className="relative hidden h-[130px] w-[200px] shrink-0 md:block" /> : null}
    </div>
  );
}

/** The number in front of the heading of a step, for forms that lead through several steps. */
export function StepNumber({ children }: { children: ReactNode }) {
  return <span className="icon-brand flex size-7 shrink-0 items-center justify-center rounded-full text-sm font-semibold">{children}</span>;
}

/** The little x that empties a field. Shown only while there is something to clear. */
export function ClearButton({ show, onClear, className = "" }: { show: boolean; onClear: () => void; className?: string }) {
  if (!show) return null;
  return (
    <button
      type="button"
      aria-label="Clear"
      title="Clear"
      className={`shrink-0 rounded-full p-1 text-base-content/45 hover:bg-base-content/10 hover:text-base-content ${className}`}
      onClick={(event) => {
        // inside a label a click would also focus the field and could submit a form
        event.preventDefault();
        onClear();
      }}
    >
      <XMarkIcon className="size-4" />
    </button>
  );
}

/** A field with the clear button in its top right corner, for inputs and text areas that stand on their own. */
export function Clearable({ value, onClear, children, className = "" }: { value: string; onClear: () => void; children: ReactNode; className?: string }) {
  return (
    <div className={`relative [&>input]:pr-9 [&>textarea]:pr-9 ${className}`}>
      {children}
      <ClearButton show={value !== ""} onClear={onClear} className="absolute top-2 right-2" />
    </div>
  );
}

export function Field({ label, error, hint, children, className = "" }: { label: string; error?: string; hint?: string; children: ReactNode; className?: string }) {
  return (
    <label className={`flex flex-col gap-1 ${className}`}>
      {label ? <span className="text-xs text-base-content/55">{label}</span> : null}
      {children}
      {/* an error always shows below its field, where it cannot push the field out of its row */}
      {error ? <span className="text-[11px] text-error">{error}</span> : null}
      {hint ? <span className="text-[11px] text-base-content/45">{hint}</span> : null}
    </label>
  );
}

export function ExternalLink({ href, children, className = secondaryButtonClass }: { href: string; children: ReactNode; className?: string }) {
  return (
    <Link href={href} target="_blank" rel="noopener noreferrer" className={className}>
      {children}
      <ArrowTopRightOnSquareIcon className="size-3.5 text-base-content/45" />
    </Link>
  );
}

/** Stands in for a part of the page while its chain data is on the way: the rest of the page is sent without waiting for it. */
export function Loading({ children = "Loading chain data" }: { children?: ReactNode }) {
  return (
    <div role="status" className="flex items-center justify-center gap-3 py-16 text-sm text-base-content/55">
      <span className="loading loading-spinner loading-md text-primary" />
      {children}
    </div>
  );
}

export function Notice({ children, tone = "info" }: { children: ReactNode; tone?: "info" | "warning" | "error" }) {
  const color = tone === "error" ? "border-error/40 text-error" : tone === "warning" ? "border-warning/40 text-warning" : "border-line text-base-content/65";
  return <div className={`rounded-field border bg-base-200 px-4 py-3 text-sm ${color}`}>{children}</div>;
}

/** The button that connects a wallet, the one that glows: at the bottom of the sidebar and next to an empty address field. */
export function ConnectWalletButton({ onClick, busy, compact, className = "" }: { onClick: () => void; busy?: boolean; /** On a phone the icon alone */ compact?: boolean; className?: string }) {
  return (
    <button type="button" className={`btn btn-primary shrink-0 gap-2 font-semibold shadow-[0_0_28px_rgb(34_211_238/0.35)] ${className}`} onClick={onClick} disabled={busy} aria-label="Connect wallet">
      {busy ? <span className="loading loading-spinner loading-xs" /> : <WalletIcon className="size-5" />}
      <span className={compact ? "hidden sm:inline" : ""}>Connect wallet</span>
    </button>
  );
}
