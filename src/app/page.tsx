import Link from "next/link";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";

const trustPoints = [
  {
    title: "Built for confidence",
    body: "Your money and account activity are protected with secure authentication, transaction controls, and clear account visibility."
  },
  {
    title: "Simple by design",
    body: "Send, receive, exchange, and pay without unnecessary complexity. Everything important is right where you need it."
  },
  {
    title: "Clear before you pay",
    body: "See the amount, applicable fees, and total before confirming a transaction. No surprises at checkout."
  }
];

const journeys = [
  {
    href: "/personal",
    title: "Personal",
    body: "Manage your money from one account. Send and receive payments, hold balances, pay businesses, and exchange currencies.",
    cta: "Create Personal Account"
  },
  {
    href: "/business",
    title: "Business",
    body: "Give your business a smarter way to accept payments, manage transactions, and get paid through SawaPay.",
    cta: "Open Business Account"
  },
  {
    href: "/developers",
    title: "Developers",
    body: "Build payments into your products with SawaPay APIs, checkout, webhooks, and developer tools.",
    cta: "Build with SawaPay"
  }
];

const features = [
  {
    title: "Send money",
    body: "Send money to another SawaPay account using a simple account number."
  },
  {
    title: "Get paid",
    body: "Receive money through your personal account or business payment tools."
  },
  {
    title: "Exchange currencies",
    body: "Exchange supported currencies with rates and costs shown clearly before confirmation."
  },
  {
    title: "Pay businesses",
    body: "Pay participating businesses through their SawaPay merchant details."
  }
];

