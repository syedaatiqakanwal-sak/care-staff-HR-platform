-- Care Certificate naming corrections (REVIEW BEFORE RUNNING)
-- Table: courses   Columns: title (varchar), "subModules" (text, TypeORM simple-array = comma-separated)
-- Course id: 5d20b65d-41aa-42e5-ae95-891f882dfd19 (currently titled 'Standard 1 - 15')
--
-- NOTE 1: "subModules" is a comma-separated simple-array, so a module name must NOT contain a comma.
--         The new Standard 9 name ("Awareness of Mental Health, Dementia and Learning Disabilities")
--         contains a comma and would be split into separate list items if stored here. Standard 9 is
--         therefore NOT updated in SQL; the frontend display mapping in
--         src/components/CoursesPage.tsx shows the corrected name. (Storing it properly needs the
--         column changing to jsonb/text[] - a separate change.)
-- NOTE 2: training_records."courseName" / "subModule" store these names as plain text. Existing rows
--         keep the old wording unless you also run the optional section at the bottom.

BEGIN;

-- 1) Course title
UPDATE courses
SET title = 'Care Certificate (Standards 1–15)',
    "updatedAt" = now()
WHERE id = '5d20b65d-41aa-42e5-ae95-891f882dfd19'
  AND title = 'Standard 1 - 15';

-- 2) Module names: Standard 4 and Standard 12 (exact element match, other modules untouched)
UPDATE courses
SET "subModules" = array_to_string(
      array_replace(
        array_replace(
          string_to_array("subModules", ','),
          'Standard 4 - Equality of Diversity', 'Standard 4 - Equality and Diversity'),
        'Standard 12 - Basics Life Support', 'Standard 12 - Basic Life Support'),
      ','),
    "updatedAt" = now()
WHERE id = '5d20b65d-41aa-42e5-ae95-891f882dfd19';

-- Check before committing:
SELECT id, title, "subModules" FROM courses WHERE id = '5d20b65d-41aa-42e5-ae95-891f882dfd19';

-- Replace ROLLBACK with COMMIT once the row above looks right.
ROLLBACK;

-- ---------------------------------------------------------------------------
-- OPTIONAL (only if you also want existing staff training records to show the new wording).
-- ---------------------------------------------------------------------------
-- BEGIN;
-- UPDATE training_records SET "courseName" = 'Standard 4 - Equality and Diversity'
--   WHERE "courseName" = 'Standard 4 - Equality of Diversity';
-- UPDATE training_records SET "courseName" = 'Standard 12 - Basic Life Support'
--   WHERE "courseName" = 'Standard 12 - Basics Life Support';
-- UPDATE training_records SET "subModule" = 'Standard 4 - Equality and Diversity'
--   WHERE "subModule" = 'Standard 4 - Equality of Diversity';
-- UPDATE training_records SET "subModule" = 'Standard 12 - Basic Life Support'
--   WHERE "subModule" = 'Standard 12 - Basics Life Support';
-- COMMIT;
