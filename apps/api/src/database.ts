import 'reflect-metadata';
import { DataSource } from 'typeorm';
import { Initial1760000000000 } from './migrations/1760000000000-Initial';
import { Variants1760000000001 } from './migrations/1760000000001-Variants';
import { Inventory1760000000002 } from './migrations/1760000000002-Inventory';
import { Sales1760000000003 } from './migrations/1760000000003-Sales';
import { Pos1760000000004 } from './migrations/1760000000004-Pos';
import { Returns1760000000005 } from './migrations/1760000000005-Returns';
import { Storefront1760000000006 } from './migrations/1760000000006-Storefront';
import { Orders1760000000007 } from './migrations/1760000000007-Orders';
import { ProductPhotos1760000000008 } from './migrations/1760000000008-ProductPhotos';
import { Categories1760000000009 } from './migrations/1760000000009-Categories';
import { Moderation1760000000010 } from './migrations/1760000000010-Moderation';
import { StockOperations1760000000011 } from './migrations/1760000000011-StockOperations';
import { Operations1760000000012 } from './migrations/1760000000012-Operations';
import { StaffEmail1760000000013 } from './migrations/1760000000013-StaffEmail';
import { Marketplace1760000000014 } from './migrations/1760000000014-Marketplace';
import { VariantAttributes1760000000015 } from './migrations/1760000000015-VariantAttributes';
import { ProductAlbums1760000000016 } from './migrations/1760000000016-ProductAlbums';
import { BusinessHours1760000000017 } from './migrations/1760000000017-BusinessHours';
import { StaffPermissions1760000000018 } from './migrations/1760000000018-StaffPermissions';
import { PlatformFinancialAccess1760000000019 } from './migrations/1760000000019-PlatformFinancialAccess';
import { StorefrontSearch1760000000020 } from './migrations/1760000000020-StorefrontSearch';
import { ArchiveAndVariants1760000000021 } from './migrations/1760000000021-ArchiveAndVariants';
import { CashOperationsAndDiscounts1760000000022 } from './migrations/1760000000022-CashOperationsAndDiscounts';
import { ReportsAndPlatformManagement1760000000023 } from './migrations/1760000000023-ReportsAndPlatformManagement';
import { ReceivingDocuments1760000000024 } from './migrations/1760000000024-ReceivingDocuments';
import { ShopSlugHistory1760000000025 } from './migrations/1760000000025-ShopSlugHistory';
import { StorefrontThemes1760000000026 } from './migrations/1760000000026-StorefrontThemes';
import { CanonicalStorefrontSettings1760000000027 } from './migrations/1760000000027-CanonicalStorefrontSettings';
import { SeasonalStorefrontThemes1760000000028 } from './migrations/1760000000028-SeasonalStorefrontThemes';
import { RegisterNewShopSlugs1760000000029 } from './migrations/1760000000029-RegisterNewShopSlugs';
import { ShopCategoryTemplates1760000000030 } from './migrations/1760000000030-ShopCategoryTemplates';
import { CompactBarcodes1760000000031 } from './migrations/1760000000031-CompactBarcodes';
import { BuyerAccounts1760000000032 } from './migrations/1760000000032-BuyerAccounts';
import { BuyerInvites1760000000033 } from './migrations/1760000000033-BuyerInvites';
import { CreditSales1760000000034 } from './migrations/1760000000034-CreditSales';
import { CreditRepayments1760000000035 } from './migrations/1760000000035-CreditRepayments';
import { BuyerTelegramVerification1760000000036 } from './migrations/1760000000036-BuyerTelegramVerification';
import { LoyaltyWallets1760000000037 } from './migrations/1760000000037-LoyaltyWallets';
import { StorefrontReviews1760000000038 } from './migrations/1760000000038-StorefrontReviews';
import { ShopCustomAttributes1760000000039 } from './migrations/1760000000039-ShopCustomAttributes';
import { BuyerInitialPassword1760000000040 } from './migrations/1760000000040-BuyerInitialPassword';
import { BuyerTelegramAuth1760000000041 } from './migrations/1760000000041-BuyerTelegramAuth';
import { ShopTelegramNotifications1760000000042 } from './migrations/1760000000042-ShopTelegramNotifications';
import { PlatformHeroSlides1760000000043 } from './migrations/1760000000043-PlatformHeroSlides';
import { PlatformHeroSlidesEnhancements1760000000044 } from './migrations/1760000000044-PlatformHeroSlidesEnhancements';
import { PosTerminalQueue1760000000045 } from './migrations/1760000000045-PosTerminalQueue';
import { VariantLabelPrintCount1760000000046 } from './migrations/1760000000046-VariantLabelPrintCount';
import { CostRevaluation1760000000047 } from './migrations/1760000000047-CostRevaluation';
import { PrintJobs1760000000048 } from './migrations/1760000000048-PrintJobs';
import { OnlineOrderPaymentMethod1760000000049 } from './migrations/1760000000049-OnlineOrderPaymentMethod';
import { BuyerOrdersAndVerifiedReviews1760000000050 } from './migrations/1760000000050-BuyerOrdersAndVerifiedReviews';
import { MultipleRegisters1760000000051 } from './migrations/1760000000051-MultipleRegisters';
import { MeasuredGoods1760000000052 } from './migrations/1760000000052-MeasuredGoods';
export const DATABASE = Symbol('DATABASE');
export function buildDataSource(url: string) {
  return new DataSource({
    type: 'postgres',
    url,
    synchronize: false,
    migrations: [
      Initial1760000000000,
      Variants1760000000001,
      Inventory1760000000002,
      Sales1760000000003,
      Pos1760000000004,
      Returns1760000000005,
      Storefront1760000000006,
      Orders1760000000007,
      ProductPhotos1760000000008,
      Categories1760000000009,
      Moderation1760000000010,
      StockOperations1760000000011,
      Operations1760000000012,
      StaffEmail1760000000013,
      Marketplace1760000000014,
      VariantAttributes1760000000015,
      ProductAlbums1760000000016,
      BusinessHours1760000000017,
      StaffPermissions1760000000018,
      PlatformFinancialAccess1760000000019,
      StorefrontSearch1760000000020,
      ArchiveAndVariants1760000000021,
      CashOperationsAndDiscounts1760000000022,
      ReportsAndPlatformManagement1760000000023,
      ReceivingDocuments1760000000024,
      ShopSlugHistory1760000000025,
      StorefrontThemes1760000000026,
      CanonicalStorefrontSettings1760000000027,
      SeasonalStorefrontThemes1760000000028,
      RegisterNewShopSlugs1760000000029,
      ShopCategoryTemplates1760000000030,
      CompactBarcodes1760000000031,
      BuyerAccounts1760000000032,
      BuyerInvites1760000000033,
      CreditSales1760000000034,
      CreditRepayments1760000000035,
      BuyerTelegramVerification1760000000036,
      LoyaltyWallets1760000000037,
      StorefrontReviews1760000000038,
      ShopCustomAttributes1760000000039,
      BuyerInitialPassword1760000000040,
      BuyerTelegramAuth1760000000041,
      ShopTelegramNotifications1760000000042,
      PlatformHeroSlides1760000000043,
      PlatformHeroSlidesEnhancements1760000000044,
      PosTerminalQueue1760000000045,
      VariantLabelPrintCount1760000000046,
      CostRevaluation1760000000047,
      PrintJobs1760000000048,
      OnlineOrderPaymentMethod1760000000049,
      BuyerOrdersAndVerifiedReviews1760000000050,
      MultipleRegisters1760000000051,
      MeasuredGoods1760000000052,
    ],
  });
}
