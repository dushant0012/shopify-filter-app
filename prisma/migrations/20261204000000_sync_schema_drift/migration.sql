-- AlterTable
ALTER TABLE "FilterGlobalSetting" ADD COLUMN     "isWholesale" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "prioritizeSortOverMerchandising" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "prioritizeSortOverPinning" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "showQuickViewCollection" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "showQuickViewInstantSearch" BOOLEAN NOT NULL DEFAULT true;

-- AlterTable
ALTER TABLE "MerchandisingRule" ADD COLUMN     "ordinal" DOUBLE PRECISION;

-- AlterTable
ALTER TABLE "Product" ADD COLUMN     "bestSellingScore" DOUBLE PRECISION NOT NULL DEFAULT 0.0,
ADD COLUMN     "grossRevenue" DOUBLE PRECISION NOT NULL DEFAULT 0.0,
ADD COLUMN     "orderCount" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "trendingScore" DOUBLE PRECISION NOT NULL DEFAULT 0.0,
ADD COLUMN     "unitsLifetime" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "unitsSold60Days" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "unitsSold7Days" INTEGER NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "MarketPriceConfiguration" (
    "shop" TEXT NOT NULL,
    "countries" TEXT[],
    "currencies" JSONB NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MarketPriceConfiguration_pkey" PRIMARY KEY ("shop")
);

-- CreateIndex
CREATE INDEX "Collection_shop_title_idx" ON "Collection"("shop", "title");

-- CreateIndex
CREATE UNIQUE INDEX "PinnedProductRule_shop_name_ruleType_key" ON "PinnedProductRule"("shop", "name", "ruleType");

-- CreateIndex
CREATE INDEX "Product_shop_status_idx" ON "Product"("shop", "status");

-- CreateIndex
CREATE INDEX "ProductCollection_collectionId_productId_idx" ON "ProductCollection"("collectionId", "productId");

-- CreateIndex
CREATE INDEX "Variant_productId_available_idx" ON "Variant"("productId", "available");
