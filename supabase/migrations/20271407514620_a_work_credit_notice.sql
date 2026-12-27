-- The label of one in-app notice: a host credits a shop that worked their event, and the shop answers.
-- In its own file: a new enum label cannot be used in the transaction that adds it. On no email allowlist.
ALTER TYPE public.notification_type ADD VALUE IF NOT EXISTS 'work_credit';
