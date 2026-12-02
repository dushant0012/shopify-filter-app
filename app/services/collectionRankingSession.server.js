import redis from './redis.server.js';
import {createCollectionRankingSessions} from '../utils/collectionRankingSessions.js';
export {collectionRankingFingerprint} from '../utils/collectionRankingSessions.js';

const sessions=createCollectionRankingSessions({redis,
 loadDurable:async options=>(await import('./collectionLoadingSnapshots.server.js')).loadCollectionLoadingSnapshot(options),
 saveDurable:async options=>(await import('./collectionLoadingSnapshots.server.js')).saveCollectionLoadingSnapshot(options),
});
export const getCollectionRankingSession=sessions.get;
export const saveCollectionRankingSession=sessions.save;
