import { Meilisearch } from "meilisearch";

const host = process.env.MEILI_HOST;
const apiKey = process.env.MEILI_API_KEY;

if (!host || !apiKey) {
  throw new Error("MEILI_HOST and MEILI_API_KEY must be configured");
}

if (!global.meiliClient) {
  global.meiliClient = new Meilisearch({
    host,
    apiKey,
  });
}

const meiliClient = global.meiliClient;

export default meiliClient;
