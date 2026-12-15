-- 0021 · Accettazione di termini di servizio e informativa privacy di NekoAir
-- Un utente accetta una versione precisa di ciascun documento; quando la versione cambia
-- (configurazione dell'API Legal:TermsVersion / Legal:PrivacyVersion) l'app la chiede di nuovo.
-- Vale per l'account, in tutte le palestre (i documenti sono della piattaforma).

begin;

create table if not exists platform.legal_acceptances (
  user_id     uuid not null,                         -- auth.users.id
  document    text not null check (document in ('terms', 'privacy')),
  version     text not null check (char_length(version) between 1 and 40),
  accepted_at timestamptz not null default now(),
  user_agent  text,
  primary key (user_id, document, version)
);

grant select, insert on platform.legal_acceptances to oasi_api;

commit;
