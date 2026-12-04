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

    const restStartedAt = Date.now();
    const [activeRes, draftRes, archivedRes] = await Promise.all([
      fetch(`${apiBase}/products/count.json?status=active`, { headers }),
      fetch(`${apiBase}/products/count.json?status=draft`,  { headers }),
      fetch(`${apiBase}/products/count.json?status=archived`, { headers }),
    ]);

    const activeCount   = (await activeRes.json())?.count   ?? 0;
    const draftCount    = (await draftRes.json())?.count    ?? 0;
    const archivedCount = (await archivedRes.json())?.count ?? 0;

    const restMs = Date.now() - restStartedAt;
    const graphqlStartedAt = Date.now();
    const colRes = await admin.graphql(`#graphql
      query {
        publishedProducts: productsCount(limit: null, query: "status:active AND published_status:published") { count precision }
        unpublishedProducts: productsCount(limit: null, query: "status:active AND published_status:unpublished") { count precision }
        allCollections: collectionsCount { count }
        publishedCollections: collectionsCount(query: "published_status:published") { count }
        smartCollections: collectionsCount(query: "collection_type:smart") { count }
      }
    `);
    const colData = (await colRes.json())?.data;
    console.log(`CFP timing: stats shop=${session.shop} rest=${restMs}ms graphql=${Date.now() - graphqlStartedAt}ms`);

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
