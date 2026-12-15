export class PhotoError extends Error{constructor(status,message){super(message);this.status=status;}}
const fail=(status,message)=>{throw new PhotoError(status,message)};
export function decodeJPEG(value){
 if(typeof value!=='string'||value.length>1000023||!/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]*={0,2}$/.test(value))fail(400,'Choose a JPEG photo under 750 KB after compression.');
 let data;try{data=Uint8Array.from(atob(value.slice(23)),c=>c.charCodeAt(0))}catch{fail(400,'Invalid photo data.')}
 if(data.length<4||data.length>750000||data[0]!==255||data[1]!==216||data[2]!==255||data[data.length-2]!==255||data[data.length-1]!==217)fail(400,'The image is not a valid JPEG or exceeds 750 KB.');
 return data;
}
const textField=(v,max,required=false)=>{if(typeof v!=='string'||v.trim().length>max||(required&&!v.trim()))fail(400,'Check your name and caption.');return v.trim();};
export const PHOTO_LIMITS=Object.freeze({read:50000,write:5000});
export async function reservePhotoOperation(db,kind,amount=1,month=new Date().toISOString().slice(0,7)){
 const limit=PHOTO_LIMITS[kind];
 if(!limit||!Number.isInteger(amount)||amount<1||amount>limit)fail(400,'Invalid photo budget request.');
 const result=await db.prepare('INSERT INTO photo_usage(month,kind,used) VALUES(?,?,?) ON CONFLICT(month,kind) DO UPDATE SET used=photo_usage.used+excluded.used WHERE photo_usage.used+excluded.used<=?').bind(month,kind,amount,limit).run();
 if(!result.meta.changes)fail(429,'The monthly photo '+kind+' safety limit has been reached. Try next month. Other cookbook features still work.');
}
export async function photos(req,env,p,readBody){
 const db=env.DB,bucket=env.PHOTOS,recipe=p[2],id=p[4],method=req.method;
 if(!bucket)fail(503,'Photo hosting is not configured yet.');
 const q=(sql,...args)=>db.prepare(sql).bind(...args);
 const r=await q('SELECT id,deleted FROM recipes WHERE id=?',recipe).first();
 if(!r)fail(404,'Recipe not found.');
 const key=photo=>'recipes/'+recipe+'/'+photo+'.jpg';
 const list=async()=> (await q("SELECT id,author,caption,created_at,is_cover FROM recipe_photos WHERE recipe_id=? AND state='ready' ORDER BY is_cover DESC,created_at,id",recipe).all()).results;
 const json=(value,status=200)=>new Response(JSON.stringify(value),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff','x-robots-tag':'noindex, nofollow','referrer-policy':'no-referrer'}});
 if(!id&&method==='GET')return json(await list());
 if(id&&method==='GET'){
  const row=await q("SELECT id FROM recipe_photos WHERE recipe_id=? AND id=? AND state='ready'",recipe,id).first();
  if(!row)fail(404,'Photo not found.');
  await reservePhotoOperation(db,'read');
  const object=await bucket.get(key(id));if(!object)fail(404,'Photo not found.');
  return new Response(object.body,{headers:{'content-type':'image/jpeg','cache-control':'private, no-store','x-content-type-options':'nosniff','x-robots-tag':'noindex, nofollow','referrer-policy':'no-referrer','content-disposition':'inline','cross-origin-resource-policy':'same-origin'}});
 }
 if(method!=='POST')fail(405,'Method not allowed.');
 if(r.deleted)fail(409,'Unarchive the recipe before changing photos.');
 if(!id){
  const b=await readBody(req,1050000),author=textField(b?.author,60,true),caption=textField(b?.caption??'',160),image=decodeJPEG(b?.image),photo=crypto.randomUUID();
  await reservePhotoOperation(db,'write',2); // reserve put and possible cleanup before storage operations
  try{await q('INSERT INTO recipe_photos(id,recipe_id,author,caption,bytes,created_at) VALUES(?,?,?,?,?,?)',photo,recipe,author,caption,image.length,new Date().toISOString()).run();}
  catch(e){if(String(e).includes('photo_recipe_limit'))fail(409,'This recipe already has five photos.');if(String(e).includes('photo_storage_limit'))fail(409,'The cookbook photo storage limit has been reached.');throw e;}
  try{await bucket.put(key(photo),image,{httpMetadata:{contentType:'image/jpeg'}});await q("UPDATE recipe_photos SET state='ready' WHERE id=?",photo).run();}
  catch(e){try{await bucket.delete(key(photo));await q("DELETE FROM recipe_photos WHERE id=?",photo).run();}catch{}fail(502,'Photo upload failed. Try again.');}
  return json(await list(),201);
 }
 const b=await readBody(req),row=await q("SELECT id FROM recipe_photos WHERE recipe_id=? AND id=? AND state='ready'",recipe,id).first();if(!row)fail(404,'Photo not found.');
 if(b?.action==='cover'){await q("UPDATE recipe_photos SET is_cover=CASE WHEN id=? THEN 1 ELSE 0 END WHERE recipe_id=? AND state='ready'",id,recipe).run();return json(await list());}
 if(b?.action==='remove'){await reservePhotoOperation(db,'write');try{await bucket.delete(key(id));}catch{fail(502,'Could not remove the photo. Try again.');}await q('DELETE FROM recipe_photos WHERE recipe_id=? AND id=?',recipe,id).run();return json(await list());}
 fail(400,'Choose a valid photo action.');
}
