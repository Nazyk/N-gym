-- Межі оплат і блокування змін після активації. Запускається після rls.sql у тій самій базі.
\set ON_ERROR_STOP on
insert into auth.users(id,email) values ('00000000-0000-0000-0000-00000000000c','c@test');

create or replace function pg_temp.expect_fail(q text, frag text) returns void language plpgsql as $$
begin
  begin execute q; exception when others then
    if sqlerrm like '%'||frag||'%' or frag='' then return; end if;
    raise exception 'неочікувана помилка для [%]: %', q, sqlerrm; end;
  raise exception 'мало впасти, але пройшло: %', q;
end $$;
grant execute on function pg_temp.expect_fail(text,text) to authenticated;

set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000c',false);
do $$
declare pid uuid; ins text := 'insert into public.payments(user_id,type_id,paid_on,sessions_count,amount) values (auth.uid(),''yoga'',current_date,%s,%s)';
begin
 -- кількість занять: 0, 1, 1000, 1001, порожньо
 perform pg_temp.expect_fail(format(ins,'0','null'),'');
 perform pg_temp.expect_fail(format(ins,'1001','null'),'');
 perform pg_temp.expect_fail(format(ins,'null','null'),'');
 execute format(ins,'1','null');
 execute format(ins,'1000','null');
 -- сума: порожня ок, 0, 1, 1000000, 1000001
 perform pg_temp.expect_fail(format(ins,'8','0'),'');
 perform pg_temp.expect_fail(format(ins,'8','1000001'),'');
 execute format(ins,'8','1');
 execute format(ins,'8','1000000');
 execute format(ins,'8','null');
 -- редагування: ті самі межі
 select id into pid from public.payments where sessions_count=1 limit 1;
 perform pg_temp.expect_fail(format('update public.payments set sessions_count=1001 where id=%L',pid),'');
 perform pg_temp.expect_fail(format('update public.payments set amount=1000001 where id=%L',pid),'');
 update public.payments set sessions_count=1000, amount=1000000 where id=pid;
 update public.payments set sessions_count=5, amount=null where id=pid;
end $$;

-- блокування після активації
do $$
declare pid uuid;
begin
 insert into public.payments(user_id,type_id,paid_on,sessions_count,amount,note) values (auth.uid(),'yoga',current_date,8,1600,'a') returning id into pid;
 -- до активації змінювати можна все
 update public.payments set sessions_count=6, amount=1200, type_id='stretching' where id=pid;
 -- активація (і лише вона) дозволена
 update public.payments set activated_on=current_date where id=pid;
 -- після активації: бізнес-поля заблоковані
 perform pg_temp.expect_fail(format('update public.payments set sessions_count=1 where id=%L',pid),'окрім нотатки');
 perform pg_temp.expect_fail(format('update public.payments set sessions_count=7 where id=%L',pid),'окрім нотатки');
 perform pg_temp.expect_fail(format('update public.payments set amount=1 where id=%L',pid),'окрім нотатки');
 perform pg_temp.expect_fail(format('update public.payments set amount=null where id=%L',pid),'окрім нотатки');
 perform pg_temp.expect_fail(format('update public.payments set type_id=''yoga'' where id=%L',pid),'окрім нотатки');
 perform pg_temp.expect_fail(format('update public.payments set paid_on=current_date-1 where id=%L',pid),'окрім нотатки');
 perform pg_temp.expect_fail(format('update public.payments set activated_on=null where id=%L',pid),'вже активовано');
 -- нотатка змінюється, значення без змін теж проходять
 update public.payments set note='нова нотатка' where id=pid;
 update public.payments set sessions_count=6, amount=1200, note='ще' where id=pid;
 assert (select note from public.payments where id=pid)='ще','нотатка збережена';
 -- заняття списуються як і раніше
 perform public.save_activity(jsonb_build_object('date',current_date,'type_id','stretching','duration_min',45));
 -- видалення оплати працює як раніше
 delete from public.payments where id=pid;
 assert not exists (select 1 from public.payments where id=pid),'видалено';
end $$;
reset role;
select 'LIMITS OK' as result;
