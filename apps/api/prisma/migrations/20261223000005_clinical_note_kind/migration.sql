ALTER TABLE clinical_notes ADD COLUMN kind TEXT NOT NULL DEFAULT 'note';
ALTER TABLE clinical_notes ADD CONSTRAINT clinical_note_kind CHECK (kind IN ('note', 'diagnosis'));
