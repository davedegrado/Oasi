-- Account di prova su Supabase Auth per i profili dimostrativi (SOLO database di prova).
-- Collega a ogni profilo dimostrativo con un ruolo (app.memberships) un utente di Supabase Auth
-- con lo stesso identificativo, così si può entrare nella versione "ufficiale" come atleta,
-- insegnante o segreteria. Email inventate (…@<palestra>.demo): nessun indirizzo reale.
-- Si può rilanciare: aggiorna la password e non duplica nulla.
--   psql "$DATABASE_URL" -v pw="$DEMO_PASSWORD" -f db/deploy/demo-accounts.sql
\set ON_ERROR_STOP on
begin;
-- pgcrypto: su Supabase sta nello schema "extensions"
set local search_path = public, extensions;

create temporary table demo_accounts on commit drop as
select ms.user_id as id,
       lower(translate(m.first_name || '.' || m.last_name, ' ’''àèéìòù', '---aeeiou')) || '@' || t.slug || '.demo' as email
from app.memberships ms
join app.members m on m.tenant_id = ms.tenant_id and m.id = ms.member_id
join platform.tenants t on t.id = ms.tenant_id
where m.is_demo and ms.status = 'active';

insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
                        raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
                        confirmation_token, recovery_token, email_change, email_change_token_new)
select '00000000-0000-0000-0000-000000000000', a.id, 'authenticated', 'authenticated', a.email,
       crypt(:'pw', gen_salt('bf')), now(),
       '{"provider":"email","providers":["email"]}', '{"demo":true}', now(), now(), '', '', '', ''
from demo_accounts a
on conflict (id) do update set email = excluded.email, encrypted_password = excluded.encrypted_password,
                               email_confirmed_at = coalesce(auth.users.email_confirmed_at, now()), updated_at = now();

insert into auth.identities (provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
select a.id::text, a.id, jsonb_build_object('sub', a.id::text, 'email', a.email, 'email_verified', true), 'email', now(), now(), now()
from demo_accounts a
on conflict (provider_id, provider) do update set identity_data = excluded.identity_data, updated_at = now();

select t.display_name as palestra, a.email as accesso, array_to_string(ms.roles, ', ') as ruoli
from demo_accounts a
join app.memberships ms on ms.user_id = a.id
join platform.tenants t on t.id = ms.tenant_id
order by 1, 3, 2;
commit;
