import test from 'node:test';
import assert from 'node:assert/strict';
import {createCollectionRankingSessions,collectionRankingFingerprint as fingerprint} from '../../app/utils/collectionRankingSessions.js';
import {decodePreparation} from '../../app/utils/collectionPreparationPayload.js';

const values = new Map();
const redis = { get: async key => values.get(key), setex: async (key, ttl, value) => { assert.equal(ttl, 3600); values.set(key, value); } };
const {get,save}=createCollectionRankingSessions({redis});

test('page number and token do not change the session fingerprint, filters do', () => {
  assert.equal(fingerprint('https://app.test/api/filter?shop=s&page=1&limit=25'), fingerprint('https://app.test/api/filter?limit=25&shop=s&page=2&rankingToken=x'));
  assert.notEqual(fingerprint('https://app.test/api/filter?shop=s'), fingerprint('https://app.test/api/filter?shop=s&options[Color][]=Black'));
});

test('compact response negotiation does not invalidate an existing browsing token',()=>{
 assert.equal(fingerprint('https://app.test/api/filter?shop=s&page=1'),fingerprint('https://app.test/api/filter?shop=s&page=2&responseProfile=collection-v1'));
});
test('subsequent pages retain their saved sequence after Shopify changes order', async () => {
  const first = await save('shop', 'filters', ['1', '2', '3', '4'], 1);
  await save('shop', 'filters', ['4', '3', '2', '1'], 2);
  const retained = await get('shop', 'filters', first.token);
  assert.deepEqual(Array.from(retained.ids), ['1', '2', '3', '4']);
  assert.equal(retained.updatedAt, 1);
});
test('identical rankings share a record while changed rankings get a new token', async () => {
  const a = await save('shop', 'same-filters', ['1', '2'], 1);
  const b = await save('shop', 'same-filters', ['1', '2'], 1);
  const changed = await save('shop', 'same-filters', ['2', '1'], 1);
  assert.equal(a.token, b.token);
  assert.notEqual(a.token, changed.token);
});
test('expired, cross-shop and changed-filter tokens require a restart', async () => {
  const session = await save('shop', 'filters', ['1'], 1);
  await assert.rejects(get('other-shop', 'filters', session.token), /expired/);
  await assert.rejects(get('shop', 'other-filter', session.token), /expired/);
  values.delete(`collectionRankingSession:shop:${session.token}`);
  await assert.rejects(get('shop', 'filters', session.token), /expired/);
  await assert.rejects(get('shop', 'filters', 'invalid'), /Invalid/);
});

test('Redis OOM persists a shared fallback token, survives recovery, and preserves all context boundaries',async()=>{
 const rows=new Map();let fail=true,time=1000,dbReads=0,dbWrites=0;
 const redis={get:async()=>null,setex:async()=>{if(fail)throw Error('OOM');}};
 const options={redis,now:()=>time,saveDurable:async row=>{dbWrites++;rows.set(row.key,row);return true;},loadDurable:async({shop,key})=>{dbReads++;const row=rows.get(key);return row?.shop===shop&&row.expiresAt>time?row.payload:null;}};
 const writer=createCollectionRankingSessions(options),otherProcess=createCollectionRankingSessions(options);
 const ids=Array.from({length:10000},(_,i)=>String(15000000000000+i));
 const first=await writer.save('fixture.myshopify.com','IN:Black:M',ids,1,{pin:{image:'pin.jpg'}},'proof');
 assert.equal(dbWrites,1);assert.ok([...rows.values()][0].payload.startsWith('z1:'));
 fail=false;
 const next=await otherProcess.get('fixture.myshopify.com','IN:Black:M',first.token);
 assert.deepEqual(next.ids,ids);assert.equal(next.membershipProof,'proof');assert.deepEqual(next.metadata,{pin:{image:'pin.jpg'}});
 await assert.rejects(otherProcess.get('other.myshopify.com','IN:Black:M',first.token),/expired/);
 await assert.rejects(otherProcess.get('fixture.myshopify.com','US:Black:M',first.token),/expired/);
 time+=3600001;await assert.rejects(otherProcess.get('fixture.myshopify.com','IN:Black:M',first.token),/expired/);
 assert.ok(dbReads>0);
});

test('healthy sessions retain the existing wire format and tokens and do no database work',async()=>{
 const values=new Map();
 const sessions=createCollectionRankingSessions({redis:{get:async k=>values.get(k),setex:async(k,_ttl,v)=>values.set(k,v)},loadDurable:()=>assert.fail('healthy read queried database'),saveDurable:()=>assert.fail('healthy write queried database')});
 const first=await sessions.save('fixture.myshopify.com','filters',Array.from({length:10000},(_,i)=>String(i)),1);
 const raw=[...values.values()][0];assert.deepEqual(JSON.parse(raw),decodePreparation(raw));assert.ok(raw.startsWith('{'));
 assert.deepEqual(await sessions.get('fixture.myshopify.com','filters',first.token),first);
});

test('a token is never issued when neither Redis nor durable storage can save its sequence',async()=>{
 const sessions=createCollectionRankingSessions({redis:{setex:async()=>{throw Error('OOM');}},saveDurable:async()=>false});
 await assert.rejects(sessions.save('fixture.myshopify.com','filters',['1'],1),/OOM/);
});
