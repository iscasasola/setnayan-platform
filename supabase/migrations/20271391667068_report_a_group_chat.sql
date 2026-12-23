-- Report a group chat (owner 2026-12-08, Phase 8 layouts question 3: "group chats get ⋯ Report / Leave").
-- target_type = 'group_chat', target_id = chat_threads.thread_id, event_id always NULL.
--
-- WHY event_id IS NULL, BY RULE: user_reports_couple_read lets an event's hosts read every report that names their
-- event, reporter included. A guest or a supplier may be reporting the host. The desk finds the event from the thread.
--
-- Both lists below are re-listed from the LIVE constraints (20271355258231) + 'group_chat'.

ALTER TABLE public.user_reports DROP CONSTRAINT IF EXISTS user_reports_target_type_check;
ALTER TABLE public.user_reports
  ADD CONSTRAINT user_reports_target_type_check
    CHECK (target_type = ANY (ARRAY[
      'photo'::text,
      'comment'::text,
      'user'::text,
      'ai_output'::text,
      'event'::text,
      'user_profile'::text,
      'chapter'::text,
      'vendor'::text,
      'chapter_reply'::text,
      'group_chat'::text
    ]));

ALTER TABLE public.user_reports DROP CONSTRAINT IF EXISTS user_reports_event_id_required_check;
ALTER TABLE public.user_reports
  ADD CONSTRAINT user_reports_event_id_required_check
  CHECK (target_type IN ('user_profile', 'chapter', 'vendor', 'chapter_reply', 'group_chat') OR event_id IS NOT NULL);

ALTER TABLE public.user_reports DROP CONSTRAINT IF EXISTS user_reports_group_chat_names_no_event_check;
ALTER TABLE public.user_reports
  ADD CONSTRAINT user_reports_group_chat_names_no_event_check
  CHECK (target_type <> 'group_chat' OR event_id IS NULL);

COMMENT ON CONSTRAINT user_reports_target_type_check ON public.user_reports IS
  'The reportable surfaces. Extended 2026-12-24 with ''group_chat'' (an event group chat; target_id = thread_id). '
  '⚠ Re-list this from the LIVE constraint, never from an older migration: a retyped list drops whatever was added since.';
COMMENT ON CONSTRAINT user_reports_group_chat_names_no_event_check ON public.user_reports IS
  'A group chat report never names its event: hosts read the reports that name their event, and the person reported may be a host.';
