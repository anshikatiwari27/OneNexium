import TermsOfServicePage from "@/features/marketing-pages/terms-of-service-page"
import { buildMarketingPageMetadata, marketingSeoCopy } from "@/config/seo"

export const metadata = buildMarketingPageMetadata(marketingSeoCopy.terms)

export default function TermsPage() {
  return <TermsOfServicePage />
}
