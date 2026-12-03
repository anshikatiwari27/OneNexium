/** Server-rendered legal content for SEO (no client JS). */
export default function TermsOfServicePage() {
  const updated = "April 28, 2026"
  return (
    <div className="mx-auto max-w-3xl px-6 pb-24 pt-28">
      <p className="mb-3 text-sm text-muted-foreground">Last updated {updated}</p>
      <h1 className="font-heading text-4xl font-medium tracking-tight text-foreground">
        Terms of Service
      </h1>
      <div className="mt-10 space-y-8 text-muted-foreground">
        <section className="space-y-3">
          <h2 className="text-lg font-semibold text-foreground">Agreement</h2>
          <p className="leading-relaxed">
            By accessing or using One Nexium, you agree to these Terms of Service. If you use the
            platform on behalf of an organization, you represent that you have authority to bind
            that organization.
          </p>
        </section>
        <section className="space-y-3">
          <h2 className="text-lg font-semibold text-foreground">The service</h2>
          <p className="leading-relaxed">
            We provide an online platform for building, deploying, and managing web applications.
            Features may change as we improve the product. We aim for high availability but do not
            guarantee uninterrupted access.
          </p>
        </section>
        <section className="space-y-3">
          <h2 className="text-lg font-semibold text-foreground">Acceptable use</h2>
          <p className="leading-relaxed">
            You may not misuse the service, interfere with other users, attempt unauthorized
            access, or use the platform for unlawful content or activity. We may suspend or
            terminate access for violations.
          </p>
        </section>
        <section className="space-y-3">
          <h2 className="text-lg font-semibold text-foreground">Intellectual property</h2>
          <p className="leading-relaxed">
            We retain rights in the platform, branding, and our technology. You retain rights in
            content and applications you create, subject to any third-party components you use.
          </p>
        </section>
        <section className="space-y-3">
          <h2 className="text-lg font-semibold text-foreground">Disclaimer & limitation</h2>
          <p className="leading-relaxed">
            The service is provided &quot;as is&quot; to the extent permitted by law. We are not liable
            for indirect or consequential damages arising from your use of the service.
          </p>
        </section>
        <section className="space-y-3">
          <h2 className="text-lg font-semibold text-foreground">Contact</h2>
          <p className="leading-relaxed">
            For questions about these terms, use the contact email in the site footer. Enterprise
            agreements may supplement or replace these terms where executed separately.
          </p>
        </section>
      </div>
    </div>
  )
}
