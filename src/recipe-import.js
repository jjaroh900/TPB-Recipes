// Import only public recipe pages from reviewed hosts; never forward cookbook credentials.
const hosts=new Set(('allrecipes.com foodnetwork.com eatingwell.com simplyrecipes.com seriouseats.com budgetbytes.com spendwithpennies.com sallysbakingaddiction.com recipetineats.com skinnytaste.com damndelicious.net thekitchn.com tasteofhome.com delish.com bonappetit.com epicurious.com food.com cookingclassy.com natashaskitchen.com onceuponachef.com thepioneerwoman.com ambitiouskitchen.com halfbakedharvest.com minimalistbaker.com loveandlemons.com bbcgoodfood.com goodfood.com marthastewart.com thespruceeats.com pressurecookrecipes.com pressurecookingtoday.com therecipecritic.com tastesbetterfromscratch.com preppykitchen.com kingarthurbaking.com twopeasandtheirpod.com momontimeout.com gimmeSomeOven.com pinchofyum.com cafedelites.com wellplated.com lecremedelacrumb.com sugarspunrun.com joyfoodsunshine.com cookieandkate.com myrecipes.com averiecooks.com thechunkychef.com dinneratthezoo.com simplyhappyfoodie.com sixsistersstuff.com thecountrycook.net littlesunnykitchen.com').toLowerCase().split(' '));
export class ImportError extends Error { constructor(message,status=422){super(message);this.status=status;} }
export function recipeURL(raw,base){
 let u;try{u=new URL(raw,base)}catch{throw new ImportError('Enter a complete recipe website URL.',400)}
 if(u.protocol!=='https:'||u.username||u.password||u.port||!hosts.has(u.hostname.replace(/^www\./,'')))throw new ImportError('This website is not supported yet. Try a public HTTPS recipe link from Allrecipes, Food Network, Sally’s Baking Addiction, RecipeTin Eats, or another supported recipe site.',400);
 u.hash='';return u;
}
function clean(value){
 if(typeof value!=='string')return '';
 const named={amp:'&',lt:'<',gt:'>',quot:'"',apos:"'",nbsp:' ',frac12:'½',frac14:'¼',frac34:'¾',ndash:'–',mdash:'—',rsquo:'’',lsquo:'‘',rdquo:'”',ldquo:'“'};
 return value.replace(/<[^>]*>/g,' ').replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi,(m,k)=>{if(k[0]!=='#')return named[k.toLowerCase()]??m;const n=k[1].toLowerCase()==='x'?parseInt(k.slice(2),16):Number(k.slice(1));return n>0&&n<=0x10ffff?String.fromCodePoint(n):m}).replace(/\s+/g,' ').trim();
}
const array=v=>Array.isArray(v)?v:v==null?[]:[v];
function findRecipes(v,out=[]){
 if(Array.isArray(v)){for(const x of v)findRecipes(x,out)}
 else if(v&&typeof v==='object'){if(array(v['@type']).some(t=>typeof t==='string'&&/(^|[/:])Recipe$/.test(t)))out.push(v);for(const x of Object.values(v))if(x&&typeof x==='object')findRecipes(x,out)}
 return out;
}
function steps(v){
 if(typeof v==='string')return v.split(/\r?\n+/).map(clean).filter(Boolean);
 if(Array.isArray(v))return v.flatMap(steps);
 if(v&&typeof v==='object')return v.itemListElement?steps(v.itemListElement):v.text?steps(v.text):[];
 return [];
}
export function ingredient(line){
 const s=clean(line);const q=s.match(/^(\d+\s+\d+\/\d+|\d+\/\d+|\d*\s*[¼½¾⅓⅔⅛⅜⅝⅞]|\d+(?:\.\d+)?)(?=\s|[a-zA-Z])\s*/);
 if(!q||/^(?:[-–—]|to\b)/i.test(s.slice(q[0].length)))return {amount:'',unit:'',name:s};
 const rest=s.slice(q[0].length).trim();const unit=rest.match(/^(tablespoons?|tbsp\.?|teaspoons?|tsp\.?|cups?|ounces?|oz\.?|pounds?|lbs?\.?|grams?|g|kilograms?|kg|milliliters?|ml|liters?|l|pinch(?:es)?|cloves?|sticks?|quarts?|pints?|gallons?)(?=\s|$)\s*/i);
 const name=unit?rest.slice(unit[0].length).trim():rest;
 return name?{amount:q[1].trim(),unit:unit?unit[1]:'',name}:{amount:'',unit:'',name:s};
}
function minutes(v){const m=typeof v==='string'&&v.match(/^P(?:(\d+)Y)?(?:(\d+)M)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+(?:\.\d+)?)S)?)?$/i);return m&&!Number(m[1])&&!Number(m[2])?Math.min(10080,Number(m[3]||0)*1440+Number(m[4]||0)*60+Number(m[5]||0)+Math.ceil(Number(m[6]||0)/60)):0;}
function category(v){const s=array(v).join(' ').toLowerCase();for(const [re,c] of [[/breakfast|brunch/,'Breakfast'],[/dessert|cookie|cake|sweet/,'Desserts'],[/drink|beverage|cocktail/,'Drinks'],[/appetizer|snack/,'Snacks'],[/side/,'Sides'],[/grill|barbecue/,'Grilling'],[/lunch/,'Lunch'],[/dinner|main|entree|entrée/,'Dinner']])if(re.test(s))return c;return 'Other';}
function tags(r,instructions){const s=[r.name,array(r.cookingMethod).join(' '),array(r.keywords).join(' '),...instructions].join(' ').toLowerCase();return [[/\binstant pot\b|\bpressure cook/,'Instant Pot'],[/\bslow cook|\bcrock[- ]?pot/,'Slow Cooker'],[/\bair fry/,'Air Fryer'],[/\bpreheat.*\boven\b|\bbake\b|\broast in the oven\b/,'Oven'],[/\bstovetop\b|\bskillet\b|\bsaucepan\b|\bbring to a boil\b/,'Stovetop'],[/\bgrill(?:ing)?\b/,'Grill'],[/\bsmoker\b/,'Smoker'],[/\bmicrowave\b/,'Microwave'],[/\bno[- ]cook\b/,'No Cook']].filter(([re])=>re.test(s)).map(([,t])=>t);}
function canonical(u){const url=new URL(u);for(const k of [...url.searchParams.keys()])if(/^utm_|^(fbclid|gclid|ref)$/i.test(k))url.searchParams.delete(k);url.hash='';return url.href;}
export function extractRecipe(html,source){
 const candidates=[];
 for(const match of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)){
  if(!/\btype\s*=\s*(?:"application\/ld\+json"|'application\/ld\+json'|application\/ld\+json(?=\s|$))/i.test(match[1]))continue;
  try{findRecipes(JSON.parse(match[2].trim()),candidates)}catch{}
 }
 const r=candidates.find(x=>clean(x.name)&&array(x.recipeIngredient).some(i=>clean(i))&&steps(x.recipeInstructions).length);
 if(!r)throw new ImportError('No complete recipe was found on that page. Open the actual recipe page, or enter it manually.');
 const warnings=[];const title=clean(r.name),ingredients=array(r.recipeIngredient).map(ingredient).filter(i=>i.name),instructions=steps(r.recipeInstructions);
 if(ingredients.length>100||instructions.length>100||ingredients.some(i=>i.name.length>250)||instructions.some(s=>s.length>2000)||title.length>120)throw new ImportError('This recipe exceeds the editor limits. Please enter it manually rather than losing ingredients or instructions.');
 const yieldValue=array(r.recipeYield).map(String).join(' ');const n=yieldValue.match(/\d+/);const servings=n?Math.max(1,Math.min(1000,Number(n[0])*(/\bdozen\b/i.test(yieldValue)?12:1))):4;
 if(!n||/\d+\s*[-–]\s*\d+/.test(yieldValue)||!/\bservings?\b/i.test(yieldValue))warnings.push('Check servings against the original yield'+(yieldValue?': '+yieldValue:'.'));
 const prep=minutes(r.prepTime),cook=minutes(r.cookTime),total=minutes(r.totalTime);if(!r.prepTime||!r.cookTime)warnings.push('Check prep and cook times; missing values are set to zero.');if(total>prep+cook)warnings.push('Original total time is '+total+' minutes, including '+(total-prep-cook)+' additional minutes (such as chilling or resting).');
 const nutrition=['calories','proteinContent','carbohydrateContent','fatContent','fiberContent','sugarContent','sodiumContent'].map(k=>[k,clean(r.nutrition?.[k])]).filter(([,v])=>v).map(([k,v])=>k.replace(/Content$/,'')+': '+v).join('; ');
 const sourceURL=canonical(source);const suffix='\n\nSource: '+sourceURL+(total>prep+cook?'\nTotal time: '+total+' minutes (includes inactive time).':'')+(nutrition?'\nNutrition (as published): '+nutrition:'');
 const description=clean(r.description).slice(0,Math.max(0,2000-suffix.length))+suffix;
 if(description.length>2000)throw new ImportError('The source URL or nutrition information is too long. Try a shorter recipe link.');
 return {recipe:{title,category:category(r.recipeCategory),description:description.trim(),servings,prep,cook,ingredients,steps:instructions,tags:tags(r,instructions)},sourceURL,warnings};
}
export async function importRecipe(raw,fetcher=fetch){
 if(typeof raw!=='string'||raw.length>1500)throw new ImportError('Enter a recipe URL under 1500 characters.',400);
 let u=recipeURL(raw.trim());const controller=new AbortController();const timer=setTimeout(()=>controller.abort(),12000);
 try{
  for(let i=0;i<5;i++){
   const res=await fetcher(u.href,{redirect:'manual',signal:controller.signal,headers:{Accept:'text/html,application/xhtml+xml','User-Agent':'Mozilla/5.0 (compatible; TPB-Recipes/1.0)','Accept-Language':'en-US,en;q=0.9'}});
   if([301,302,303,307,308].includes(res.status)){const loc=res.headers.get('location');await res.body?.cancel();if(!loc)throw new ImportError('The website returned an invalid redirect.');u=recipeURL(loc,u.href);continue;}
   if(!res.ok){await res.body?.cancel();throw new ImportError('The recipe website returned HTTP '+res.status+'. '+([401,403,429].includes(res.status)?'It may restrict automated imports. Open the original recipe or enter it manually.':'Try again or check the original recipe link.'));}if(!/(text\/html|application\/xhtml\+xml)/i.test(res.headers.get('content-type')||'')){await res.body?.cancel();throw new ImportError('The website returned a non-HTML response instead of a recipe page.');}
   const reader=res.body?.getReader();if(!reader)throw new ImportError('The website returned an empty page.');
   const decoder=new TextDecoder();let html='',size=0;while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>2500000){await reader.cancel();throw new ImportError('The page is too large to import. Try another recipe link.');}html+=decoder.decode(value,{stream:true});}html+=decoder.decode();
   return extractRecipe(html,u.href);
  }
  throw new ImportError('The recipe redirected too many times.');
 }catch(e){if(e instanceof ImportError)throw e;throw new ImportError('Could not download the recipe. Try again or enter it manually.',502);}finally{clearTimeout(timer);}
}

