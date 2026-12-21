-- Passport issue date on staff profile (independent of uploaded passport file).
ALTER TABLE staff_profiles
  ADD COLUMN IF NOT EXISTS "passportIssueDate" date NULL;
