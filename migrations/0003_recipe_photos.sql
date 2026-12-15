-- Dish photos are private R2 objects. D1 tracks reservations, captions and cover order.
CREATE TABLE recipe_photos (
 id TEXT PRIMARY KEY, recipe_id TEXT NOT NULL REFERENCES recipes(id),
 author TEXT NOT NULL, caption TEXT NOT NULL DEFAULT '',
 bytes INTEGER NOT NULL CHECK(bytes BETWEEN 4 AND 750000),
 created_at TEXT NOT NULL, is_cover INTEGER NOT NULL DEFAULT 0 CHECK(is_cover IN(0,1)),
 state TEXT NOT NULL DEFAULT 'pending' CHECK(state IN('pending','ready'))
);
CREATE INDEX recipe_photos_recipe ON recipe_photos(recipe_id,state,is_cover,created_at);
CREATE TRIGGER recipe_photos_limit BEFORE INSERT ON recipe_photos BEGIN
 SELECT CASE WHEN (SELECT count(*) FROM recipe_photos WHERE recipe_id=NEW.recipe_id)>=5 THEN RAISE(ABORT,'photo_recipe_limit') END;
 SELECT CASE WHEN coalesce((SELECT sum(bytes) FROM recipe_photos),0)+NEW.bytes>1000000000 THEN RAISE(ABORT,'photo_storage_limit') END;
END;

-- App-level monthly budget, shared by all cookbook users (UTC).
CREATE TABLE photo_usage (
 month TEXT NOT NULL, kind TEXT NOT NULL CHECK(kind IN ('read','write')),
 used INTEGER NOT NULL CHECK(used>=0), PRIMARY KEY(month,kind)
);
