-- ════════════════════════════════════════════════════════════════════
-- 0018 · App native: con il marchio della palestra o "DY DYNAMITE" con scelta della palestra
--
-- Apple (App Review Guidelines 4.2.6) accetta le app nate da un modello solo se:
--   - le pubblica chi fornisce i contenuti (la palestra, con il proprio account
--     sviluppatore): app "branded", una per palestra, legata al suo tenant;
--   - oppure sono un'unica app che ospita tutte le palestre e fa scegliere quella
--     giusta: app "picker" (DY DYNAMITE), non legata a un tenant.
-- Nell'app picker la palestra arriva con l'header X-Oasi-Tenant (slug) e solo le
-- palestre che hanno scelto di comparire nell'app (listed_in_app) sono raggiungibili.
-- ════════════════════════════════════════════════════════════════════
alter table platform.native_apps
  add column kind text not null default 'branded' check (kind in ('branded', 'picker')),
  alter column tenant_id drop not null,
  add constraint native_apps_kind_tenant check ((kind = 'branded' and tenant_id is not null) or (kind = 'picker' and tenant_id is null));

alter table platform.tenants
  add column listed_in_app boolean not null default false,   -- compare nell'app DY DYNAMITE
  add column city text;                                       -- aiuta a riconoscere la palestra nell'elenco

-- L'app DY DYNAMITE (un solo binario per tutte le palestre)
insert into platform.native_apps (tenant_id, platform, bundle_id, status, kind)
values (null, 'ios', 'it.dydynamite.app', 'draft', 'picker')
on conflict (bundle_id) do nothing;
