-- 0020 — Add missing index on team_invites.invited_by FK column.
-- Used by account-deletion COUNT and team invite JOINs.

CREATE INDEX IF NOT EXISTS "team_invites_invited_by_idx"
  ON "team_invites" USING btree ("invited_by");
