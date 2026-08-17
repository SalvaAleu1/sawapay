import Link from "next/link";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";

const audiences = ["Shops & SMEs", "Online businesses", "NGOs & organizations", "Freelancers", "Service providers"];

const features = [
  "A unique merchant code after business verification (KYB)",
  "Accept payments via merchant code, QR, or payment links",
  "2% merchant payment fee — lower than standard transfers",
  "Revenue dashboard with real transaction data",
  "Withdraw and settle funds to bank or mobile money",
  "Create developer applications to accept API payments",
  "Downloadable transaction records for reconciliation"
];

export default function BusinessPage() {
  return (
    <div>
      <SiteHeader />
      <section className="container-page pt-14 pb-16">
        <span className="badge badge-available">Business</span>
        <h1 className="mt-4 text-4xl font-bold text-ink-900">Accept payments. Grow your business.</h1>
        <p className="mt-4 max-w-xl text-ink-800/70">
          SawaPay Business gives shops, SMEs, NGOs, and online businesses a merchant identity to
          accept customer payments and manage funds in one place.
        </p>
        <div className="mt-6 flex flex-wrap gap-2">
          {audiences.map((a) => (
            <span key={a} className="rounded-full bg-white border border-sand-100 px-3 py-1 text-xs font-medium text-ink-800/80">
              {a}
            </span>
          ))}
        </div>
        <div className="mt-7 flex gap-3">
          <Link href="/register?type=business" className="btn-primary">Open Business Account</Link>
          <Link href="/pricing" className="btn-secondary">See pricing</Link>
        </div>
      </section>

      <section className="bg-white border-y border-sand-100">
        <div className="container-page py-14 grid md:grid-cols-2 gap-x-10 gap-y-4">
          {features.map((f) => (
            <div key={f} className="flex items-start gap-3 text-sm text-ink-800/85">
              <span className="mt-1 h-1.5 w-1.5 rounded-full bg-brand-500 shrink-0" />
              {f}
            </div>
          ))}
        </div>
      </section>

      <section className="container-page py-14">
        <h2 className="text-xl font-bold text-ink-900">From storefront to software</h2>
        <p className="mt-2 max-w-xl text-sm text-ink-800/70">
          Start by accepting payments in person with your merchant code and QR code. When you're
          ready, create a developer application and integrate SawaPay Checkout into your website or app.
        </p>
        <Link href="/developers" className="btn-secondary mt-5 inline-flex">Explore the developer platform</Link>
      </section>
      <SiteFooter />
    </div>
  );
}
