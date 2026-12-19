import test from 'node:test';
import assert from 'node:assert/strict';
import {parseScan,scanRecipe,MODEL} from '../src/recipe-scan.js';
const fixture={title:'Test Pancakes',category:'Breakfast',description:'',servings:4,prep:5,cook:10,ingredients:['1 1/2 cups flour','2 eggs'],steps:['Whisk.','Cook on a skillet.'],tags:['Stovetop','Unknown'],warnings:[]};
const response=v=>({choices:[{message:{content:JSON.stringify(v)}}]});
test('extract structured scan and preserve mixed fractions',()=>{
 const {recipe,warnings}=parseScan(response(fixture));assert.equal(recipe.title,'Test Pancakes');
 assert.deepEqual(recipe.ingredients[0],{amount:'1 1/2',unit:'cups',name:'flour'});
 assert.deepEqual(recipe.tags,['Stovetop']);assert.equal(recipe.prep,5);assert.equal(warnings.length,1);
});
test('missing times and quantities are not guessed without review warnings',()=>{
 const {recipe,warnings}=parseScan(response({...fixture,servings:null,prep:null,cook:null,ingredients:['[unclear] flour']}));
 assert.equal(recipe.prep,0);assert.ok(warnings.some(w=>w.includes('Servings')));assert.ok(recipe.ingredients[0].name.includes('[unclear]'));
});
test('reject nonrecipe and invalid output',()=>{
 assert.throws(()=>parseScan(response({title:'',ingredients:[],steps:[]})),/No recipe/);
 assert.throws(()=>parseScan({response:'not json'}),/incomplete recipe data/);
});
test('scan uses only bounded local image data and sends pages together',async()=>{
 let calls=0;const ai={run:async(model,options)=>{calls++;assert.equal(model,MODEL);assert.equal(options.messages[0].content.length,3);assert.equal(options.chat_template_kwargs.enable_thinking,false);assert.equal(options.response_format.type,'json_object');assert.equal(options.max_completion_tokens,6000);return response(fixture)}};
 const photo='data:image/jpeg;base64,/9j/AAAA';
 const result=await scanRecipe(ai,[photo,photo]);assert.equal(result.recipe.title,'Test Pancakes');
 await assert.rejects(()=>scanRecipe(ai,['https://example.com/image.jpg']),/JPEG/);
 await assert.rejects(()=>scanRecipe(ai,[photo,photo,photo,photo]),/JPEG/);
 assert.equal(calls,1);
});
test('quota errors leave other import methods available',async()=>{
 await assert.rejects(()=>scanRecipe({run:async()=>{throw new Error('3036')}},['data:image/jpeg;base64,/9j/AAAA']),e=>e.status===429);
});


test('accepts the provider envelope and structured text responses',()=>{
 const wrapped={result:response(fixture)};
 assert.equal(parseScan(wrapped).recipe.title,'Test Pancakes');
 assert.equal(parseScan({choices:[{message:{content:[{type:'text',text:JSON.stringify(fixture)}]}}]}).recipe.title,'Test Pancakes');
});
test('truncated scans give a helpful retry message',()=>{
 assert.throws(()=>parseScan({choices:[{finish_reason:'length',message:{content:'{"title"'}}]}),/ran out of room/);
});
test('timeout and image errors are distinguished',async()=>{
 const photo='data:image/jpeg;base64,/9j/AAAA';
 await assert.rejects(()=>scanRecipe({run:async()=>{throw Error('upstream timeout')}},[photo]),e=>e.status===504);
 await assert.rejects(()=>scanRecipe({run:async()=>{throw Error('invalid image')}},[photo]),e=>e.status===422);
});
