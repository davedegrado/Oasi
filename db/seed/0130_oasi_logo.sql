-- Logo di Oasi Metropolitana nella versione collegata all'API (file della Web App: public/images/logo-oasi.webp)
begin;
update platform.branding set logo_path = '/images/logo-oasi.webp'
where tenant_id = (select id from platform.tenants where slug = 'oasi-metropolitana') and logo_path is null;
commit;
