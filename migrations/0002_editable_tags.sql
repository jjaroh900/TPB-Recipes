-- Add free-form tags, separate from meal categories.
ALTER TABLE recipes ADD COLUMN tags TEXT NOT NULL DEFAULT '[]' CHECK(json_valid(tags) AND json_type(tags)='array');
DROP TRIGGER recipe_insert_version;
DROP TRIGGER recipe_update_version;
CREATE TRIGGER recipe_insert_version AFTER INSERT ON recipes BEGIN
 INSERT INTO recipe_versions VALUES (NEW.id,NEW.version,json_object('title',NEW.title,'category',NEW.category,'description',NEW.description,'servings',NEW.servings,'prep',NEW.prep,'cook',NEW.cook,'ingredients',json(NEW.ingredients),'steps',json(NEW.steps),'tags',json(NEW.tags),'deleted',NEW.deleted),NEW.editor,'Created recipe',NEW.updated_at);
END;
CREATE TRIGGER recipe_update_version AFTER UPDATE ON recipes WHEN NEW.version > OLD.version BEGIN
 INSERT INTO recipe_versions VALUES (NEW.id,NEW.version,json_object('title',NEW.title,'category',NEW.category,'description',NEW.description,'servings',NEW.servings,'prep',NEW.prep,'cook',NEW.cook,'ingredients',json(NEW.ingredients),'steps',json(NEW.steps),'tags',json(NEW.tags),'deleted',NEW.deleted),NEW.editor,CASE WHEN NEW.deleted=1 THEN 'Archived recipe' WHEN OLD.deleted=1 THEN 'Unarchived recipe' ELSE 'Updated recipe' END,NEW.updated_at);
END;

-- Seed conservative cooking-method tags using instructions, never recipe names.
-- Do not treat a Dutch oven as an oven or guess the type of an ambiguous appliance.
WITH methods AS (
 SELECT id,
 CASE WHEN lower(steps) LIKE '%bake%' OR lower(replace(lower(steps),'dutch oven','pot')) LIKE '%preheat%oven%' THEN 1 ELSE 0 END AS oven,
 CASE WHEN lower(steps) LIKE '%skillet%' OR lower(steps) LIKE '%saucepan%' OR lower(steps) LIKE '%sauté%' OR lower(steps) LIKE '%saute%' OR lower(steps) LIKE '%bring%boil%' OR lower(steps) LIKE '%simmer%' OR lower(steps) LIKE '%roux%' OR lower(steps) LIKE '%brown the butter%' THEN 1 ELSE 0 END AS stove
 FROM recipes WHERE deleted=0 AND tags='[]'
)
UPDATE recipes
SET tags=(SELECT CASE WHEN oven=1 AND stove=1 THEN json_array('Oven','Stovetop') WHEN oven=1 THEN json_array('Oven') ELSE json_array('Stovetop') END FROM methods WHERE methods.id=recipes.id),
 version=version+1, editor='TPB Recipes', updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now')
WHERE id IN (SELECT id FROM methods WHERE oven=1 OR stove=1);
