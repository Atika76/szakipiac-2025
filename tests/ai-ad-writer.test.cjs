const test = require('node:test');
const assert = require('node:assert/strict');
const { edge } = require('./helpers.cjs');

const draft = {title:'Kisebb javítások',description:'Kisebb javítási munkákat vállalok. Egyeztessük a feladat részleteit.',cta:'Kérj egyeztetést!'};
function writer(options = {}) {
  const calls = [], quotas = [], logs = [];
  const env = {SUPABASE_URL:'https://test.invalid',SUPABASE_ANON_KEY:'anon',AD_AI_PROVIDER:'groq',GROQ_API_KEY:'groq-test-secret',...options.env};
  const handler = edge('supabase/functions/generate-ad/index.ts', {
    Deno:{env:{get:key=>env[key]}}, AbortSignal,
    console:{warn:(...args)=>logs.push(args),error:(...args)=>logs.push(args)},
    createClient:()=>({auth:{getUser:async()=>options.invalidAuth ? {error:{message:'expired'},data:{user:null}} : {data:{user:{id:'own-test-user'}},error:null}},
      rpc:async(name,args)=>{quotas.push({name,args});return options.quota || {data:{allowed:true,used:1,limit:3},error:null};}}),
    fetch:async(url,request)=>{
      calls.push({url,request,body:JSON.parse(request.body)});
      if(options.networkError)throw Error('Network failed; private provider details');
      if(options.response)return options.response(calls.length);
      return Response.json({choices:[{finish_reason:options.finish || 'stop',message:{content:JSON.stringify(options.draft || draft)}}]});
    },
  });
  const run = (body={query:'kisebb javítás'}, method='POST', auth=true)=>handler(new Request('https://test.invalid/generate-ad', {
    method,headers:auth?{Authorization:'Bearer own-test-token','Content-Type':'application/json'}:{},
    ...(method==='POST'?{body:JSON.stringify(body)}:{}),
  }));
  return {run,calls,quotas,logs};
}

test('AI writer: authenticated Groq request fills the existing title/description/CTA contract',async()=>{
  const w=writer(),res=await w.run(),out=await res.json();
  assert.equal(res.status,200);assert.equal(out.title,draft.title);assert.equal(out.description,draft.description);assert.equal(out.cta,draft.cta);
  assert.equal(out.model,'openai/gpt-oss-120b');assert.equal(out.purpose,'kinalat');assert.equal(out.quota.used,1);
  assert.equal(w.quotas[0].name,'szakipiac_360_consume_ai');assert.equal(w.calls.length,1);
  const c=w.calls[0];assert.equal(c.url,'https://api.groq.com/openai/v1/chat/completions');
  assert.equal(c.request.headers.Authorization,'Bearer groq-test-secret');assert.equal(c.body.max_completion_tokens,1800);
  assert.equal(c.body.response_format.json_schema.strict,true);assert.equal(c.body.response_format.json_schema.schema.additionalProperties,false);
  assert.deepEqual(c.body.response_format.json_schema.schema.required,['title','description','cta']);assert(c.request.signal);
  assert(!JSON.stringify(out).includes('secret'));assert.equal(res.headers.get('Access-Control-Allow-Origin'),'*');
});

for(const purpose of ['kinalat','kereses']) for(const mode of ['quick','premium']) {
  test(`AI writer preserves ${purpose}/${mode} prompt and shared daily quota`,async()=>{
    const w=writer();const res=await w.run({query:'fürdőszoba burkolás Budapesten',purpose,mode});assert.equal(res.status,200);
    assert.equal(w.quotas[0].args.p_mode,mode);const prompt=w.calls[0].body.messages[1].content;
    assert.match(prompt,purpose==='kereses'?/SZÖVEGTÍPUS: MEGRENDELŐI/:/SZÖVEGTÍPUS: SZOLGÁLTATÁST KÍNÁLÓ/);
    assert.match(prompt,mode==='premium'?/180–250/:/80–120/);assert.match(prompt,/Ne találj ki képesítést/);
  });
}

