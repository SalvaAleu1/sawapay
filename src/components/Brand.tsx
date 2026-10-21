import Image from "next/image";
import Link from "next/link";

const logoUrl = "https://raw.githubusercontent.com/SalvaAleu1/sawapay/main/file_0000000088f4820a95add0b8bd437eac.png";

export default function Brand({ href = "/", label = "SawaPay", compact = false }: { href?: string; label?: string; compact?: boolean }) {
  return (
    <Link href={href} className="inline-flex items-center gap-2.5 text-ink-950" aria-label={label}>
      <Image
        src={logoUrl}
        alt="SawaPay logo"
        width={42}
        height={42}
        priority
        unoptimized
        className="h-9 w-9 shrink-0 object-contain"
      />
      {!compact && <span className="text-[1.05rem] font-extrabold tracking-tight">{label}</span>}
    </Link>
  );
}
