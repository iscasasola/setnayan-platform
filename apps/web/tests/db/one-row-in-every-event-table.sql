-- One generated row in every public table that hangs off the event named by the setting `sweep.event`: what a person can
-- read is then a fact about every table, not about the ones somebody thought of. The caller rolls it back.
set local session_replication_role = replica;
create temp table filled(t text primary key, how text);
grant all on filled to public;
do $d$
declare ev constant uuid := current_setting('sweep.event')::uuid; stranger uuid := gen_random_uuid();
 r record; c record; cols text; vals text; v text; ref text; pass int; got uuid; has_ev boolean; linked boolean; k text;
begin
 for pass in 1..3 loop
 for r in select t.table_name tn from information_schema.tables t where t.table_schema='public' and t.table_type='BASE TABLE'
    and t.table_name not in ('events','event_members','event_moderators','users','vendor_profiles','vendor_team_members') and not exists(select 1 from filled f where f.t=t.table_name and f.how='ok') order by 1 loop
  cols:=''; vals:=''; linked:=false;
  for c in select a.attname, format_type(a.atttypid,a.atttypmod) ty, ty.typtype, ty.oid toid, a.attnotnull nn, a.atthasdef hd, a.attgenerated g, a.attidentity i,
      (select k.confrelid::regclass::text||'.'||(select attname from pg_attribute where attrelid=k.confrelid and attnum=k.confkey[1]) from pg_constraint k where k.conrelid=a.attrelid and k.contype='f' and k.conkey=array[a.attnum] limit 1) fk
     from pg_attribute a join pg_type ty on ty.oid=a.atttypid where a.attrelid=format('public.%I',r.tn)::regclass and a.attnum>0 and not a.attisdropped loop
   continue when c.g<>'' or c.i<>'';
   v:=null;
   if c.attname='event_id' then v:=quote_literal(ev); linked:=true;
   elsif c.fk is not null and c.fk not like 'auth.%' and c.fk not like 'users.%' and c.fk not like 'public.users.%' then
     ref:=split_part(replace(c.fk,'public.',''),'.',1); k:=split_part(replace(c.fk,'public.',''),'.',2); got:=null;
     if exists(select 1 from information_schema.columns where table_schema='public' and table_name=ref and column_name='event_id') then
       begin execute format('select %I from public.%I where event_id=%L limit 1',k,ref,ev) into got; exception when others then got:=null; end;
     elsif exists(select 1 from filled where t=ref and how='ok') then
       begin execute format('select %I from public.%I order by ctid desc limit 1',k,ref) into got; exception when others then got:=null; end;
     end if;
     if got is not null then v:=quote_literal(got); if ref<>'vendor_profiles' then linked:=true; end if; end if;
   end if;
   if v is null then
     continue when not c.nn or (c.hd and c.attname !~ 'user_id$');
     v:=case when c.typtype='e' then quote_literal((select enumlabel from pg_enum where enumtypid=c.toid order by enumsortorder limit 1))
        when c.ty='uuid' then quote_literal(stranger) when c.ty like 'timestamp%' then 'now()' when c.ty='date' then 'current_date' when c.ty='boolean' then 'false'
        when c.ty like 'json%' then quote_literal('{}') when c.ty like '%[]' then quote_literal('{}') when c.ty ~ '^(int|big|small|num|real|double)' then '1' when c.ty like 'time%' then quote_literal('10:00') when c.ty='character(7)' then quote_literal('#a1b2c3') when c.ty='bytea' then quote_literal('x') when c.ty='inet' then quote_literal('10.0.0.1')
        else quote_literal('sweep-'||left(md5(r.tn||c.attname),6)) end;
   end if;
   cols:=cols||format(',%I',c.attname); vals:=vals||','||v;
  end loop;
  continue when not linked;
  -- checks on a word column: try the words the check names
  declare done boolean:=false; msg text; w text; col text; alt text; tries int:=0; def text; cc text; idx int; carr text[]; begin
   while not done and tries<14 loop tries:=tries+1;
    begin execute format('insert into public.%I(%s) values(%s)',r.tn,substr(cols,2),substr(vals,2)); done:=true; insert into filled values(r.tn,'ok') on conflict(t) do update set how='ok';
    exception when unique_violation then done:=true; insert into filled values(r.tn,'ok') on conflict(t) do update set how='ok';
     when check_violation then get stacked diagnostics msg=constraint_name; select pg_get_constraintdef(oid) into def from pg_constraint where conname=msg and conrelid=format('public.%I',r.tn)::regclass;
      select a.attname into col from pg_constraint k join pg_attribute a on a.attrelid=k.conrelid and a.attnum=any(k.conkey) where k.conname=msg and k.conrelid=format('public.%I',r.tn)::regclass and position(quote_literal('sweep-'||left(md5(r.tn||a.attname),6)) in vals)>0 limit 1;
      w:=(regexp_match(def,'''([^'']+)''::'))[1];
      if col is null or w is null or w ~ '\^' then insert into filled values(r.tn,'check '||msg) on conflict(t) do update set how=excluded.how; exit; end if;
      vals:=replace(vals,quote_literal('sweep-'||left(md5(r.tn||col),6)),quote_literal(w));
     when others then insert into filled values(r.tn,sqlerrm) on conflict(t) do update set how=excluded.how; exit; end;
   end loop; end;
 end loop; end loop; end $d$;
-- Shapes the filler cannot guess.
insert into public.event_colour_changes (event_id, vendor_id, domain, target_kind, target_key, new_value, actor_kind, actor_user_id)
values (current_setting('sweep.event')::uuid, gen_random_uuid(), 'decor', 'room_dressing', 'linen', '#a1b2c3', 'coordinator', gen_random_uuid());
-- No shop means that the hosts left a supplier who has none (a check over two columns).
insert into public.booking_end_asks (event_id, event_vendor_id, asked_side, reason, answer_until, state, closed_at)
select event_id, vendor_id, 'couple', 'sweep', now(), 'ended_by_hosts', now() from public.event_vendors where event_id = current_setting('sweep.event')::uuid limit 1;
set local session_replication_role = origin;
