/**
 * Reusable, table-safe HTML fragments for transactional mail.
 * All user-controlled strings must pass through the escape helpers.
 */
import { BRAND_COLORS } from "@/shared/lib/brand"

import { escapeHtmlAttribute, escapeHtmlForEmail } from "./email-html-layout"

const sans =
  "system-ui,-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,'Helvetica Neue',Arial,sans-serif"
const serif = "Georgia,'Times New Roman',Times,serif"

const ink = BRAND_COLORS.primary
const bodyMuted = "#52525b"
const fine = "#a1a1aa"
const rule = "#e4e4e7"
const surface = "#fafafa"

export function emailHiddenPreheader(text: string): string {
  const t = escapeHtmlForEmail(text)
  return `<div style="display:none;max-height:0;overflow:hidden;mso-hide:all;font-size:1px;line-height:1px;color:transparent;opacity:0;">${t}</div>`
}

/** Small uppercase label above the headline (purpose cue). */
export function emailKicker(text: string): string {
  return `<p style="margin:0 0 10px;font-family:${sans};font-size:11px;font-weight:600;letter-spacing:0.16em;text-transform:uppercase;color:${bodyMuted};">${escapeHtmlForEmail(text)}</p>`
}

export function emailHeading(text: string): string {
  return `<h1 style="margin:0 0 22px;font-family:${serif};font-size:26px;font-weight:500;line-height:1.28;color:${ink};letter-spacing:-0.02em;">${escapeHtmlForEmail(text)}</h1>`
}

export function emailParagraph(text: string): string {
  return `<p style="margin:0 0 18px;font-family:${sans};font-size:15px;line-height:1.65;color:#3f3f46;">${escapeHtmlForEmail(text)}</p>`
}

export function emailLead(text: string): string {
  return `<p style="margin:0 0 22px;font-family:${sans};font-size:16px;line-height:1.6;color:#27272a;font-weight:500;">${escapeHtmlForEmail(text)}</p>`
}

export function emailMuted(text: string): string {
  return `<p style="margin:0;font-family:${sans};font-size:13px;line-height:1.55;color:${bodyMuted};">${escapeHtmlForEmail(text)}</p>`
}

export function emailFinePrint(text: string): string {
  return `<p style="margin:0;font-family:${sans};font-size:12px;line-height:1.55;color:${fine};">${escapeHtmlForEmail(text)}</p>`
}

export function emailDivider(): string {
  return `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:28px 0;"><tr><td style="border-top:1px solid ${rule};font-size:0;line-height:0;">&nbsp;</td></tr></table>`
}

/** Bulletproof primary CTA — nested tables for legacy clients. */
export function emailPrimaryCta(href: string, label: string): string {
  const h = escapeHtmlAttribute(href)
  const l = escapeHtmlForEmail(label)
  const bg = ink
  return `<table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin:8px 0 0;">
  <tr>
    <td align="left">
      <table role="presentation" cellspacing="0" cellpadding="0" border="0">
        <tr>
          <td align="center" style="border-radius:10px;background-color:${bg};">
            <a href="${h}" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:15px 32px;font-family:${sans};font-size:15px;font-weight:600;color:#ffffff;text-decoration:none;border-radius:10px;background-color:${bg};letter-spacing:0.01em;">${l}</a>
          </td>
        </tr>
      </table>
    </td>
  </tr>
</table>`
}

export function emailExpiryCallout(text: string): string {
  return `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:26px 0 0;"><tr><td style="padding:14px 16px;border-radius:10px;background-color:${surface};border:1px solid ${rule};">
    <p style="margin:0;font-family:${sans};font-size:13px;line-height:1.55;color:${bodyMuted};">${escapeHtmlForEmail(text)}</p>
  </td></tr></table>`
}

export type EmailKeyValueRow = { label: string; value: string }

/** Structured facts — internal alerts, handoffs. */
export function emailDefinitionList(rows: EmailKeyValueRow[]): string {
  const inner = rows
    .map(
      (r) => `<tr>
      <td style="padding:10px 0 10px 0;font-family:${sans};font-size:12px;font-weight:600;color:${bodyMuted};width:112px;vertical-align:top;border-bottom:1px solid ${rule};">${escapeHtmlForEmail(r.label)}</td>
      <td style="padding:10px 0 10px 12px;font-family:${sans};font-size:14px;line-height:1.5;color:#27272a;vertical-align:top;border-bottom:1px solid ${rule};">${escapeHtmlForEmail(r.value)}</td>
    </tr>`,
    )
    .join("")
  return `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:0;border-collapse:collapse;">${inner}</table>`
}
