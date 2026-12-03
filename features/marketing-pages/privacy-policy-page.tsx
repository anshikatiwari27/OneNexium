/** Server-rendered legal content for SEO (no client JS). */
export default function PrivacyPolicyPage() {
  const updated = "April 28, 2026"
  return (
    <div className="mx-auto max-w-3xl px-6 pb-24 pt-28">
      <p className="mb-3 text-sm text-muted-foreground">Last updated {updated}</p>
      <h1 className="font-heading text-4xl font-medium tracking-tight text-foreground">
        Privacy Policy
      </h1>
      <div className="mt-10 space-y-8 text-muted-foreground">
        <section className="space-y-3">
          <h2 className="text-lg font-semibold text-foreground">Overview</h2>
          <p className="leading-relaxed">
            One Nexium (&quot;we&quot;, &quot;us&quot;) respects your privacy. This policy describes how we
            collect, use, and protect information when you use our website and platform at{" "}
            <span className="text-foreground">onenexium.com</span> and related services.
          </p>
        </section>
        <section className="space-y-3">
          <h2 className="text-lg font-semibold text-foreground">Information we collect</h2>
          <p className="leading-relaxed">
            We collect information you provide (such as account and contact details), technical data
            (such as device and log data), and usage information needed to operate and improve the
            service. Project-specific configuration you save in the workspace may be stored to deliver
            that functionality.
          </p>
        </section>
        <section className="space-y-3">
          <h2 className="text-lg font-semibold text-foreground">How we use information</h2>
          <p className="leading-relaxed">
            We use data to provide and secure the platform, communicate with you, comply with law,
            and improve our product. We do not sell your personal information.
          </p>
        </section>
        <section className="space-y-3">
          <h2 className="text-lg font-semibold text-foreground">Retention & security</h2>
          <p className="leading-relaxed">
            We retain information as long as needed for the purposes above and apply administrative,
            technical, and organizational measures designed to protect data.
          </p>
        </section>
        <section className="space-y-3">
          <h2 className="text-lg font-semibold text-foreground">Contact</h2>
          <p className="leading-relaxed">
            For privacy questions, contact us using the email shown in the site footer. We may update
            this policy from time to time; the &quot;Last updated&quot; date will change accordingly.
          </p>
        </section>
        <p className="text-sm italic">
          This summary is provided for convenience. Enterprise customers may require a separate Data
          Processing Agreement (DPA) — coordinate with your account team.
        </p>
      </div>
    </div>
  )
}
