-- 20271419180370_a_faster_refresh_of_the_account_list.sql
--
-- `identity_clusters` is remade with the same rows: one per account, with the smallest id of its group. Same columns, indexes,
-- owner and rights. Which accounts belong together does not change.
--
-- · Each shared value joins its accounts to the smallest of them (`groups.leader`), both ways.
-- · The walk starts only at an account that is the smallest under every value it has, and visits each account once (UNION).
-- · An account in a group that is on no `public.users` row still joins others, and still gets no row of its own.
--
-- Nothing in the database is built on this view (functions read it by name), so DROP is without CASCADE: if something were, the
-- migration stops and nothing changes.

BEGIN;

DROP MATERIALIZED VIEW public.identity_clusters;

CREATE MATERIALIZED VIEW public.identity_clusters AS
WITH RECURSIVE
groups AS MATERIALIZED (
  SELECT DISTINCT
    s.user_id,
    (MIN(s.user_id::text) OVER (PARTITION BY s.signal_type, s.signal_value))::uuid AS leader
  FROM public.user_identity_signals s
  WHERE s.user_id IS NOT NULL
),
edges AS MATERIALIZED (
  SELECT g.user_id AS a, g.leader AS b FROM groups g WHERE g.user_id <> g.leader
  UNION ALL
  SELECT g.leader, g.user_id FROM groups g WHERE g.user_id <> g.leader
),
accounts AS (
  SELECT u.user_id FROM public.users u
  UNION
  SELECT g.user_id FROM groups g
),
reach AS (
  SELECT ac.user_id AS root, ac.user_id AS node
  FROM accounts ac
  WHERE NOT EXISTS (SELECT 1 FROM groups g WHERE g.user_id = ac.user_id AND g.leader <> g.user_id)

  UNION

  SELECT r.root, e.b
  FROM reach r
  JOIN edges e ON e.a = r.node
)
SELECT
  r.node AS user_id,
  MIN(r.root::text)::uuid AS cluster_id
FROM reach r
WHERE EXISTS (SELECT 1 FROM public.users u WHERE u.user_id = r.node)
GROUP BY r.node;

-- REFRESH … CONCURRENTLY needs the unique one.
CREATE UNIQUE INDEX identity_clusters_user_id_uidx ON public.identity_clusters (user_id);
CREATE INDEX identity_clusters_cluster_id_idx ON public.identity_clusters (cluster_id);

COMMENT ON MATERIALIZED VIEW public.identity_clusters IS
  'RA 10173 legitimate-interest fraud prevention; counsel (Claire) review pending; service-role only. Per-user cluster_id = MIN(user_id) of its connected component in the shared-strong-signal graph (device/address/payment). Singletons = own user_id. Each component is walked from its smallest accounts.';

REVOKE ALL ON public.identity_clusters FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.identity_clusters TO service_role;

COMMIT;
