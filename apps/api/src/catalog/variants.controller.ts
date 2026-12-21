import {
  Body,
  Controller,
  Get,
  Headers,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  ArrayMaxSize,
  Min,
  MinLength,
  Matches,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import { Unit, UNITS } from '../common/units';
import { AuthGuard, UserRequest } from '../auth/auth.guard';
import { ShopAccessService } from '../shops/shop-access.service';
import { ShopEventsService } from '../shops/shop-events.service';
import { VariantsService } from './variants.service';

class LabelPrintItemDto {
  @IsUUID() variantId!: string;
  @Type(() => Number) @IsInt() @Min(1) @Max(1000) copies!: number;
}
class LabelPrintsDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(200)
  @ValidateNested({ each: true })
  @Type(() => LabelPrintItemDto)
  items!: LabelPrintItemDto[];
}
export class VariantFieldsDto {
  @IsString() @MinLength(1) @MaxLength(200) @Matches(/\S/) name!: string;
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(64)
  @Matches(/^[\x21-\x7E]+$/)
  barcode?: string;
  @IsOptional() @IsIn(UNITS) unit?: Unit;
  @IsOptional() @IsString() @MaxLength(80) size?: string;
  @IsOptional() @IsString() @MaxLength(80) color?: string;
  @IsOptional() @IsUUID() parentId?: string;
  @IsInt() @Min(0) @Max(Number.MAX_SAFE_INTEGER) salePriceMinor!: number;
  @IsOptional() @IsString() @MaxLength(80) category?: string;
  @IsOptional() @IsString() @MaxLength(80) subcategory?: string;
}
export class VariantDto extends VariantFieldsDto {
  @IsOptional() @IsString() @MaxLength(2000) description?: string;
  @IsOptional() @IsString() @MaxLength(699074) photoDataUrl?: string;
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(8)
  @IsString({ each: true })
  photoDataUrls?: string[];
  @IsOptional()
  attributes?: Record<string, any>;
}
class ReplaceAlbumDto {
  @IsArray()
  @ArrayMaxSize(8)
  @IsString({ each: true })
  photoDataUrls!: string[];
}
class EditVariantDto {
  @IsString() @MinLength(1) @MaxLength(200) @Matches(/\S/) name!: string;
  @IsInt() @Min(0) @Max(Number.MAX_SAFE_INTEGER) salePriceMinor!: number;
  @IsString() @MaxLength(2000) description!: string;
  @IsString() @MaxLength(80) category!: string;
  @IsOptional() @IsString() @MaxLength(80) subcategory = '';
  @IsBoolean() published!: boolean;
  @IsOptional()
  attributes?: Record<string, any>;
}
class BarcodeQuery {
  @IsString() @MinLength(1) @MaxLength(64) code!: string;
}
class ListQuery {
  @IsOptional() @IsString() @MaxLength(128) q = '';
  @Type(() => Number) @IsInt() @Min(1) @Max(1000000) page = 1;
  @Type(() => Number) @IsInt() @Min(1) @Max(100) pageSize = 25;
  @IsOptional() @IsIn(['true', 'false']) archived?: string;
  @IsOptional() @IsIn(['all', 'in_stock', 'low', 'out', 'attention']) stock?:
    'all' | 'in_stock' | 'low' | 'out' | 'attention';
  @IsOptional() @IsString() @MaxLength(80) category?: string;
  @IsOptional()
  @IsIn([
    'newest',
    'oldest',
    'name',
    'name-desc',
    'price-asc',
    'price-desc',
    'popular',
    'stock-asc',
    'stock-desc',
  ])
  sort?:
    | 'newest'
    | 'oldest'
    | 'name'
    | 'name-desc'
    | 'price-asc'
    | 'price-desc'
    | 'popular'
    | 'stock-asc'
    | 'stock-desc';
  @IsOptional() @IsIn(['true', 'false']) facets?: string;
  @IsOptional() @IsIn(['all', 'published', 'hidden', 'no_photo']) visibility?:
    'all' | 'published' | 'hidden' | 'no_photo';
}
@Controller('shops/:shopId/variants')
@UseGuards(AuthGuard)
export class VariantsController {
  constructor(
    private readonly access: ShopAccessService,
    private readonly variants: VariantsService,
    private readonly events: ShopEventsService,
  ) {}
  @Get() async list(
    @Param('shopId', ParseUUIDPipe) shopId: string,
    @Req() req: UserRequest,
    @Query() query: ListQuery,
  ) {
    const member = await this.access.requireMembership(
      req.userId,
      shopId,
      'read',
    );
    return this.variants.list(
      shopId,
      query.q,
      query.page,
      query.pageSize,
      member.role !== 'cashier' || member.canViewReports,
      query.archived === 'true',
      query.stock,
      {
        category: query.category?.trim() || undefined,
        sort: query.sort,
        facets: query.facets === 'true',
        visibility: query.visibility,
      },
    );
  }
  @Post() async create(
    @Param('shopId', ParseUUIDPipe) shopId: string,
    @Req() req: UserRequest,
    @Body() body: VariantDto,
    @Headers('idempotency-key') key: string,
  ) {
    await this.access.requireMembership(req.userId, shopId, 'catalog');
    const result = await this.variants.createVariant(
      shopId,
      body,
      req.userId,
      key,
    );
    this.events.emit(shopId, 'catalog.updated');
    return result;
  }
  @Get('by-barcode') async barcode(
    @Param('shopId', ParseUUIDPipe) shopId: string,
    @Req() req: UserRequest,
    @Query() query: BarcodeQuery,
  ) {
    const member = await this.access.requireMembership(
      req.userId,
      shopId,
      'read',
    );
    const variant = await this.variants.findByBarcode(shopId, query.code, true);
    if (!variant) throw new NotFoundException();
    return variant;
  }
  @Post('label-prints') async recordLabelPrints(
    @Param('shopId', ParseUUIDPipe) shopId: string,
    @Req() req: UserRequest,
    @Body() body: LabelPrintsDto,
  ) {
    await this.access.requireMembership(req.userId, shopId, 'read');
    return this.variants.recordLabelPrints(shopId, body.items);
  }
  @Put(':variantId/archive') async archive(
    @Param('shopId', ParseUUIDPipe) shopId: string,
    @Param('variantId', ParseUUIDPipe) id: string,
    @Req() req: UserRequest,
  ) {
    await this.access.requireMembership(req.userId, shopId, 'catalog');
    const result = await this.variants.archiveVariant(shopId, id, req.userId);
    this.events.emit(shopId, 'catalog.updated');
    return result;
  }
  @Put(':variantId/unarchive') async unarchive(
    @Param('shopId', ParseUUIDPipe) shopId: string,
    @Param('variantId', ParseUUIDPipe) id: string,
    @Req() req: UserRequest,
  ) {
    await this.access.requireMembership(req.userId, shopId, 'catalog');
    const result = await this.variants.unarchiveVariant(shopId, id, req.userId);
    this.events.emit(shopId, 'catalog.updated');
    return result;
  }
  @Get(':variantId/variants') async getVariantsGroup(
    @Param('shopId', ParseUUIDPipe) shopId: string,
    @Param('variantId', ParseUUIDPipe) id: string,
    @Req() req: UserRequest,
  ) {
    await this.access.requireMembership(req.userId, shopId, 'read');
    return this.variants.getVariantsGroup(shopId, id);
  }
  @Put(':variantId/photos') async replacePhotos(
    @Param('shopId', ParseUUIDPipe) shopId: string,
    @Param('variantId', ParseUUIDPipe) id: string,
    @Req() req: UserRequest,
    @Body() body: ReplaceAlbumDto,
  ) {
    await this.access.requireMembership(req.userId, shopId, 'catalog');
    const result = await this.variants.replacePhotoAlbum(
      shopId,
      id,
      body.photoDataUrls,
      req.userId,
    );
    this.events.emit(shopId, 'catalog.updated');
    return result;
  }
  @Put(':variantId') async update(
    @Param('shopId', ParseUUIDPipe) shopId: string,
    @Param('variantId', ParseUUIDPipe) id: string,
    @Req() req: UserRequest,
    @Body() body: EditVariantDto,
  ) {
    await this.access.requireMembership(req.userId, shopId, 'catalog');
    const result = await this.variants.updateVariant(
      shopId,
      id,
      body,
      req.userId,
    );
    this.events.emit(shopId, 'catalog.updated');
    return result;
  }
  @Get(':variantId') async get(
    @Param('shopId', ParseUUIDPipe) shopId: string,
    @Param('variantId', ParseUUIDPipe) id: string,
    @Req() req: UserRequest,
  ) {
    const member = await this.access.requireMembership(
      req.userId,
      shopId,
      'read',
    );
    return this.variants.getById(
      shopId,
      id,
      member.role !== 'cashier' || member.canViewReports,
    );
  }
}
