import { z } from "zod"

const paragraph = z.object({
  type: z.literal("paragraph"),
  text: z.string(),
})

const h2 = z.object({
  type: z.literal("h2"),
  text: z.string(),
})

const quote = z.object({
  type: z.literal("quote"),
  text: z.string(),
})

export const blogSectionSchema = z.discriminatedUnion("type", [
  paragraph,
  h2,
  quote,
])

export const blogSectionsSchema = z.array(blogSectionSchema)
