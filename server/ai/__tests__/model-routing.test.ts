/**
 * Lightweight smoke tests for the model router. Uses node:test so the platform
 * doesn't pull in a full test runner; invoke with `node --import tsx --test`.
 */
import assert from "node:assert/strict"
import test from "node:test"

import { selectTier, selectModel, estimateCostCents, getModelIds } from "../model-routing"

test("first user turn routes to opus", () => {
  assert.equal(selectTier("Build a landing page", []), "opus")
})

test("simple one-liner edit routes to haiku", () => {
  const history = [
    { role: "user", content: "build a landing page" },
    { role: "assistant", content: "ok" },
  ]
  assert.equal(selectTier("change primary color to red", history), "haiku")
})

test("multi-line follow-up routes to sonnet", () => {
  const history = [
    { role: "user", content: "build a landing page" },
    { role: "assistant", content: "done" },
  ]
  assert.equal(
    selectTier("Add a pricing page with three tiers\nEach tier should have a CTA button", history),
    "sonnet",
  )
})

test("selectModel returns a non-empty id from env or default", () => {
  const { id, tier } = selectModel("anything", [])
  assert.ok(id.length > 0)
  assert.ok(["opus", "sonnet", "haiku"].includes(tier))
  const ids = getModelIds()
  assert.ok(ids[tier].length > 0)
})

test("estimateCostCents produces non-negative integers", () => {
  const cents = estimateCostCents("sonnet", 5000, 2000)
  assert.ok(Number.isInteger(cents))
  assert.ok(cents >= 0)
})
