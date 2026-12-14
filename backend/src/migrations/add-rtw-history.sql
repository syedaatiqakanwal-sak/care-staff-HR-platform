-- RTW history: archived right-to-work checks (current RTW stays on staff_profiles).
CREATE TABLE IF NOT EXISTS rtw_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "staffId" uuid NOT NULL REFERENCES staff_profiles(id) ON DELETE CASCADE,
  source varchar(32) NOT NULL DEFAULT 'archive',
  "isUkNational" boolean NULL,
  "isEeaNational" boolean NULL,
  "visaType" varchar(100) NULL,
  "visaOrBrpNumber" varchar(100) NULL,
  "shareCode" varchar(64) NULL,
  "visaExpiryDate" date NULL,
  "shareCodeGeneratedDate" date NULL,
  "rightToWorkCheckCompleted" boolean NOT NULL DEFAULT false,
  "rightToWorkCheckDate" date NULL,
  "rightToWorkCheckExpiryDate" date NULL,
  "shareCodeDocumentId" uuid NULL,
  "rightToWorkDocumentId" uuid NULL,
  "archivedAt" timestamptz NOT NULL DEFAULT NOW(),
  "createdAt" timestamptz NOT NULL DEFAULT NOW(),
  "updatedAt" timestamptz NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_rtw_history_staff_id ON rtw_history ("staffId");
CREATE INDEX IF NOT EXISTS idx_rtw_history_archived_at ON rtw_history ("archivedAt" DESC);