export default function HomePage() {
  return (
    <div>
      <SiteHeader />

      <main>
        {/* Hero */}
        <section className="container-page pt-16 pb-20 md:pt-28 md:pb-32">
          <div className="max-w-3xl">
            <span className="badge badge-available mb-5">
              Money, made simpler
            </span>

            <h1 className="text-4xl md:text-6xl font-bold tracking-tight text-ink-900 leading-[1.05]">
              One simple way to
              <span className="text-brand-700"> move your money.</span>
            </h1>

            <p className="mt-6 text-lg md:text-xl leading-8 text-ink-800/70 max-w-2xl">
              Send, receive, exchange, and accept payments from one secure
              SawaPay account — built for people, businesses, and the products
              they create.
            </p>

            <div className="mt-9 flex flex-wrap gap-3">
              <Link
                href="/register?type=personal"
                className="btn-primary"
              >
                Create Personal Account
              </Link>

              <Link
                href="/register?type=business"
                className="btn-secondary"
              >
                Open Business Account
              </Link>

              <Link
                href="/developers"
                className="btn-secondary"
              >
                Build with SawaPay
              </Link>
            </div>

            <p className="mt-5 text-sm text-ink-800/50">
              One account. One place to manage your money.
            </p>
          </div>
        </section>

        {/* Trust */}
        <section className="border-y border-sand-100 bg-white">
          <div className="container-page py-12 grid md:grid-cols-3 gap-8">
            {trustPoints.map((point) => (
              <div key={point.title}>
                <div className="text-ink-900 font-semibold">
                  {point.title}
                </div>

                <p className="mt-2 text-sm leading-6 text-ink-800/70">
                  {point.body}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* Product journeys */}
        <section className="container-page py-20 md:py-24">
          <div className="max-w-2xl">
            <h2 className="text-3xl font-bold text-ink-900">
              SawaPay for the way you move money
            </h2>

            <p className="mt-3 text-ink-800/70 leading-7">
              Whether you are managing your personal finances, growing a
              business, or building the next great product, SawaPay gives you
              the tools to move money with confidence.
            </p>
          </div>

          <div className="mt-10 grid md:grid-cols-3 gap-6">
            {journeys.map((journey) => (
              <div
                key={journey.href}
                className="card p-6 flex flex-col"
              >
                <div className="text-xl font-semibold text-ink-900">
                  {journey.title}
                </div>

                <p className="mt-3 text-sm leading-6 text-ink-800/70 flex-1">
                  {journey.body}
                </p>

                <Link
                  href={journey.href}
                  className="btn-secondary mt-6 self-start"
                >
                  {journey.cta}
                </Link>
              </div>
            ))}
          </div>
        </section>

        {/* Account number */}
        <section className="bg-white border-y border-sand-100">
          <div className="container-page py-20 md:py-24 grid md:grid-cols-2 gap-12 items-center">
            <div>
              <span className="text-sm font-semibold text-brand-700">
                YOUR SAWAPAY ACCOUNT
              </span>

              <h2 className="mt-3 text-3xl font-bold text-ink-900">
                Your account number. Your simple way to get paid.
              </h2>

              <p className="mt-4 text-ink-800/70 leading-7">
                Once your account is verified, you receive a unique SawaPay
                account number that makes receiving money simple. Share your
                number with someone and they can send money directly to you.
              </p>

              <div className="mt-6 flex flex-wrap gap-3">
                <Link
                  href="/personal"
                  className="btn-primary"
                >
                  Explore Personal
                </Link>

                <Link
                  href="/register?type=personal"
                  className="btn-secondary"
                >
                  Get Started
                </Link>
              </div>
            </div>

            <div className="card p-6 md:p-8">
              <div className="text-sm text-ink-800/50">
                Your SawaPay account
              </div>

              <div className="mt-3 text-3xl font-bold tracking-wide text-ink-900">
                SP100042
              </div>

              <div className="mt-6 grid gap-3">
                <div className="rounded-xl border border-sand-100 p-4">
                  <div className="text-xs uppercase tracking-wide text-ink-800/45">
                    Receive money
                  </div>

                  <div className="mt-1 text-sm font-medium text-ink-900">
                    Share your account number
                  </div>
                </div>

                <div className="rounded-xl border border-sand-100 p-4">
                  <div className="text-xs uppercase tracking-wide text-ink-800/45">
                    Send money
                  </div>

                  <div className="mt-1 text-sm font-medium text-ink-900">
                    Enter the recipient's account number
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Core features */}
        <section className="container-page py-20 md:py-24">
          <div className="max-w-2xl">
            <span className="text-sm font-semibold text-brand-700">
              EVERYTHING IN ONE PLACE
            </span>

            <h2 className="mt-3 text-3xl font-bold text-ink-900">
              The essentials, without the friction.
            </h2>

            <p className="mt-3 text-ink-800/70 leading-7">
              SawaPay brings everyday money movement into one straightforward
              experience.
            </p>
          </div>

          <div className="mt-10 grid sm:grid-cols-2 md:grid-cols-4 gap-5">
            {features.map((feature) => (
              <div
                key={feature.title}
                className="card p-6"
              >
                <h3 className="font-semibold text-ink-900">
                  {feature.title}
                </h3>

                <p className="mt-2 text-sm leading-6 text-ink-800/70">
                  {feature.body}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* Money movement */}
        <section className="bg-white border-y border-sand-100">
          <div className="container-page py-20 md:py-24">
            <div className="grid md:grid-cols-2 gap-12 items-center">
              <div>
                <span className="text-sm font-semibold text-brand-700">
                  SEND WITH CONFIDENCE
                </span>

                <h2 className="mt-3 text-3xl font-bold text-ink-900">
                  Know exactly what you are sending.
                </h2>

                <p className="mt-4 text-ink-800/70 leading-7">
                  Before you confirm a transfer, SawaPay clearly shows the
                  recipient, amount, applicable fee, and total. You stay in
                  control from start to finish.
                </p>

                <ul className="mt-6 space-y-3 text-sm text-ink-800/75">
                  <li>• Send directly to a SawaPay account number</li>
                  <li>• Review the transaction before confirming</li>
                  <li>• Secure transactions with your transaction PIN</li>
                  <li>• Keep a complete record of your activity</li>
                </ul>
              </div>

              <div className="card p-6 md:p-8">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-sm text-ink-800/50">
                      Send Money
                    </div>

                    <div className="mt-1 text-lg font-semibold text-ink-900">
                      SawaPay Transfer
                    </div>
                  </div>

                  <span className="badge badge-available">
                    Review
                  </span>
                </div>

                <div className="mt-6 space-y-3">
                  <div className="rounded-xl border border-sand-100 p-4">
                    <div className="text-xs text-ink-800/45">
                      Recipient
                    </div>

                    <div className="mt-1 font-medium text-ink-900">
                      SP100042
                    </div>
                  </div>

                  <div className="rounded-xl border border-sand-100 p-4">
                    <div className="text-xs text-ink-800/45">
                      Amount
                    </div>

                    <div className="mt-1 text-xl font-semibold text-ink-900">
                      SSP 50,000.00
                    </div>
                  </div>

                  <div className="rounded-xl border border-sand-100 p-4 flex justify-between text-sm">
                    <span className="text-ink-800/50">
                      Fee
                    </span>

                    <span className="font-medium">
                      SSP 1,750.00
                    </span>
                  </div>

                  <div className="rounded-xl bg-brand-50 p-4 flex justify-between font-semibold text-brand-800">
                    <span>Total</span>
                    <span>SSP 51,750.00</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Business */}
        <section className="container-page py-20 md:py-24">
          <div className="grid md:grid-cols-2 gap-12 items-center">
            <div className="card p-6 md:p-8 order-2 md:order-1">
              <div className="text-sm text-ink-800/50">
                Business payments
              </div>

              <div className="mt-2 text-2xl font-bold text-ink-900">
                SPM10001
              </div>

              <div className="mt-6 grid gap-3">
                <div className="rounded-xl border border-sand-100 p-4">
                  <div className="text-xs text-ink-800/45">
                    Merchant payments
                  </div>

                  <div className="mt-1 font-medium text-ink-900">
                    Accept payments from customers
                  </div>
                </div>

                <div className="rounded-xl border border-sand-100 p-4">
                  <div className="text-xs text-ink-800/45">
                    Payment links
                  </div>

                  <div className="mt-1 font-medium text-ink-900">
                    Share a simple way to pay
                  </div>
                </div>

                <div className="rounded-xl border border-sand-100 p-4">
                  <div className="text-xs text-ink-800/45">
                    QR payments
                  </div>

                  <div className="mt-1 font-medium text-ink-900">
                    Make in-person payments easier
                  </div>
                </div>
              </div>
            </div>

            <div className="order-1 md:order-2">
              <span className="text-sm font-semibold text-brand-700">
                FOR BUSINESS
              </span>

              <h2 className="mt-3 text-3xl font-bold text-ink-900">
                Give your customers an easier way to pay.
              </h2>

              <p className="mt-4 text-ink-800/70 leading-7">
                SawaPay gives businesses the tools to accept payments, manage
                transactions, and build better payment experiences.
              </p>

              <Link
                href="/business"
                className="btn-primary mt-6 inline-flex"
              >
                Explore Business
              </Link>
            </div>
          </div>
        </section>

        {/* Developers */}
        <section className="bg-brand-900 text-white">
          <div className="container-page py-20 md:py-24">
            <div className="grid md:grid-cols-2 gap-12 items-center">
              <div>
                <span className="text-sm font-semibold text-brand-100">
                  SAWAPAY FOR DEVELOPERS
                </span>

                <h2 className="mt-3 text-3xl md:text-4xl font-bold">
                  Payments infrastructure for what you are building next.
                </h2>

                <p className="mt-5 text-brand-50/75 leading-7 max-w-xl">
                  Connect your application to SawaPay with straightforward APIs,
                  checkout tools, webhooks, and developer resources designed to
                  make payments easier to build.
                </p>

                <div className="mt-7 flex flex-wrap gap-3">
                  <Link
                    href="/developers"
                    className="rounded-xl bg-white text-brand-900 font-semibold px-5 py-3"
                  >
                    Explore Developers
                  </Link>

                  <Link
                    href="/developers/docs"
                    className="rounded-xl border border-white/30 font-semibold px-5 py-3"
                  >
                    Read Documentation
                  </Link>
                </div>
              </div>

              <div className="rounded-2xl border border-white/10 bg-white/5 p-6">
                <div className="text-sm text-brand-50/60">
                  SawaPay API
                </div>

                <div className="mt-4 space-y-3 font-mono text-sm">
                  <div className="rounded-xl bg-black/20 px-4 py-3">
                    POST /api/v1/payments
                  </div>

                  <div className="rounded-xl bg-black/20 px-4 py-3">
                    GET /api/v1/transactions
                  </div>

                  <div className="rounded-xl bg-black/20 px-4 py-3">
                    POST /api/v1/payment-links
                  </div>

                  <div className="rounded-xl bg-black/20 px-4 py-3">
                    webhook → payment.completed
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Final CTA */}
        <section className="container-page py-20 md:py-24">
          <div className="rounded-3xl bg-brand-50 px-6 py-12 md:px-12 md:py-16 text-center">
            <h2 className="text-3xl md:text-4xl font-bold text-ink-900">
              Ready to move money simply?
            </h2>

            <p className="mt-4 text-ink-800/70 max-w-xl mx-auto">
              Create your SawaPay account or start building with our payment
              infrastructure.
            </p>

            <div className="mt-7 flex flex-wrap justify-center gap-3">
              <Link
                href="/register"
                className="btn-primary"
              >
                Get Started
              </Link>

              <Link
                href="/developers"
                className="btn-secondary"
              >
                SawaPay for Developers
              </Link>
            </div>
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}