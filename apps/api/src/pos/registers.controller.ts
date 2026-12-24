import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Req,
  UseGuards,
} from '@nestjs/common';
import { IsBoolean, IsString, MaxLength, MinLength } from 'class-validator';
import { AuthGuard, UserRequest } from '../auth/auth.guard';
import { ShopAccessService } from '../shops/shop-access.service';
import { RegistersService } from './registers.service';

class CreateRegisterDto {
  @IsString() @MinLength(1) @MaxLength(60) name!: string;
}
class UpdateRegisterDto extends CreateRegisterDto {
  @IsBoolean() active!: boolean;
}

@Controller('shops/:shopId/pos/registers')
@UseGuards(AuthGuard)
export class RegistersController {
  constructor(
    private readonly access: ShopAccessService,
    private readonly registers: RegistersService,
  ) {}
  private async owner(userId: string, shop: string) {
    const m = await this.access.requireMembership(userId, shop, 'read');
    if (m.role !== 'owner') throw new ForbiddenException();
  }
  @Get() async list(
    @Param('shopId', ParseUUIDPipe) shop: string,
    @Req() req: UserRequest,
  ) {
    await this.access.requireMembership(req.userId, shop, 'sell');
    return this.registers.list(shop);
  }
  @Post() async create(
    @Param('shopId', ParseUUIDPipe) shop: string,
    @Req() req: UserRequest,
    @Body() body: CreateRegisterDto,
  ) {
    await this.owner(req.userId, shop);
    return this.registers.create(shop, body.name);
  }
  @Put(':id') async update(
    @Param('shopId', ParseUUIDPipe) shop: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: UserRequest,
    @Body() body: UpdateRegisterDto,
  ) {
    await this.owner(req.userId, shop);
    return this.registers.update(shop, id, body.name, body.active);
  }
}
