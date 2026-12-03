"use client"

import { useState } from "react"
import { CheckCircle, Loader2 } from "lucide-react"
import { motion } from "motion/react"

import type { FormFieldDef } from "@/server/db/schema"

type Props = {
  careerSlug: string
  fields: FormFieldDef[]
  formName: string
}

export default function CareerApplicationForm({ careerSlug, fields, formName }: Props) {
  const [values, setValues] = useState<Record<string, string>>(() => {
    const init: Record<string, string> = {}
    for (const f of fields) init[f.id] = ""
    return init
  })
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [globalError, setGlobalError] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [isSuccess, setIsSuccess] = useState(false)

  function handleChange(fieldId: string, value: string) {
    setValues((prev) => ({ ...prev, [fieldId]: value }))
    if (fieldErrors[fieldId]) {
      setFieldErrors((prev) => {
        const next = { ...prev }
        delete next[fieldId]
        return next
      })
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setGlobalError(null)
    setFieldErrors({})
    setIsSubmitting(true)

    try {
      const res = await fetch(`/api/careers/${careerSlug}/apply`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ data: values }),
      })
      const json = await res.json()

      if (!json.ok) {
        if (json.fieldErrors) {
          setFieldErrors(json.fieldErrors)
        }
        setGlobalError(json.message || "Submission failed. Please try again.")
        return
      }

      setIsSuccess(true)
    } catch {
      setGlobalError("Network error. Please check your connection and try again.")
    } finally {
      setIsSubmitting(false)
    }
  }

  if (isSuccess) {
    return (
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        className="flex flex-col items-center gap-4 rounded-3xl border border-border bg-card p-10 text-center shadow-sm"
      >
        <CheckCircle className="h-12 w-12 text-emerald-500" />
        <h3 className="text-xl font-medium">Application submitted!</h3>
        <p className="text-sm text-muted-foreground max-w-md">
          Thank you for your interest. We&apos;ll review your application and get back to you soon.
        </p>
      </motion.div>
    )
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.2, duration: 0.4 }}
      className="rounded-3xl border border-border bg-card p-8 shadow-sm sm:p-10"
    >
      <h3 className="mb-6 text-lg font-medium">Apply for this position</h3>

      {globalError ? (
        <div className="mb-6 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-400">
          {globalError}
        </div>
      ) : null}

      <form onSubmit={handleSubmit} className="space-y-5">
        {fields.map((field) => (
          <div key={field.id}>
            <label className="mb-1.5 block text-sm font-medium text-foreground">
              {field.label}
              {field.required ? (
                <span className="ml-0.5 text-red-500">*</span>
              ) : null}
            </label>

            {field.type === "textarea" ? (
              <textarea
                value={values[field.id]}
                onChange={(e) => handleChange(field.id, e.target.value)}
                placeholder={field.placeholder}
                required={field.required}
                rows={4}
                className="w-full rounded-xl border border-border bg-background px-4 py-3 text-sm text-foreground shadow-sm transition-colors placeholder:text-muted-foreground focus:border-primary/40 focus:outline-none focus:ring-2 focus:ring-primary/20 min-h-[100px] resize-y"
              />
            ) : field.type === "select" ? (
              <select
                value={values[field.id]}
                onChange={(e) => handleChange(field.id, e.target.value)}
                required={field.required}
                className="w-full rounded-xl border border-border bg-background px-4 py-3 text-sm text-foreground shadow-sm transition-colors focus:border-primary/40 focus:outline-none focus:ring-2 focus:ring-primary/20"
              >
                <option value="">Select…</option>
                {(field.options ?? []).map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            ) : (
              <input
                type={field.type === "file" ? "url" : field.type}
                value={values[field.id]}
                onChange={(e) => handleChange(field.id, e.target.value)}
                placeholder={
                  field.placeholder ??
                  (field.type === "file" ? "Paste a link (Google Drive, Dropbox, etc.)" : undefined)
                }
                required={field.required}
                className="w-full rounded-xl border border-border bg-background px-4 py-3 text-sm text-foreground shadow-sm transition-colors placeholder:text-muted-foreground focus:border-primary/40 focus:outline-none focus:ring-2 focus:ring-primary/20"
              />
            )}

            {fieldErrors[field.id] ? (
              <p className="mt-1 text-xs text-red-500">{fieldErrors[field.id]}</p>
            ) : null}
          </div>
        ))}

        <button
          type="submit"
          disabled={isSubmitting}
          className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-foreground px-8 py-3 text-sm font-medium text-background shadow-lg transition hover:opacity-90 disabled:opacity-50 sm:w-auto"
        >
          {isSubmitting ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Submitting…
            </>
          ) : (
            "Submit Application"
          )}
        </button>
      </form>
    </motion.div>
  )
}
