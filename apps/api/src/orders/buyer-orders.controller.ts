import { Body, Controller, Get, Post, Req, UseGuards } from '@nestjs/common';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsUUID } from 'class-validator';
import { BuyerAuthGuard, BuyerRequest } from '../customers/buyer-auth.guard';
import { OrdersService } from './orders.service';

class ClaimOrdersDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(50)
  @IsUUID('4', { each: true })
  checkoutKeys!: string[];
}

@Controller('buyer/orders')
@UseGuards(BuyerAuthGuard)
export class BuyerOrdersController {
  constructor(private readonly orders: OrdersService) {}
  @Get() list(@Req() req: BuyerRequest) {
    return this.orders.buyerOrders(req.buyerId);
  }
  @Post('claim') claim(@Req() req: BuyerRequest, @Body() body: ClaimOrdersDto) {
    return this.orders.claimForBuyer(req.buyerId, body.checkoutKeys);
  }
}
