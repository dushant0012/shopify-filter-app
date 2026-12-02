import {compactWebhookQueueData} from './webhookQueueData.js';
import {encodePreparation} from './collectionPreparationPayload.js';

export function compactQueuedPayload(queue,name,raw,{ranking=false}={}) {
 let data;try{data=JSON.parse(raw);}catch{return null;}
 let value=data;
 if(queue==='webhookQueue')value=compactWebhookQueueData(name,data);
 if(queue==='collectionRankingQueueV2'&&ranking&&name==='COLLECTION_RANKING_PREPARE'&&data?.spec&&typeof data.spec==='object')value={...data,spec:encodePreparation(data.spec)};
 const encoded=JSON.stringify(value);
 return Buffer.byteLength(encoded)<Buffer.byteLength(raw)?encoded:null;
}

// Atomic compare-and-set: do not touch an active or finished job, and never
// overwrite a retry checkpoint or payload updated since the diagnostic read.
export const replaceQueuedPayload=`#!lua flags=allow-oom
if redis.call('EXISTS',KEYS[2])==1 then return 0 end
if redis.call('HEXISTS',KEYS[1],'finishedOn')==1 then return 0 end
if redis.call('HGET',KEYS[1],'data')~=ARGV[1] then return 0 end
if string.len(ARGV[2])>=string.len(ARGV[1]) then return 0 end
redis.call('HSET',KEYS[1],'data',ARGV[2])
return 1`;
