-- Positionsnamen müssen nicht eindeutig sein (z. B. mehrere Verbindlichkeiten „Kreditkarte“).
alter table positions drop constraint if exists positions_user_id_name_key;
