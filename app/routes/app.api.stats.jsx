import { authenticate, apiVersion } from "../shopify.server";

export const loader = async ({ request }) => {
  const startedAt = Date.now();
  const { admin, session } = await authenticate.admin(request);
  let shopifyStats = null;

  try {
    const shop = session.shop;
    const token = session.accessToken;
    const headers = { "X-Shopify-Access-Token": token, "Content-Type": "application/json" };
    const adminApiVersion = process.env.SHOPIFY_ADMIN_API_VERSION || apiVersion;
    const apiBase = `https://${shop}/admin/api/${adminApiVersion}`;

    // REST counts and GraphQL counts are independent, so run them in parallel.
    const restPromise = (async () => {
      const startedAt = Date.now();
      const [activeRes, draftRes, archivedRes] = await Promise.all([
        fetch(`${apiBase}/products/count.json?status=active`, { headers }),
        fetch(`${apiBase}/products/count.json?status=draft`,  { headers }),
        fetch(`${apiBase}/products/count.json?status=archived`, { headers }),
      ]);
      const [activeJson, draftJson, archivedJson] = await Promise.all([
        activeRes.json(),
        draftRes.json(),
        archivedRes.json(),
      ]);
      return { activeJson, draftJson, archivedJson, ms: Date.now() - startedAt };
    })();

    const graphqlPromise = (async () => {
      const startedAt = Date.now();
      const colRes = await admin.graphql(`#graphql
        query {
          publishedProducts: productsCount(limit: null, query: "status:active AND published_status:published") { count precision }
          unpublishedProducts: productsCount(limit: null, query: "status:active AND published_status:unpublished") { count precision }
          allCollections: collectionsCount { count }
          publishedCollections: collectionsCount(query: "published_status:published") { count }
          smartCollections: collectionsCount(query: "collection_type:smart") { count }
        }
      `);
      const colJson = await colRes.json();
      return { colData: colJson?.data, ms: Date.now() - startedAt };
    })();

    const [rest, gql] = await Promise.all([restPromise, graphqlPromise]);
    const activeCount   = rest.activeJson?.count   ?? 0;
    const draftCount    = rest.draftJson?.count    ?? 0;
    const archivedCount = rest.archivedJson?.count ?? 0;
    const colData = gql.colData;
    console.log(`CFP timing: stats shop=${session.shop} rest=${rest.ms}ms graphql=${gql.ms}ms`);

    shopifyStats = {
      activeProducts:       activeCount,
      publishedProducts: colData?.publishedProducts?.precision === "EXACT" ? colData.publishedProducts.count : null,
      unpublishedProducts: colData?.unpublishedProducts?.precision === "EXACT" ? colData.unpublishedProducts.count : null,
      draftProducts:        draftCount,
      archivedProducts:     archivedCount,
      totalProducts:        activeCount + draftCount + archivedCount,
      allCollections:       colData?.allCollections?.count       ?? 0,
      publishedCollections: colData?.publishedCollections?.count ?? 0,
      smartCollections:     colData?.smartCollections?.count     ?? 0,
    };
  } catch (e) {
    console.error("CFP: Store stats fetch error:", e?.message);
  }

  console.log(`CFP timing: stats total=${Date.now() - startedAt}ms`);
  return Response.json(shopifyStats);
};
