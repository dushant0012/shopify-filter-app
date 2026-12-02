import test from 'node:test';
import assert from 'node:assert/strict';
import {compactWebhookQueueData,webhookDeduplication} from '../../app/utils/webhookQueueData.js';
import {compactQueuedPayload} from '../../app/utils/queuePayloadCompaction.js';
import {decodePreparation} from '../../app/utils/collectionPreparationPayload.js';

test('product refresh jobs store identity while preserving every retry checkpoint',()=>{
 const data={shop:'fixture.myshopify.com',payload:{id:123,admin_graphql_api_id:'gid://shopify/Product/123',variants:Array.from({length:100},()=>({title:'Blue',price:'100'})),body_html:'description'.repeat(1000)},rankingBefore:{fingerprint:'original',tags:['Prom'],collectionIds:['one']},deletedCollectionIds:['two']};
 const compact=compactWebhookQueueData('products/update',data);
 assert.deepEqual(compact,{...data,payload:{id:123,admin_graphql_api_id:'gid://shopify/Product/123'}});
 assert.ok(JSON.stringify(compact).length<JSON.stringify(data).length/10);
 assert.equal(data.payload.variants.length,100,'input is not mutated');
 assert.deepEqual(webhookDeduplication('PRODUCTS_UPDATE',data),{id:'product-refresh-fixture.myshopify.com-123',keepLastIfActive:true});
 assert.notDeepEqual(webhookDeduplication('PRODUCTS_UPDATE',data),webhookDeduplication('PRODUCTS_UPDATE',{...data,shop:'other.myshopify.com'}));
});

test('historical order, deletion, inventory and unknown payloads are preserved and never coalesced',()=>{
 for(const topic of ['ORDERS_PAID','ORDERS_CANCELLED','PRODUCTS_DELETE','COLLECTIONS_UPDATE','INVENTORY_LEVELS_UPDATE','APP_UNINSTALLED','UNKNOWN']){
  const data={shop:'fixture.myshopify.com',payload:{id:123,line_items:[{product_id:1,quantity:2,price:'100'}],other:'retain'}};
  assert.equal(compactWebhookQueueData(topic,data),data);assert.equal(webhookDeduplication(topic,data),undefined);
 }
 const malformed={shop:'fixture.myshopify.com',payload:{variants:[]}};
 assert.equal(compactWebhookQueueData('PRODUCTS_UPDATE',malformed),malformed);assert.equal(webhookDeduplication('PRODUCTS_UPDATE',malformed),undefined);
});

test('existing queued payload compaction preserves retry state and compresses large ranking specs losslessly only when enabled',()=>{
 const spec={shop:'fixture.myshopify.com',collectionId:'1',orderedIds:Array.from({length:30000},(_,i)=>String(15000000000000+i)),rule:{conditions:[{field:'Tags',value:'Prom'}]}};
 const data={shop:spec.shop,key:'immutable-key',spec,queuedAt:123};
 const raw=JSON.stringify(data);
 assert.equal(compactQueuedPayload('collectionRankingQueueV2','COLLECTION_RANKING_PREPARE',raw),null);
 const compact=compactQueuedPayload('collectionRankingQueueV2','COLLECTION_RANKING_PREPARE',raw,{ranking:true});
 assert.ok(compact.length<raw.length/3);const parsed=JSON.parse(compact);
 assert.deepEqual({...parsed,spec:decodePreparation(parsed.spec)},data);
 assert.equal(compactQueuedPayload('differentQueue','COLLECTION_RANKING_PREPARE',raw,{ranking:true}),null);
});
