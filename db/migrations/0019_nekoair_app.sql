-- ════════════════════════════════════════════════════════════════════
-- 0019 · L'app con la scelta della palestra si chiama NekoAir
-- (introdotta dalla 0018 con il nome provvisorio "DY DYNAMITE")
-- ════════════════════════════════════════════════════════════════════
update platform.native_apps set bundle_id = 'it.nekoair.app' where bundle_id = 'it.dydynamite.app' and kind = 'picker';
insert into platform.native_apps (tenant_id, platform, bundle_id, status, kind)
values (null, 'ios', 'it.nekoair.app', 'draft', 'picker')
on conflict (bundle_id) do nothing;
