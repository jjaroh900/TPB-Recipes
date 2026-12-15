import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
export function makeDB(filename=':memory:'){
 const db=new DatabaseSync(filename);
 db.exec('PRAGMA foreign_keys=ON');
 if(!db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='recipes'").get())db.exec(readFileSync(new URL('../migrations/0001_initial.sql',import.meta.url),'utf8'));
 if(!db.prepare('PRAGMA table_info(recipes)').all().some(c=>c.name==='tags'))db.exec(readFileSync(new URL('../migrations/0002_editable_tags.sql',import.meta.url),'utf8'));
 if(!db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='recipe_photos'").get())db.exec(readFileSync(new URL('../migrations/0003_recipe_photos.sql',import.meta.url),'utf8'));
 return {db,prepare(sql){const stmt=db.prepare(sql);const wrap=args=>({bind(...a){return wrap(a)},async first(){return stmt.get(...args)||null},async all(){return {results:stmt.all(...args)}},async run(){return {meta:{changes:Number(stmt.run(...args).changes)}}}});return wrap([])}};
}
