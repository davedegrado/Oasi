-- 0020 · Documenti verificati dalla segreteria
--
-- Impostazione della palestra documents.mode:
--   'upload'      (predefinita) atleti e genitori caricano i file, la segreteria li verifica;
--   'admin_check' nessun caricamento: la segreteria segna ogni documento "in regola" scrivendo lei la scadenza.
-- Una verifica della segreteria è una versione del documento senza file (signature_method = 'admin_check'),
-- approvata, con la sua scadenza: storico, scadenze, promemoria e documenti mancanti restano gli stessi.

begin;

alter table app.documents drop constraint if exists documents_signature_method_check;
alter table app.documents add constraint documents_signature_method_check
  check (signature_method in ('upload_signed', 'admin_check'));

alter table app.documents drop constraint if exists documents_file_or_deleted;
alter table app.documents add constraint documents_file_or_deleted
  check (file_path is not null or file_deleted_at is not null or signature_method = 'admin_check');

alter table app.document_events drop constraint if exists document_events_action_check;
alter table app.document_events add constraint document_events_action_check
  check (action in ('uploaded', 'approved', 'rejected', 'replacement_requested', 'replaced', 'viewed', 'downloaded',
                    'expiry_corrected', 'file_deleted', 'checked', 'unchecked'));

commit;
