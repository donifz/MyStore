import {
  Body,
  Controller,
  Headers,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { Unit, UNITS } from '../common/units';
import { AuthGuard, UserRequest } from '../auth/auth.guard';
import { ShopAccessService } from '../shops/shop-access.service';
import { ShopEventsService } from '../shops/shop-events.service';
import { ImportService } from './import.service';

class ImportRowDto {
  @IsString() @MinLength(1) @MaxLength(200) @Matches(/\S/) name!: string;
  @IsInt() @Min(0) @Max(Number.MAX_SAFE_INTEGER) salePriceMinor!: number;
  @IsOptional()
  @IsString()
  @MaxLength(64)
  @Matches(/^[\x21-\x7E]+$/)
  barcode?: string;
  @IsOptional() @IsIn(UNITS) unit?: Unit;
  @IsOptional() @IsString() @MaxLength(80) size?: string;
  @IsOptional() @IsString() @MaxLength(80) color?: string;
  @IsOptional() @IsString() @MaxLength(80) category?: string;
  @IsOptional() @IsString() @MaxLength(80) subcategory?: string;
  @IsOptional() @IsString() @MaxLength(2000) description?: string;
  @IsOptional() @IsInt() @Min(0) @Max(1000000000) quantity?: number;
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(Number.MAX_SAFE_INTEGER)
  unitCostMinor?: number;
}
class ImportDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => ImportRowDto)
  rows!: ImportRowDto[];
}

@Controller('shops/:shopId/product-import')
@UseGuards(AuthGuard)
export class ImportController {
  constructor(
    private readonly access: ShopAccessService,
    private readonly imports: ImportService,
    private readonly events: ShopEventsService,
  ) {}
  @Post() async run(
    @Param('shopId', ParseUUIDPipe) shop: string,
    @Req() req: UserRequest,
    @Headers('idempotency-key') key: string,
    @Body() body: ImportDto,
  ) {
    await this.access.requireMembership(req.userId, shop, 'catalog');
    if (body.rows.some((row) => row.quantity))
      await this.access.requireMembership(req.userId, shop, 'receive');
    const result = await this.imports.import(shop, req.userId, key, body.rows);
    this.events.emit(shop, 'catalog.updated');
    return result;
  }
}
