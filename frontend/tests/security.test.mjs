// Node 24. Real route handlers, isolated service adapters. No credentials needed.
import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { readFileSync } from 'node:fs';

const origin = 'https://workspace.invalid';
const member = { id: 'm1', organizationId: 'a' };
const valid = { tenant: { id: 'a' }, serverUser: { member } };
let context = valid, currentUser = null, exchangeError = null, media = 'image/png';
const calls = [];
globalThis.fetch = () => { throw Error('Network disabled'); };
globalThis.securityFixtures = {
  NextResponse: class extends Response {
    static next() { return new Response(); }
    static redirect(url) { return Response.redirect(url, 307); }
  },
  NextRequest: Request,
  createServerClient: () => ({
    auth: { getUser: async () => ({ data: { user: currentUser } }) }
  }),
  createServerSupabaseClient: () => ({
    auth: { exchangeCodeForSession: async () => ({ error: exchangeError }) }
  }),
  createServiceRoleClient: () => ({
    from: () => ({ upsert: row => { calls.push(row); return {}; } })
  }),
  getTenantContext: () => context,
  getAds: org => { calls.push(org); return []; },
  storage: org => { calls.push(org); return new Response('fixture', { headers: {'content-type':media} }); },
  clean: String, brand: String, read: () => [], digest: String, lookup: String, creativeIndex: String
};
const fixture = 'data:text/javascript,' + encodeURIComponent(
  'export const {' + Object.keys(globalThis.securityFixtures).join(',') + '} = globalThis.securityFixtures;'
);
registerHooks({
  resolve(id, ctx, next) {
    if (['next/server','@supabase/ssr','@/lib/supabase/server','@/lib/tenant/getTenantContext',
      '@/lib/marketingCache','@/lib/creativeText','@/components/marketing/catalog'].includes(id))
      return { shortCircuit: true, url: fixture };
    if (id.startsWith('@/')) return { shortCircuit:true, url:new URL('../src/'+id.slice(2)+'.ts',import.meta.url).href };
    return next(id,ctx);
  }
});
delete process.env.NEXT_PUBLIC_SUPABASE_URL;
delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const unconfigured = await import('../src/proxy.ts?missing');
process.env.NEXT_PUBLIC_SUPABASE_URL = origin;
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'fixture';
const {proxy} = await import('../src/proxy.ts?configured');
const callback = await import('../src/app/auth/callback/route.ts');
const ads = await import('../src/app/api/marketing/ads/route.ts');
const preview = await import('../src/app/api/marketing/preview/route.ts');
const ai = await import('../src/app/api/marketing/breakdown/route.ts');
const activity = await import('../src/app/api/activity/route.ts');
const req = (path,init) => Object.assign(new Request(origin+path,init),{ nextUrl:new URL(path,origin), cookies:{getAll:()=>[]} });
const post = (body,site='same-origin') => req('/api/test',{method:'POST',headers:{
  'sec-fetch-site':site, 'content-type':'application/json'},body:JSON.stringify(body)});
test.beforeEach(()=>{
  calls.length=0; context=valid; currentUser=null; exchangeError=null; media='image/png';
});
test('missing deployment configuration denies access',async()=>{
  assert.equal((await unconfigured.proxy(req('/'))).status,503);
});
test('signed-out pages redirect to login',async()=>{
  assert.equal(new URL((await proxy(req('/'))).headers.get('location')).pathname,'/login');
});
test('signed-out API returns 401',async()=>{
  assert.equal((await proxy(req('/api/activity'))).status,401);
});
test('public routes respect path boundaries',async()=>{
  for (const path of ['/login','/signup','/invite/sample','/auth/callback'])
    assert.equal((await proxy(req(path))).status,200);
  assert.equal((await proxy(req('/login-history'))).status,307);
});
test('signed-in navigation continues',async()=>{
  currentUser={id:'u'}; assert.equal((await proxy(req('/briefing'))).status,200);
});
const destination = async (next,code='fixture') => (await callback.GET(
  req('/auth/callback?'+new URLSearchParams({next,code})))).headers.get('location');
