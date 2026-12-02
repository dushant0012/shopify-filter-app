import assert from 'node:assert/strict';
import Redis from 'ioredis';
import {Queue,Worker} from 'bullmq';
import {randomUUID} from 'node:crypto';
import {compactWebhookQueueData,webhookDeduplication} from '../../app/utils/webhookQueueData.js';
import {compactQueuedPayload,replaceQueuedPayload} from '../../app/utils/queuePayloadCompaction.js';
import {createCollectionRankingSessions} from '../../app/utils/collectionRankingSessions.js';

// This suite changes maxmemory on a disposable service. It must never connect
// to the app's Redis endpoint, even if the usual test environment is inherited.
assert.equal(process.env.CFP_ISOLATED_REDIS,'1','Explicit disposable Redis opt-in required');
const endpoint=new URL(process.env.TEST_REDIS_URL||'redis://127.0.0.1:6379');
assert.ok(['127.0.0.1','localhost','redis'].includes(endpoint.hostname),'Only an isolated loopback/CI service is permitted');
const connection={host:endpoint.hostname,port:Number(endpoint.port||6379),maxRetriesPerRequest:null};
const redis=new Redis(connection),prefix='queue-resilience-'+randomUUID();
const queue=new Queue('webhooks',{connection,prefix});let worker;
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function until(check){for(let i=0;i<200;i++){if(await check())return;await delay(20);}throw Error('Timed out waiting for isolated worker');}
try{
 await queue.waitUntilReady();
 const data={shop:'fixture.myshopify.com',payload:{id:123,title:'unused',variants:Array.from({length:100},()=>({price:'100',color:'Blue'}))}};
 const enqueue=()=>queue.add('PRODUCTS_UPDATE',compactWebhookQueueData('PRODUCTS_UPDATE',data),{deduplication:webhookDeduplication('PRODUCTS_UPDATE',data)});
 for(let i=0;i<20;i++)await enqueue();
 assert.equal(await queue.getWaitingCount(),1,'pending updates coalesce');
 let processed=0,release;
 const gate=new Promise(resolve=>release=resolve);
 worker=new Worker('webhooks',async job=>{processed++;assert.deepEqual(job.data.payload,{id:123});if(processed===1)await gate;},{connection,prefix,concurrency:1});
 await until(()=>processed===1);
 for(let i=0;i<20;i++)await enqueue();
 release();await until(async()=>processed===2&&await queue.getActiveCount()===0);
 await delay(150);assert.equal(processed,2,'an active job retains exactly one successor');
 await worker.close();worker=null;
 for(const shop of ['a.myshopify.com','b.myshopify.com']){
  const scoped={...data,shop};await queue.add('PRODUCTS_UPDATE',compactWebhookQueueData('PRODUCTS_UPDATE',scoped),{deduplication:webhookDeduplication('PRODUCTS_UPDATE',scoped)});
 }
 assert.equal(await queue.getWaitingCount(),2,'stores never share deduplication');
 console.log('PASS real BullMQ pending/active deduplication and store isolation');

 const key=prefix+':compaction:job',raw=JSON.stringify(data),small=compactQueuedPayload('webhookQueue','PRODUCTS_UPDATE',raw);
 await redis.hset(key,'name','PRODUCTS_UPDATE','data',raw,'attemptsMade','2');
 await redis.set(key+':lock','owned');assert.equal(await redis.eval(replaceQueuedPayload,2,key,key+':lock',raw,small),0);await redis.del(key+':lock');
 await redis.hset(key,'data',raw+' ');assert.equal(await redis.eval(replaceQueuedPayload,2,key,key+':lock',raw,small),0,'concurrent changes cannot be overwritten');
 await redis.hset(key,'data',raw,'finishedOn','1');assert.equal(await redis.eval(replaceQueuedPayload,2,key,key+':lock',raw,small),0);await redis.hdel(key,'finishedOn');
 await redis.config('SET','maxmemory','1');
 await assert.rejects(redis.set(prefix+':cannot-write','new value'),/OOM/);
 assert.equal(await redis.eval(replaceQueuedPayload,2,key,key+':lock',raw,small),1,'shrinking existing jobs works at maxmemory');
 assert.equal(await redis.hget(key,'data'),small);assert.equal(await redis.hget(key,'attemptsMade'),'2');
 const rows=new Map();
 const options={redis,loadDurable:async({key})=>rows.get(key)?.payload,saveDurable:async row=>{rows.set(row.key,row);return true;}};
 const first=await createCollectionRankingSessions(options).save(data.shop,'IN:Black:M',['1','2','3'],1,{},'proof');
 const next=await createCollectionRankingSessions(options).get(data.shop,'IN:Black:M',first.token);
 assert.deepEqual(next.ids,['1','2','3']);assert.equal(next.membershipProof,'proof');
 console.log('PASS real Redis OOM: shrinking compaction, checkpoints and cross-process durable sessions');
}finally{
 await redis.config('SET','maxmemory','0');
 if(worker)await worker.close();
 await queue.obliterate({force:true});await queue.close();
 let cursor='0';do{const [next,keys]=await redis.scan(cursor,'MATCH',prefix+':*','COUNT',100);cursor=next;if(keys.length)await redis.del(...keys);}while(cursor!=='0');
 await redis.quit();
}
