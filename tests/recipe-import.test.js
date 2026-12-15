import test from 'node:test';
import assert from 'node:assert/strict';
import {extractRecipe, ingredient, recipeURL, importRecipe, importWithBrowser} from '../src/recipe-import.js';
const sample={"@context":"https://schema.org","@graph":[{"@type":"Recipe",name:"Test &amp; Cake",recipeIngredient:["1 1/2 cups flour","2 eggs","½ tsp salt","1–2 cloves garlic"],recipeInstructions:[{"@type":"HowToSection",itemListElement:[{"@type":"HowToStep",text:"Preheat oven."},{"@type":"HowToStep",text:"Bake."}]}],recipeYield:"8 servings",prepTime:"PT15M",cookTime:"PT1H5M",recipeCategory:"Dessert",nutrition:{calories:"200 calories"}}]};
const html='<script type="application/ld+json">'+JSON.stringify(sample)+'</script>';
test('extract JSON-LD graph and nested sections into the editor shape',()=>{
 const {recipe,sourceURL}=extractRecipe(html,'https://www.allrecipes.com/recipe/1/?utm_source=test');
 assert.equal(recipe.title,'Test & Cake');
 assert.deepEqual(recipe.ingredients[0],{amount:'1 1/2',unit:'cups',name:'flour'});
 assert.deepEqual(recipe.ingredients[2],{amount:'½',unit:'tsp',name:'salt'});
 assert.deepEqual(recipe.ingredients[3],{amount:'',unit:'',name:'1–2 cloves garlic'});
 assert.equal(recipe.steps.length,2);
 assert.equal(recipe.servings,8);
 assert.equal(recipe.prep,15);
 assert.equal(recipe.cook,65);
 assert.equal(recipe.category,'Desserts');
 assert.ok(recipe.tags.includes('Oven'));
 assert.ok(recipe.description.includes('200 calories'));
 assert.equal(sourceURL,'https://www.allrecipes.com/recipe/1/');
});
test('reject nonrecipe pages and unsafe hosts',()=>{
 assert.throws(()=>extractRecipe('<html>not a recipe</html>','https://www.allrecipes.com/'),/No complete recipe/);
 for(const url of ['https://127.0.0.1/','https://allrecipes.com.evil.test/','http://www.allrecipes.com/','https://user@www.allrecipes.com/'])assert.throws(()=>recipeURL(url));
});
test('reject unsafe redirect without fetching target',async()=>{
 let calls=0;
 await assert.rejects(()=>importRecipe('https://www.allrecipes.com/recipe/1',async()=>{calls++;return new Response(null,{status:302,headers:{location:'https://127.0.0.1/'}})}),/not supported/);
 assert.equal(calls,1);
});
test('follow a supported redirect and return preview',async()=>{
 let calls=0;
 const result=await importRecipe('https://allrecipes.com/recipe/1',async()=>++calls===1?new Response(null,{status:301,headers:{location:'https://www.allrecipes.com/recipe/1'}}):new Response(html,{headers:{'content-type':'text/html'}}));
 assert.equal(calls,2);
 assert.equal(result.recipe.title,'Test & Cake');
});

test('Food Network browser fallback on 403, restricted to recipe navigation',async()=>{
 const denied=async()=>new Response(null,{status:403});
 let calls=0;
 const browser={quickAction:async(action,opts)=>{
  calls++;assert.equal(action,'content');assert.equal(opts.setJavaScriptEnabled,false);
  assert.deepEqual(opts.allowResourceTypes,['document']);
  const allow=new RegExp(opts.allowRequestPattern[0]);
  assert.ok(allow.test('https://www.foodnetwork.com/recipes/test'));
  assert.ok(!allow.test('https://www.foodnetwork.com.evil.test/recipes/test'));
  assert.ok(!allow.test('https://127.0.0.1/recipes/test'));
  return Response.json({success:true,result:html,meta:{status:200,finalUrl:'https://www.foodnetwork.com/recipes/test'}});
 }};
 const result=await importWithBrowser('https://www.foodnetwork.com/recipes/test',browser,denied);
 assert.equal(result.recipe.title,'Test & Cake');assert.equal(calls,1);
 await assert.rejects(()=>importWithBrowser('https://www.allrecipes.com/recipe/test',browser,denied),/403/);
 await assert.rejects(()=>importWithBrowser('https://www.foodnetwork.com/recipes/test',browser,async()=>new Response(null,{status:429})),/429/);
 assert.equal(calls,1);
});
