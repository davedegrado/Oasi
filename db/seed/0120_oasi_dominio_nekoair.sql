-- Dominio di Oasi Metropolitana sulla piattaforma: oasimetropolitana.nekoair.com
-- Diventa il dominio principale (link nelle email e nelle notifiche); gli altri restano validi.
-- Si applica una volta sola (workflow "Database di prova", opzione dati dimostrativi/configurazione).
begin;

update platform.domains set is_primary = false
where tenant_id = (select id from platform.tenants where slug = 'oasi-metropolitana');

insert into platform.domains (tenant_id, hostname, kind, is_primary, verification_status, ssl_status)
select id, 'oasimetropolitana.nekoair.com', 'platform_subdomain', true, 'verified', 'active'
from platform.tenants where slug = 'oasi-metropolitana'
on conflict (hostname) do update set is_primary = true;

commit;
