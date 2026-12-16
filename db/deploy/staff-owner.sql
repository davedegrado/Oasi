-- Titolare della piattaforma (staff "owner"): accesso alla console di NekoAir (/console).
-- Se l'account non esiste lo crea (email confermata, password casuale sconosciuta): la password si sceglie
-- dalla console con "Password dimenticata o primo accesso?". Si può rilanciare.
--   psql "$DATABASE_URL" -v email="$OWNER_EMAIL" -f db/deploy/staff-owner.sql
\set ON_ERROR_STOP on
begin;
set local search_path = public, extensions;

insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
                        raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
                        confirmation_token, recovery_token, email_change, email_change_token_new)
select '00000000-0000-0000-0000-000000000000', gen_random_uuid(), 'authenticated', 'authenticated', lower(trim(:'email')),
       crypt(gen_random_uuid()::text, gen_salt('bf')), now(),
       '{"provider":"email","providers":["email"]}', '{}', now(), now(), '', '', '', ''
where not exists (select 1 from auth.users where lower(email) = lower(trim(:'email')));

insert into auth.identities (provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
select u.id::text, u.id, jsonb_build_object('sub', u.id::text, 'email', u.email, 'email_verified', true), 'email', now(), now(), now()
from auth.users u
where lower(u.email) = lower(trim(:'email'))
  and not exists (select 1 from auth.identities i where i.user_id = u.id and i.provider = 'email');

insert into platform.staff (user_id, role)
select id, 'owner' from auth.users where lower(email) = lower(trim(:'email'))
on conflict (user_id) do update set role = 'owner';

select count(*) as staff_owner from platform.staff s join auth.users u on u.id = s.user_id
where lower(u.email) = lower(trim(:'email')) and s.role = 'owner';
commit;