test('AI writer: no external request or quota consumption without valid login',async()=>{
  const w=writer();assert.equal((await w.run({},'POST',false)).status,401);assert.equal(w.calls.length,0);assert.equal(w.quotas.length,0);
  const expired=writer({invalidAuth:true});assert.equal((await expired.run()).status,401);assert.equal(expired.calls.length,0);
});
test('AI writer: preflight and unsupported methods never call AI',async()=>{
  const w=writer();assert.equal((await w.run({},'OPTIONS')).status,200);assert.equal((await w.run({},'GET')).status,405);assert.equal(w.calls.length,0);
});
test('AI writer: empty/oversized prompts do not use quota; unknown mode cannot bypass quick limits',async()=>{
  const w=writer();assert.equal((await w.run({query:'  '})).status,400);assert.equal((await w.run({query:'x'.repeat(4001)})).status,400);assert.equal(w.quotas.length,0);
  assert.equal((await w.run({query:'javítás',mode:'admin-unlimited'})).status,200);assert.equal(w.quotas[0].args.p_mode,'quick');
});
test('AI writer: denied or unavailable quota cannot launch Groq requests',async()=>{
  for(const quota of [{data:{allowed:false,used:3,limit:3},error:null},{data:null,error:{message:'private SQL error'}},{data:null,error:null},{data:{},error:null}]) {
    const w=writer({quota});const res=await w.run();assert.equal(res.status,quota.data?.allowed===false?429:503);assert.equal(w.calls.length,0);
    assert(!JSON.stringify(await res.json()).includes('private SQL'));
  }
});
test('AI writer: missing Groq key, invalid model/provider never fall back to paid Gemini',async()=>{
  for(const env of [{GROQ_API_KEY:''},{GROQ_AD_MODEL:'paid-model'},{AD_AI_PROVIDER:'unrecognized'}]) {
    const w=writer({env:{GEMINI_API_KEY:'old-paid-key',GOOGLE_API_KEY:'old-backup-key',...env}});
    assert.equal((await w.run()).status,503);assert.equal(w.calls.length,0);assert.equal(w.quotas.length,0);
  }
});
test('AI writer: Groq rate limit exposes short safe message, Retry-After, no retries or paid fallback',async()=>{
  const w=writer({env:{GEMINI_API_KEY:'old-paid-key'},response:()=>Response.json({error:'private-raw-provider-error'},{status:429,headers:{'Retry-After':'12'}})});
  const res=await w.run(),out=await res.json();assert.equal(res.status,429);assert.equal(out.code,'AI_RATE_LIMIT');assert.equal(res.headers.get('Retry-After'),'12');
  assert.equal(w.calls.length,1);assert(!JSON.stringify(out).includes('private'));assert(!JSON.stringify(w.logs).includes('private'));
});
test('AI writer: provider outages and network errors are sanitized',async()=>{
  for(const status of [400,401,402,403,500,503]) {
    const w=writer({response:()=>Response.json({error:'private-raw-provider-error'},{status})});
    const res=await w.run();assert.equal(res.status,503);assert.equal(w.calls.length,1);assert(!JSON.stringify(await res.json()).includes('private'));
  }
  const network=writer({networkError:true});assert.equal((await network.run()).status,503);assert(!JSON.stringify(network.logs).includes('private'));
});
test('AI writer: truncated, refused, malformed, missing or non-text output cannot overwrite the draft',async()=>{
  const cases=[{finish:'length'},{draft:{title:'',description:'text',cta:''}},{draft:{title:'title',description:42,cta:''}},{draft:{title:'title',description:'text',cta:{secret:'x'}}},
    {response:()=>Response.json({choices:[{finish_reason:'stop',message:{refusal:'no'}}]})},
    {response:()=>Response.json({choices:[{finish_reason:'stop',message:{content:'not JSON'}}]})},
    {response:()=>Response.json({choices:[{finish_reason:'stop',message:{content:'{"title":'}}]})}];
  for(const options of cases){const w=writer(options),res=await w.run(),out=await res.json();assert.equal(res.status,503);assert.equal(out.title,undefined);}
});
test('AI writer: existing Gemini fallback works when Groq is not selected',async()=>{
  const w=writer({env:{AD_AI_PROVIDER:'',GEMINI_API_KEY:'old-key',GOOGLE_API_KEY:'old-key',GEMINI_MODEL:'gemini-2.5-flash'},response:n=>n===1?Response.json({error:'model unavailable'},{status:404}):Response.json({candidates:[{content:{parts:[{text:JSON.stringify(draft)}]}}]})});
  const res=await w.run();assert.equal(res.status,200);assert.equal(w.calls.length,2);assert(w.calls.every(c=>c.url.startsWith('https://generativelanguage.googleapis.com/')));
  assert.equal((await res.json()).title,draft.title);
});
test('AI writer: depleted Gemini balance skips other models for that key and never leaks raw errors',async()=>{
  const w=writer({env:{AD_AI_PROVIDER:'gemini',GEMINI_API_KEY:'old-key',GOOGLE_API_KEY:'backup-key'},response:()=>Response.json({error:'private Google billing details'},{status:402})});
  const res=await w.run();assert.equal(res.status,503);assert.equal(w.calls.length,2);assert(!JSON.stringify(await res.json()).includes('billing'));
});
