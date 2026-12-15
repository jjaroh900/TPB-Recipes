PRAGMA foreign_keys = ON;
CREATE TABLE recipes (
 id TEXT PRIMARY KEY, title TEXT NOT NULL, category TEXT NOT NULL,
 description TEXT NOT NULL DEFAULT '', servings INTEGER NOT NULL,
 prep INTEGER NOT NULL, cook INTEGER NOT NULL, ingredients TEXT NOT NULL,
 steps TEXT NOT NULL, author TEXT NOT NULL, editor TEXT NOT NULL,
 version INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL, updated_at TEXT NOT NULL,
 deleted INTEGER NOT NULL DEFAULT 0 CHECK(deleted IN (0,1))
);
CREATE TABLE recipe_versions (
 recipe_id TEXT NOT NULL REFERENCES recipes(id), version INTEGER NOT NULL,
 snapshot TEXT NOT NULL, editor TEXT NOT NULL, note TEXT NOT NULL, created_at TEXT NOT NULL,
 PRIMARY KEY (recipe_id,version)
);
CREATE TABLE comments (
 id TEXT PRIMARY KEY, recipe_id TEXT NOT NULL REFERENCES recipes(id),
 author TEXT NOT NULL, kind TEXT NOT NULL CHECK(kind IN ('suggestion','tested','general')),
 body TEXT NOT NULL, created_at TEXT NOT NULL
);
CREATE INDEX comments_recipe ON comments(recipe_id,created_at);
CREATE INDEX recipes_active ON recipes(deleted,updated_at);
-- Capture every revision in the same SQLite transaction as its change.
CREATE TRIGGER recipe_insert_version AFTER INSERT ON recipes BEGIN
 INSERT INTO recipe_versions VALUES (NEW.id,NEW.version,json_object('title',NEW.title,'category',NEW.category,'description',NEW.description,'servings',NEW.servings,'prep',NEW.prep,'cook',NEW.cook,'ingredients',json(NEW.ingredients),'steps',json(NEW.steps),'deleted',NEW.deleted),NEW.editor,'Created recipe',NEW.updated_at);
END;
CREATE TRIGGER recipe_update_version AFTER UPDATE ON recipes WHEN NEW.version > OLD.version BEGIN
 INSERT INTO recipe_versions VALUES (NEW.id,NEW.version,json_object('title',NEW.title,'category',NEW.category,'description',NEW.description,'servings',NEW.servings,'prep',NEW.prep,'cook',NEW.cook,'ingredients',json(NEW.ingredients),'steps',json(NEW.steps),'deleted',NEW.deleted),NEW.editor,CASE WHEN NEW.deleted=1 THEN 'Archived recipe' WHEN OLD.deleted=1 THEN 'Unarchived recipe' ELSE 'Updated recipe' END,NEW.updated_at);
END;
