/**
 * Manual SES test — uses the same mail stack as production (bootstrap + sendAuthTransactionalEmail).
 *
 * Examples:
 *   node --env-file=.env.local --import tsx scripts/send-test-email.ts
 *   AWS_REGION=ap-south-1 AWS_SECRETS_BOOTSTRAP=0 EMAIL_FROM_AUTH=no-reply@onenexium.ai \
 *     npx tsx scripts/send-test-email.ts
 */
import { bootstrapRuntimeSecrets } from "../server/secrets/bootstrap-runtime-env"
import {
  buildSesSmokeTestEmailFragment,
  sendAuthTransactionalEmail,
} from "../server/mail"

const TO = process.argv[2]?.trim() || "theanandsingh76@gmail.com"

async function main() {
  await bootstrapRuntimeSecrets()
  const ts = new Date().toISOString()
  await sendAuthTransactionalEmail({
    to: [TO],
    subject: `[OneNexium] SES connectivity test ${ts}`,
    textBody: `This message was sent from scripts/send-test-email.ts to verify Amazon SES.\nTime: ${ts}`,
    htmlBody: buildSesSmokeTestEmailFragment(ts),
  })
  // eslint-disable-next-line no-console -- CLI script
  console.log("OK: mail sent to", TO)
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
