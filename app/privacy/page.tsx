import Link from 'next/link'

export const metadata = {
  title: 'Privacy | Flipside',
  description: 'What Flipside currently collects and how marketplace information is used.',
}

export default function PrivacyPolicyPage() {
  return (
    <main className="min-h-screen bg-neutral-950 px-4 py-12 text-neutral-100 md:py-20">
      <article className="mx-auto max-w-3xl space-y-8">
        <Link href="/" className="inline-flex min-h-11 items-center text-cyan-300 hover:text-cyan-200">
          &larr; Back to Flipside
        </Link>
        <header className="space-y-3">
          <h1 className="text-3xl font-bold tracking-tight text-white md:text-4xl">Privacy information</h1>
          <p className="max-w-2xl leading-7 text-neutral-300">
            This page describes the current Flipside web application. It is an operational disclosure,
            not a substitute for a reviewed privacy policy.
          </p>
        </header>

        <aside className="rounded-xl border border-amber-400/30 bg-amber-400/10 p-4 text-sm leading-6 text-amber-100" role="note">
          <strong>Not ready for production.</strong> The operator must publish a verified privacy contact,
          data-retention schedule, and account-deletion / data-rights process, and obtain legal review
          before inviting the public or submitting a store application.
        </aside>

        <section className="space-y-4 text-sm leading-7 text-neutral-300">
          <h2 className="text-lg font-semibold text-white">Information used by the current service</h2>
          <p>
            If you create an account, Supabase Authentication processes your email address and account
            credentials. Flipside uses the account identifier and display name to operate your session.
            Authentication is handled by Supabase; Flipside does not receive or store your plaintext password.
          </p>
          <p>
            Requests can include a title, category, description, budget ceiling, opening cash offer,
            optional trade description, a location label you type, and an optional deadline. Open and
            completed requests are visible on the public marketplace. Do not put an exact home address,
            contact details, or other sensitive information in public request fields.
          </p>
          <p>
            Offers and negotiation messages are stored to operate the service and are restricted to the
            requester, the offer participant, and the participants in that conversation under the current
            database access policies.
          </p>
        </section>

        <section className="space-y-4 text-sm leading-7 text-neutral-300">
          <h2 className="text-lg font-semibold text-white">Location, payments, and attachments</h2>
          <p>
            The current web app stores a location label entered by the user. It does not request device
            geolocation or store precise coordinates. It does not process payments, store payment-card
            details, operate a wallet, or hold funds in escrow. Image and proof uploads are not configured.
          </p>
        </section>

        <section className="space-y-4 text-sm leading-7 text-neutral-300">
          <h2 className="text-lg font-semibold text-white">Service providers and analytics</h2>
          <p>
            Supabase provides authentication and database hosting. Vercel hosts the website and its
            production analytics component is enabled. Hosting providers may process connection and
            diagnostic data to deliver and secure the service. This app does not currently show an
            analytics-consent dialog; the operator must confirm the providers&apos; current data practices
            and provide any legally required notices or choices before launch.
          </p>
        </section>

        <section className="space-y-4 text-sm leading-7 text-neutral-300">
          <h2 className="text-lg font-semibold text-white">Retention and account requests</h2>
          <p>
            Marketplace records are retained in the database; a published retention schedule and
            self-service account-deletion flow are not currently implemented. This page does not provide
            a verified channel for privacy requests. Do not launch until the operator supplies and
            publishes a working contact and process for access, correction, deletion, and other applicable
            data-rights requests.
          </p>
        </section>

        <p className="border-t border-neutral-800 pt-5 text-xs leading-5 text-neutral-400">
          Current implementation summary only. Have qualified counsel review the final policy for the
          jurisdictions where Flipside operates, including applicable Kenyan, EU, UK, and US requirements.
        </p>
      </article>
    </main>
  )
}
