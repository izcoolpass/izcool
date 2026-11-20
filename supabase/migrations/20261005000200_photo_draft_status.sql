-- =============================================================================================
-- izcool pass v3 · 0019 · Photo drafts (D89)
-- A processed photo waits as a `draft` until the member confirms it. A new enum value cannot be
-- used in the transaction that adds it, so the flow that uses it is the next migration.
-- =============================================================================================

alter type app.photo_status add value if not exists 'draft' before 'pending';
