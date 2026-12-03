"use client"

import { useCallback, useState } from "react"
import { motion } from "motion/react"
import { MessageCircleQuestion, CheckCircle2, PenLine } from "lucide-react"
import { Button } from "@/shared/components/ui/button"

interface QuestionItem {
  question: string
  index: number
  total: number
  options: string[]
}

interface QuestionCardProps {
  questions: QuestionItem[]
  onSubmit: (answers: Array<{ question: string; answer: string }>) => void
  onDismiss: () => void
  disabled?: boolean
}

export function QuestionCard({
  questions,
  onSubmit,
  onDismiss,
  disabled,
}: QuestionCardProps) {
  const [selections, setSelections] = useState<Record<number, string>>({})
  const [customInputs, setCustomInputs] = useState<Record<number, boolean>>({})
  const [customTexts, setCustomTexts] = useState<Record<number, string>>({})

  const handleOptionClick = useCallback((qIndex: number, option: string) => {
    setSelections((prev) => ({ ...prev, [qIndex]: option }))
    setCustomInputs((prev) => ({ ...prev, [qIndex]: false }))
  }, [])

  const handleCustomToggle = useCallback((qIndex: number) => {
    setCustomInputs((prev) => ({ ...prev, [qIndex]: true }))
    setSelections((prev) => {
      const next = { ...prev }
      delete next[qIndex]
      return next
    })
  }, [])

  const handleCustomText = useCallback((qIndex: number, text: string) => {
    setCustomTexts((prev) => ({ ...prev, [qIndex]: text }))
  }, [])

  const allAnswered = questions.every(
    (q) =>
      selections[q.index] !== undefined ||
      (customInputs[q.index] && customTexts[q.index]?.trim()),
  )

  const handleSubmit = useCallback(() => {
    const answers = questions.map((q) => {
      const answer =
        selections[q.index] ?? customTexts[q.index]?.trim() ?? ""
      return { question: q.question, answer }
    })
    onSubmit(answers)
  }, [questions, selections, customTexts, onSubmit])

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
      className="rounded-2xl border border-border/60 bg-gradient-to-b from-card to-card/95 p-4 shadow-sm"
    >
      <div className="mb-3 flex items-center gap-2">
        <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-blue-500/10 text-blue-500">
          <MessageCircleQuestion className="h-4 w-4" />
        </div>
        <p className="text-sm font-semibold text-foreground">
          Help us understand your needs
        </p>
      </div>
      <p className="mb-4 text-[11px] text-muted-foreground">
        Select an option for each question, or type your own answer.
      </p>

      <div className="space-y-4">
        {questions.map((q, qi) => {
          const selectedOption = selections[q.index]
          const isCustom = customInputs[q.index] ?? false

          return (
            <motion.div
              key={q.index}
              initial={{ opacity: 0, x: -8 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{
                duration: 0.25,
                delay: qi * 0.06,
                ease: "easeOut",
              }}
            >
              <p className="mb-2 text-xs font-medium text-foreground">
                {qi + 1}. {q.question}
              </p>
              <div className="flex flex-wrap gap-1.5">
                {q.options.map((option) => {
                  const isSelected = selectedOption === option
                  return (
                    <button
                      key={option}
                      type="button"
                      disabled={disabled}
                      onClick={() => handleOptionClick(q.index, option)}
                      className={`cursor-pointer rounded-lg border px-2.5 py-1.5 text-[11px] transition-all ${
                        isSelected
                          ? "border-blue-500/50 bg-blue-500/10 font-medium text-blue-600 ring-1 ring-blue-500/25 dark:text-blue-400"
                          : "border-border/40 bg-muted/20 text-muted-foreground hover:border-border/70 hover:bg-muted/40 hover:text-foreground"
                      } disabled:cursor-not-allowed disabled:opacity-40`}
                    >
                      {option}
                    </button>
                  )
                })}
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => handleCustomToggle(q.index)}
                  className={`cursor-pointer rounded-lg border px-2.5 py-1.5 text-[11px] transition-all ${
                    isCustom
                      ? "border-blue-500/50 bg-blue-500/10 font-medium text-blue-600 ring-1 ring-blue-500/25 dark:text-blue-400"
                      : "border-dashed border-border/50 bg-transparent text-muted-foreground hover:border-border/70 hover:text-foreground"
                  } disabled:cursor-not-allowed disabled:opacity-40`}
                >
                  <PenLine className="mr-1 inline-block h-3 w-3" />
                  Other
                </button>
              </div>
              {isCustom && (
                <motion.input
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: "auto" }}
                  transition={{ duration: 0.2 }}
                  type="text"
                  placeholder="Type your answer..."
                  value={customTexts[q.index] ?? ""}
                  onChange={(e) => handleCustomText(q.index, e.target.value)}
                  disabled={disabled}
                  autoFocus
                  className="mt-2 w-full rounded-lg border border-border/50 bg-muted/10 px-2.5 py-1.5 text-[11px] text-foreground outline-none placeholder:text-muted-foreground/50 focus:border-blue-500/40 focus:ring-1 focus:ring-blue-500/25 disabled:opacity-40"
                />
              )}
            </motion.div>
          )
        })}
      </div>

      <div className="mt-4 flex items-center gap-2">
        <Button
          size="sm"
          onClick={handleSubmit}
          disabled={disabled || !allAnswered}
          className="rounded-xl text-xs"
        >
          <CheckCircle2 className="mr-1.5 h-3.5 w-3.5" />
          Confirm Answers
        </Button>
        <button
          type="button"
          onClick={onDismiss}
          disabled={disabled}
          className="cursor-pointer text-[11px] text-muted-foreground underline-offset-2 transition-colors hover:text-foreground hover:underline disabled:cursor-not-allowed disabled:opacity-40"
        >
          I&apos;ll type my own answers
        </button>
      </div>
    </motion.div>
  )
}
