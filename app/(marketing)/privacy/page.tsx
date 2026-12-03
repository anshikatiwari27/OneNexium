import PrivacyPolicyPage from "@/features/marketing-pages/privacy-policy-page"
import { buildMarketingPageMetadata, marketingSeoCopy } from "@/config/seo"

export const metadata = buildMarketingPageMetadata(marketingSeoCopy.privacy)

export default function PrivacyPage() {
  return <PrivacyPolicyPage />
}
