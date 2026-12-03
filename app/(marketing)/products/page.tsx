import { buildMarketingPageMetadata, marketingSeoCopy } from "@/config/seo"

export const metadata = buildMarketingPageMetadata(marketingSeoCopy.products)

export { default } from "@/features/marketing-pages/products-page"