test('callback keeps navigation local',async()=>{
  assert.equal(await destination('https://other.invalid/'),origin+'/');
});
test('callback preserves valid routes',async()=>{
  assert.equal(await destination('/news?q=test#top'),origin+'/news?q=test#top');
});
test('failed exchange returns to login',async()=>{
  exchangeError={message:'expired'};
  assert.equal(new URL(await destination('/news')).pathname,'/login');
});
test('missing code returns to login',async()=>{
  assert.equal(new URL(await destination('/news','')).pathname,'/login');
});
test('login uses shared destination validation and generic errors',()=>{
  const login=readFileSync(new URL('../src/app/(auth)/login/page.tsx',import.meta.url),'utf8');
  assert.match(login,/const destination = safeDestination\(params.get\("redirect"\)\)/);
  assert.doesNotMatch(login,/setError\(authError.message\)/);
});
const uuid='00000000-0000-4000-8000-000000000001';
const segment={id:uuid,session_id:uuid,visit_id:uuid,screen:'Marketing',active_ms:500,actions:{},member:'m1'};
const getAds=()=>ads.GET(req('/api/marketing/ads?source=meta'));
const getImage=()=>preview.GET(req('/api/marketing/preview?hash='+'a'.repeat(64)));
for (const [name,run] of Object.entries({ads:getAds,preview:getImage,
  breakdown:()=>ai.POST(post({source:'meta',ids:['one']})),activity:()=>activity.POST(post(segment))})) {
  test(name+' denies absent or unrelated membership',async()=>{
    for (context of [{tenant:null,serverUser:null},{...valid,serverUser:null},
      {...valid,serverUser:{member:null}},{...valid,tenant:{id:'b'}}]) {
      assert.equal((await run()).status,403);
      assert.deepEqual(calls,[]);
    }
  });
}
test('ads use server tenant and private response',async()=>{
  const res=await getAds(); assert.equal(res.status,200);
  assert.deepEqual(calls,['a']); assert.equal(res.headers.get('cache-control'),'private, no-store');
});
test('preview rejects active content types',async()=>{
  for (media of ['text/html','image/svg+xml','application/javascript'])
    assert.equal((await getImage()).status,404);
});
test('preview restricts browser interpretation',async()=>{
  const res=await getImage(); assert.equal(res.status,200);
  assert.equal(res.headers.get('x-content-type-options'),'nosniff');
  assert.equal(res.headers.get('cross-origin-resource-policy'),'same-origin');
});
test('activity requires same origin and matching member',async()=>{
  assert.equal((await activity.POST(post(segment,'cross-site'))).status,403);
  assert.equal((await activity.POST(post({...segment,member:'other'}))).status,403);
  assert.deepEqual(calls,[]);
});
test('activity writes only server-bound identifiers',async()=>{
  assert.equal((await activity.POST(post({...segment,organization_id:'b'}))).status,204);
  assert.equal(calls[0].organization_id,'a'); assert.equal(calls[0].member_id,'m1');
});
test('AI requests reject invalid batches',async()=>{
  for (const ids of [[],['one','one'],Array.from({length:13},(_,i)=>String(i))])
    assert.equal((await ai.POST(post({source:'meta',ids}))).status,400);
});
test('navigation accepts local paths only, including after normalization',async()=>{
  const {safeDestination}=await import('../src/lib/auth/safeDestination.ts');
  for (const value of [null,'','//other.invalid','/folder/..//other.invalid','/\\other.invalid',
    'javascript:void(0)','data:text/plain,fixture','https://other.invalid','/\n/other.invalid'])
    assert.equal(safeDestination(value),'/');
  assert.equal(safeDestination('/competitors/dnv#overview'),'/competitors/dnv#overview');
});
