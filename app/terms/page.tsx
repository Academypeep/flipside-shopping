import Link from 'next/link'

export const metadata = {
  title: 'Terms | Flipside',
  description: 'Current service limitations and marketplace participation information.',
}

export default function TermsOfServicePage() {
  return (
    <main className="min-h-screen bg-neutral-950 px-4 py-12 text-neutral-100 md:py-20">
      <article className="mx-auto max-w-3xl space-y-8">
        <Link href="/" className="inline-flex min-h-11 items-center text-cyan-300 hover:text-cyan-200">
          &larr; Back to Flipside
        </Link>
        <header className="space-y-3">
          <h1 className="text-3xl font-bold tracking-tight text-white md:text-4xl">Terms information</h1>
          <p className="max-w-2xl leading-7 text-neutral-300">
            These notes describe what the current Flipside web application does and does not provide.
            They are not a reviewed or complete contract.
          </p>
        </header>

        <aside className="rounded-xl border border-amber-400/30 bg-amber-400/10 p-4 text-sm leading-6 text-amber-100" role="note">
          <strong>Not ready for production.</strong> Operator identity, governing law, dispute and
          complaint handling, liability terms, and a support contact require review and completion by
          the business and qualified counsel before public launch.
        </aside>

        <section className="space-y-4 text-sm leading-7 text-neutral-300">
          <h2 className="text-lg font-semibold text-white">How the current marketplace works</h2>
          <p>
            People can publish requests with a budget ceiling and receive cash offers. An accepted offer
            records an agreement between participants in the app. Users are responsible for confirming
            item condition, availability, delivery, price, and any trade terms with the other participant.
          </p>
          <p>
            Flipside does not currently verify users or goods, provide a payment service, operate an
            escrow ledger, hold or release money, issue a handoff code, or provide an in-app dispute
            resolution process. An offer or chat message is not proof of payment protection. Do not send
            money or share sensitive credentials based on a claim that the app holds funds.
          </p>
        </section>

        <section className="space-y-4 text-sm leading-7 text-neutral-300">
          <h2 className="text-lg font-semibold text-white">Marketplace conduct</h2>
          <p>
            Use accurate request and offer details, respect other participants, and do not use the service
            to facilitate unlawful activity, fraud, harassment, or the sale of prohibited goods. Do not
            publish private information about another person. The app does not yet publish a complete
            moderation, reporting, or appeal process; the operator must establish one before public launch.
          </p>
        </section>

        <section className="space-y-4 text-sm leading-7 text-neutral-300">
          <h2 className="text-lg font-semibold text-white">Accounts and service availability</h2>
          <p>
            The current service uses email and password accounts. A self-service account deletion,
            refund, dispute, and support workflow is not available in this implementation. The site may
            be changed or unavailable while it is under development; no uptime or transaction guarantee
            is provided by this draft.
          </p>
        </section>

        <p className="border-t border-neutral-800 pt-5 text-xs leading-5 text-neutral-400">
          This implementation note is not a substitute for final Terms of Service. The operator must
          publish complete, reviewed terms and a functioning support contact before public launch.
        </p>
      </article>
    </main>
  )
}
