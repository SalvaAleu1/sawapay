import Link from "next/link";

export default function Brand({ href = "/", label = "SawaPay", compact = false }: { href?: string; label?: string; compact?: boolean }) {
  return (
    <Link
      href={href}
      className="inline-flex min-w-0 items-center gap-2.5 text-ink-950"
      aria-label={label}
    >
      <img
        src="/sawapay-logo.svg"
        alt=""
        width={44}
        height={44}
        className="block h-9 w-9 shrink-0 object-contain sm:h-10 sm:w-10"
      />
      {!compact && (
        <span className="whitespace-nowrap text-[1.05rem] font-extrabold tracking-tight">
          {label}
        </span>
      )}
    </Link>
  );
}
