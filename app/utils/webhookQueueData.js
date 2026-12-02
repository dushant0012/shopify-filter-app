// Product create/update processing reads the current product from Shopify.
// Keep only the identity it consumes; old and new workers accept this shape.
// Order events retain their historical payload, and retry checkpoints stay intact.
export function compactWebhookQueueData(topic,data) {
 const normalized=String(topic||'').replaceAll('/','_').toUpperCase();
 const payload=data?.payload;
 if(!['PRODUCTS_CREATE','PRODUCTS_UPDATE'].includes(normalized)||!payload||typeof payload!=='object'||!payload.id)return data;
 return {...data,payload:{id:payload.id,...(payload.admin_graphql_api_id?{admin_graphql_api_id:payload.admin_graphql_api_id}:{})}};
}

// Pending updates already trigger a fresh Shopify read. If an update arrives
// during that read, BullMQ retains one successor instead of losing the event.
export function webhookDeduplication(topic,data) {
 const normalized=String(topic||'').replaceAll('/','_').toUpperCase();
 const id=String(data?.payload?.id||'').split('/').pop();
 if(!['PRODUCTS_CREATE','PRODUCTS_UPDATE'].includes(normalized)||!/^\d+$/.test(id)||!/^[a-z0-9][a-z0-9-]*\.myshopify\.com$/i.test(data?.shop||''))return undefined;
 return {id:`product-refresh-${data.shop}-${id}`,keepLastIfActive:true};
}
