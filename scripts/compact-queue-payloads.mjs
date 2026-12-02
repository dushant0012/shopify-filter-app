// Defaults to a read-only estimate. --apply changes only shrinking job data;
// job IDs, order, attempts, checkpoints and queue membership are preserved.
import Redis from 'ioredis';
import {redisConnectionOptions} from '../app/services/redisConnection.server.js';
import {compactQueuedPayload,replaceQueuedPayload} from '../app/utils/queuePayloadCompaction.js';
const apply=process.argv.includes('--apply'),ranking=process.argv.includes('--ranking-compatible');
const client=new Redis({...redisConnectionOptions,lazyConnect:true,connectTimeout:5000,commandTimeout:10000,maxRetriesPerRequest:0,retryStrategy:()=>null});client.on('error',()=>{});
const result={apply,ranking,checked:0,candidates:0,changed:0,savedPayloadBytes:0};
try{
 await client.connect();
 for(const queue of ['webhookQueue',...(ranking?['collectionRankingQueueV2']:[])]){
  let cursor='0';const prefix=`bull:${queue}:`;
  do {
   const [next,keys]=await client.scan(cursor,'MATCH',prefix+'*','COUNT',100);cursor=next;
   for(const key of keys){
    if(!/^[A-Za-z0-9_-]+$/.test(key.slice(prefix.length)))continue;
    if(await client.type(key)!=='hash')continue;
    const [name,raw,finished]=await client.hmget(key,'name','data','finishedOn');
    if(!name||!raw||finished||await client.exists(key+':lock'))continue;
    result.checked++;
    const compact=compactQueuedPayload(queue,name,raw,{ranking});if(!compact)continue;
    result.candidates++;
    if(!apply||await client.eval(replaceQueuedPayload,2,key,key+':lock',raw,compact)){
     if(apply)result.changed++;
     result.savedPayloadBytes+=Buffer.byteLength(raw)-Buffer.byteLength(compact);
    }
   }
   await new Promise(resolve=>setTimeout(resolve,10));
  }while(cursor!=='0');
 }
 if(apply&&ranking){await client.set('collectionCompactRankingJobsV1','1');result.futureRankingJobsEnabled=true;}
 console.log('QUEUE_COMPACTION',JSON.stringify(result));
}finally{client.disconnect();}
