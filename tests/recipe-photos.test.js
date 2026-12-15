import test from 'node:test';
import assert from 'node:assert/strict';
import {decodeJPEG,photos,reservePhotoOperation,PHOTO_LIMITS} from '../src/recipe-photos.js';
import {makeDB} from './sqlite-adapter.js';
const jpg=Uint8Array.from([255,216,255,224,0,2,255,217]);
const image='data:image/jpeg;base64,'+Buffer.from(jpg).toString('base64');
test('reject non-JPEG uploads and preserve JPEG bytes',()=>{
 assert.deepEqual(decodeJPEG(image),jpg);
 for(const invalid of ['data:image/png;base64,AAAA','data:image/jpeg;base64,/9j/AAAA','https://example.com/a.jpg'])assert.throws(()=>decodeJPEG(invalid));
});
test('upload and manage photos in a private bucket with five-photo limit',async()=>{
 const DB=makeDB();
 DB.db.prepare("INSERT INTO recipes(id,title,category,description,servings,prep,cook,ingredients,steps,author,editor,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)").run('r1','Cake','Desserts','',4,0,0,'[]','[]','A','A','2026-12-15','2026-12-15');
 const objects=new Map(),PHOTOS={put:async(k,v)=>objects.set(k,v),get:async(k)=>objects.has(k)?{body:objects.get(k)}:null,delete:async(k)=>objects.delete(k)};
 const env={DB,PHOTOS},path=['api','recipes','r1','photos'];
 const request=(method='GET')=>({method});
 const upload=()=>photos(request('POST'),env,path,async()=>({author:'A',image,caption:'Test'}));
 for(let i=0;i<5;i++)assert.equal((await upload()).status,201);
 await assert.rejects(upload,e=>e.status===409);
 let list=await (await photos(request(),env,path)).json();
 assert.equal(list.length,5);
 const id=list[4].id;
 list=await (await photos(request('POST'),env,[...path,id],async()=>({action:'cover'}))).json();
 assert.equal(list[0].id,id);
 const result=await photos(request(),env,[...path,id]);assert.equal(result.headers.get('content-type'),'image/jpeg');assert.deepEqual(new Uint8Array(await result.arrayBuffer()),jpg);
 list=await (await photos(request('POST'),env,[...path,id],async()=>({action:'remove'}))).json();assert.equal(list.length,4);assert.equal(objects.size,4);
 await assert.rejects(()=>photos(request(),env,[...path,id]),e=>e.status===404);
});

test('monthly quotas fail closed and reset independently for each UTC month',async()=>{
 const DB=makeDB();
 await reservePhotoOperation(DB,'read',PHOTO_LIMITS.read,'2026-12');
 await assert.rejects(()=>reservePhotoOperation(DB,'read',1,'2026-12'),e=>e.status===429);
 await reservePhotoOperation(DB,'write',PHOTO_LIMITS.write-1,'2026-12');
 await assert.rejects(()=>reservePhotoOperation(DB,'write',2,'2026-12'),e=>e.status===429);
 await reservePhotoOperation(DB,'write',1,'2026-12');
 await reservePhotoOperation(DB,'read',1,'2027-01');
});
