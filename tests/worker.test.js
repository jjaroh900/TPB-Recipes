import {test} from 'node:test';import assert from 'node:assert/strict';import worker from '../src/worker.js';import {makeDB} from './sqlite-adapter.js';
const key='test-key-not-used-in-production-1234';
const setup=()=>{const DB=makeDB(),env={DB,COOKBOOK_KEY:key,ASSETS:{fetch:async()=>new Response('hello')}};const call=async(path,method='GET',data,token=key,origin)=>{const r=await worker.fetch(new Request('https://test.example/'+path,{method,headers:{'x-cookbook-key':token,...(data?{'content-type':'application/json'}:{}),...(origin?{origin}:{})},...(data?{body:JSON.stringify(data)}:{})}),env);return {status:r.status,data:await r.json()}};return {call,DB,env}};
const sample={title:'Pancakes',category:'Breakfast',description:'Fluffy',servings:4,prep:5,cook:15,ingredients:[{amount:'1/2',unit:'cup',name:'flour'}],steps:['Mix','Cook'],author:'Justin'};
test('authorization and input validation',async()=>{const {call}=setup();assert.equal((await call('api/recipes','GET',undefined,'bad')).status,401);assert.equal((await call('api/recipes','POST',{...sample,title:''})).status,400);assert.equal((await call('api/recipes','POST',sample,key,'https://evil.example')).status,403);assert.equal((await call('api/recipes')).data.length,0);});
test('recipe lifecycle, revisions, conflict, comments, archive and restore',async()=>{const {call}=setup();let a=await call('api/recipes','POST',sample);assert.equal(a.status,201);const id=a.data.id,p='api/recipes/'+id;assert.equal(a.data.version,1);assert.equal((await call('api/recipes')).data.length,1);assert.equal((await call(p+'/history')).data[0].snapshot.ingredients[0].name,'flour');a=await call(p,'PUT',{...sample,title:'Better pancakes',author:'Friend',version:1});assert.equal(a.data.version,2);assert.equal((await call(p,'PUT',{...sample,version:1})).status,409);assert.equal((await call(p+'/comments','POST',{author:'Friend',kind:'tested',body:'Browned butter works!'})).status,201);assert.equal((await call(p)).data.comments.length,1);assert.equal((await call('api/recipes')).data[0].comment_count,1);a=await call(p+'/archive','POST',{version:2,deleted:1,author:'Justin'});assert.equal(a.data.deleted,1);assert.equal((await call(p+'/comments','POST',{author:'Friend',kind:'tested',body:'test'})).status,409);a=await call(p+'/restore','POST',{version:3,target:1,author:'Justin'});assert.equal(a.data.deleted,0);assert.equal(a.data.title,'Pancakes');assert.equal(a.data.version,4);assert.equal((await call(p)).data.comments.length,1);assert.equal((await call(p+'/history')).data.length,4);});
test('static security headers and missing secret',async()=>{const {env}=setup();const a=await worker.fetch(new Request('https://test.example/'),env);assert.equal(a.headers.get('x-robots-tag'),'noindex, nofollow');assert.match(a.headers.get('content-security-policy'),/script-src 'self'/);const b=await worker.fetch(new Request('https://test.example/api/recipes'),{...env,COOKBOOK_KEY:''});assert.equal(b.status,503)});

test('editable tags, deduplication, older clients and restoring versions',async()=>{const {call}=setup();let a=await call('api/recipes','POST',{...sample,tags:['Oven',' oven ','Weeknight']});assert.equal(a.status,201);assert.deepEqual(a.data.tags,['Oven','Weeknight']);const p='api/recipes/'+a.data.id;assert.equal((await call(p,'PUT',{...sample,tags:['x'.repeat(41)],version:1})).status,400);a=await call(p,'PUT',{...sample,version:1});assert.deepEqual(a.data.tags,['Oven','Weeknight']);a=await call(p,'PUT',{...sample,tags:['Stovetop','Custom tag'],version:2});assert.deepEqual(a.data.tags,['Stovetop','Custom tag']);assert.deepEqual((await call(p+'/history')).data[0].snapshot.tags,['Stovetop','Custom tag']);a=await call(p+'/restore','POST',{version:3,target:1,author:'Justin'});assert.deepEqual(a.data.tags,['Oven','Weeknight']);a=await call(p,'PUT',{...sample,tags:[],version:4});assert.deepEqual(a.data.tags,[]);assert.deepEqual((await call('api/recipes')).data[0].tags,[]);});


test('scan two pages into an unpublished draft, retry a timeout safely',async()=>{
 const {call,env}=setup();const photo='data:image/jpeg;base64,/9j/AAAA';
 let scans=0;
 env.AI={run:async(_model,options)=>{
  assert.equal(options.messages[0].content.length,3);
  assert.equal(options.messages[0].content[1].image_url.url,photo);
  scans++;
  if(scans===1)throw Error('timeout');
  return {choices:[{message:{content:JSON.stringify({title:'Test pancakes',category:'Breakfast',ingredients:['1 cup flour'],steps:['Mix.','Cook.'],warnings:[]})}}]};
 }};
 const first=await call('api/scan-recipe','POST',{images:[photo,photo]});
 assert.equal(first.status,504);
 const result=await call('api/scan-recipe','POST',{images:[photo,photo]});
 assert.equal(result.status,200);
 assert.equal(result.data.recipe.title,'Test pancakes');
 assert.equal(result.data.recipe.steps.length,2);
 assert.deepEqual(result.data.duplicates,[]);
 assert.equal((await call('api/recipes')).data.length,0);
 assert.equal((await call('api/scan-recipe','POST',{images:[photo]},'bad')).status,401);
 assert.equal(scans,2);
});
