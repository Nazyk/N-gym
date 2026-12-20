-- Перевірки схеми. Падає (RAISE) при будь-якій невідповідності.
\set ON_ERROR_STOP on
insert into auth.users(id,email) values
 ('00000000-0000-0000-0000-00000000000a','a@test'),
 ('00000000-0000-0000-0000-00000000000b','b@test');
update public.profiles set role='admin' where id='00000000-0000-0000-0000-00000000000a';

create or replace function pg_temp.expect_fail(q text, frag text) returns void language plpgsql as $$
begin
  begin execute q; exception when others then
    if sqlerrm like '%'||frag||'%' or frag='' then return; end if;
    raise exception 'неочікувана помилка для [%]: %', q, sqlerrm; end;
  raise exception 'мало впасти, але пройшло: %', q;
end $$;
grant execute on function pg_temp.expect_fail(text,text) to authenticated;

do $$ begin
 assert (select count(*) from public.profiles)=2, 'профілі створюються тригером';
 assert (select display_name from public.profiles where id='00000000-0000-0000-0000-00000000000b')='b','ім''я з email';
end $$;

-- користувач A
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000a',false);
do $$
declare id1 uuid; ex text; ak text; ck text;
begin
 select id into ex from public.exercises limit 1;
 select id into ak from public.activity_types where kind='strength' limit 1;
 select id into ck from public.cardio_kinds limit 1;
 id1 := public.save_activity(jsonb_build_object('date',current_date,'type_id',ak,
   'exercises', jsonb_build_array(jsonb_build_object('exercise_id',ex,'sets',jsonb_build_array(
      jsonb_build_object('reps',10,'weight',50), jsonb_build_object('reps',8))))));
 assert (select count(*) from public.sets)=2,'2 підходи';
 perform set_config('t.aid',id1::text,false);
 -- редагування: замінити вправи
 perform public.save_activity(jsonb_build_object('id',id1,'date',current_date,'type_id',ak,
   'exercises', jsonb_build_array(jsonb_build_object('exercise_id',ex,'sets',jsonb_build_array(jsonb_build_object('reps',5))))));
 assert (select count(*) from public.sets)=1,'підходи замінені';
 assert (select count(*) from public.activities)=1,'без дублів';
 -- порожнє силове дозволене
 perform public.save_activity(jsonb_build_object('date',current_date,'type_id',ak,'exercises','[]'::jsonb));
 -- кардіо
 perform public.save_activity(jsonb_build_object('date',current_date,'type_id','cardio','duration_min',30,'cardio_kind_id',ck));
 -- помилки
 perform pg_temp.expect_fail($q$select public.save_activity('{"date":"2999-01-01","type_id":"cardio","duration_min":30}')$q$,'');
 perform pg_temp.expect_fail($q$select public.save_activity('{"date":"2020-01-01","type_id":"cardio"}')$q$,'');
 perform pg_temp.expect_fail($q$select public.save_activity('{"date":"2020-01-01","type_id":"sauna","distance_m":10}')$q$,'');
end $$;

-- оплати A
do $$ begin
 insert into public.payments(user_id,type_id,paid_on,sessions_count,amount,note) values (auth.uid(),'yoga',current_date,8,1000,'тест');
 insert into public.payments(user_id,type_id,paid_on,sessions_count) values (auth.uid(),'yoga',current_date,8);
 update public.payments set activated_on=current_date where amount=1000;
 perform pg_temp.expect_fail($q$insert into public.payments(user_id,type_id,paid_on,sessions_count) values (auth.uid(),'yoga','2026-12-20',0)$q$,'');
 perform pg_temp.expect_fail($q$insert into public.payments(user_id,type_id,paid_on,sessions_count,amount) values (auth.uid(),'yoga','2026-12-20',8,0)$q$,'');
 perform pg_temp.expect_fail($q$insert into public.payments(user_id,type_id,paid_on,sessions_count) values (auth.uid(),'yoga','2026-12-20',null)$q$,'');
 perform pg_temp.expect_fail($q$update public.payments set activated_on='2026-12-01'$q$,'');
 perform pg_temp.expect_fail($q$insert into public.payments(user_id,type_id,paid_on,sessions_count) values ('00000000-0000-0000-0000-00000000000b','yoga','2026-12-20',8)$q$,'');
 assert (select count(*) from public.payments)=2,'2 оплати';
 -- майбутня дата оплати, повторна активація, оплата пізніше активації
 perform pg_temp.expect_fail($q$insert into public.payments(user_id,type_id,paid_on,sessions_count) values (auth.uid(),'yoga',current_date+1,8)$q$,'майбутньому');
 perform pg_temp.expect_fail($q$update public.payments set activated_on=null where amount=1000$q$,'вже активовано');
 perform pg_temp.expect_fail($q$update public.payments set paid_on='2026-12-25' where amount=1000$q$,'');
end $$;

-- ліміт занять: пакет з 2 занять для стретчингу
do $$
declare pid uuid;
begin
 insert into public.payments(user_id,type_id,paid_on,sessions_count) values (auth.uid(),'stretching',current_date,2) returning id into pid;
 -- заняття до активації не рахуються і не блокуються
 perform public.save_activity('{"date":"2026-01-01","type_id":"stretching","duration_min":45}');
 update public.payments set activated_on=current_date where id=pid;
 perform public.save_activity(jsonb_build_object('date',current_date,'type_id','stretching','duration_min',45));
 perform public.save_activity(jsonb_build_object('date',current_date,'type_id','stretching','duration_min',45));
 -- третє понад пакет
 perform pg_temp.expect_fail($q$select public.save_activity(jsonb_build_object('date',current_date,'type_id','stretching','duration_min',45))$q$,'Оплачені заняття закінчились');
 -- заняття до дати активації все ще можна
 perform public.save_activity('{"date":"2026-01-02","type_id":"stretching","duration_min":45}');
 -- редагування наявного заняття (upsert) не блокується
 perform public.save_activity(jsonb_build_object('id',(select id from public.activities where date=current_date and type_id='stretching' limit 1),'date',current_date,'type_id','stretching','duration_min',50));
 -- інші групи не зачеплені
 perform public.save_activity(jsonb_build_object('date',current_date,'type_id','sauna'));
end $$;

-- користувач B не бачить і не змінює чуже
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000b',false);
do $$
declare idA uuid; 
begin
 assert (select count(*) from public.activities)=0,'B не бачить активності A';
 assert (select count(*) from public.sets)=0,'B не бачить підходи A';
 assert (select count(*) from public.payments)=0,'B не бачить оплати A';
 assert (select count(*) from public.profiles)=1,'B бачить лише свій профіль';
 assert (select count(*) from public.exercises)>0,'каталог видно';
 perform pg_temp.expect_fail($q$insert into public.exercises(id,name_uk,muscle_group) values('x','x','груди')$q$,'');
 perform pg_temp.expect_fail($q$update public.profiles set role='admin' where id=auth.uid()$q$,'');
 delete from public.activities; -- RLS: нічого не видалить
 perform pg_temp.expect_fail($q$select public.save_activity(jsonb_build_object('id',current_setting('t.aid')::uuid,'date',current_date,'type_id','sauna'))$q$,'') ;
end $$;
reset role;
do $$ begin assert (select count(*) from public.activities)=8,'дані A цілі'; end $$;

-- анонім нічого не бачить
set role anon;
do $$ begin
 perform pg_temp.expect_fail('select * from public.activities','permission denied');
end $$;
reset role;
select 'RLS OK' as result;
