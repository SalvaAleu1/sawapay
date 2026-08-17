import Link from "next/link";

export default function NotFound() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-sand-50 px-4 text-center">
      <div>
        <div className="text-sm font-semibold text-brand-700">404</div>
        <h1 className="mt-2 text-2xl font-bold text-ink-900">Page not found</h1>
        <p className="mt-2 text-sm text-ink-800/60">The page you're looking for doesn't exist.</p>
        <Link href="/" className="btn-primary mt-6 inline-flex">Back to SawaPay</Link>
      </div>
    </div>
  );
}