export async function importWithBrowser(raw,browser,fetcher=fetch){
 try{return await importRecipe(raw,fetcher)}catch(original){
  if(!(original instanceof ImportError)||!browser?.quickAction||typeof raw!=='string'||!/^The recipe website returned HTTP (403)\./.test(original.message))throw original;
  const url=recipeURL(raw.trim());
  // Scope this fallback to public Food Network recipe pages only; restrict all browser navigation.
  if(!/^(?:www\.)?foodnetwork\.com$/.test(url.hostname)||!url.pathname.startsWith('/recipes/'))throw original;
  let response,data;
  try{
   response=await browser.quickAction('content',{
    url:url.href,setJavaScriptEnabled:false,
    allowRequestPattern:['^https://(?:www\\.)?foodnetwork\\.com/recipes/'],
    allowResourceTypes:['document'],
    gotoOptions:{waitUntil:'domcontentloaded',timeout:10000},actionTimeout:12000
   });
   if(response.status===429)throw new ImportError('The browser import allowance is temporarily exhausted. Try later or add the recipe manually.',429);
   if(!response.ok)throw new ImportError('Browser import is temporarily unavailable. You can still enter this recipe manually.',502);
   data=await response.json();
  }catch(e){if(e instanceof ImportError)throw e;throw new ImportError('Browser import is temporarily unavailable. You can still enter this recipe manually.',502);}
  if(!data.success||typeof data.result!=='string'||data.result.length>2500000)throw new ImportError('The browser did not return a usable recipe page. Enter it manually.');
  if(data.meta?.status>=400)throw new ImportError('Food Network also rejected the browser request. Open the original recipe and enter it manually.');
  const final=recipeURL(data.meta?.finalUrl||url.href);
  if(!/^(?:www\.)?foodnetwork\.com$/.test(final.hostname)||!final.pathname.startsWith('/recipes/'))throw new ImportError('The recipe redirected outside Food Network.');
  return extractRecipe(data.result,final.href);
 }
}
