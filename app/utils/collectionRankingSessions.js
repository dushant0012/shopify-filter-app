import {createHash} from 'node:crypto';
import {encodePreparation,decodePreparation} from './collectionPreparationPayload.js';

export function collectionRankingFingerprint(requestUrl) {
 const url=new URL(requestUrl);
 for(const key of ['page','rankingToken','responseProfile','membershipParentToken','membershipParentQuery'])url.searchParams.delete(key);
 url.searchParams.sort();
 return createHash('sha256').update(url.pathname+'?'+url.searchParams).digest('hex');
}

// Successful Redis requests need no database work. Failed session writes must
// persist before issuing a token that another web process can use for Load more.
export function createCollectionRankingSessions({redis,loadDurable,saveDurable,now=Date.now}) {
 const lifetimeSeconds=3600;
 const durableKey=(shop,token)=>`collectionSession:${shop}:`+createHash('sha256').update(token).digest('hex');
 async function get(shop,fingerprint,token) {
  if(!token)return null;
  if(!/^[a-f0-9-]{36}$/.test(token))throw Error('Invalid collection ranking token');
  let raw;try{raw=await redis.get(`collectionRankingSession:${shop}:${token}`);}catch{}
  if(!raw&&loadDurable)raw=await loadDurable({shop,kind:'session',key:durableKey(shop,token)});
  const session=raw?decodePreparation(raw):null;
  if(!session||session.fingerprint!==fingerprint||!Array.isArray(session.ids))throw Error('Collection ranking session expired; reload the collection');
  return {...session,token};
 }
 async function save(shop,fingerprint,ids,updatedAt,metadata={},membershipProof=null) {
  const session={fingerprint,ids,updatedAt,metadata,...(membershipProof?{membershipProof}:{})};
  const digest=createHash('sha256').update(JSON.stringify(session)).digest('hex').slice(0,32);
  const token=`${digest.slice(0,8)}-${digest.slice(8,12)}-${digest.slice(12,16)}-${digest.slice(16,20)}-${digest.slice(20)}`;
  const raw=JSON.stringify(session);
  try{await redis.setex(`collectionRankingSession:${shop}:${token}`,lifetimeSeconds,raw);}
  catch(error){
   const at=now();
   if(!saveDurable||!await saveDurable({shop,kind:'session',key:durableKey(shop,token),collectionId:'all',payload:encodePreparation(session),validatedAt:at,expiresAt:at+lifetimeSeconds*1000}))throw error;
  }
  return {...session,token};
 }
 return {get,save};
}
