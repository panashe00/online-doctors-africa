import {
  Body,
  Controller,
  Get,
  Headers,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiCreatedResponse, ApiOkResponse, ApiQuery, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { Roles } from '../identity/permissions';
import { OriginGuard, type AuthRequest } from '../identity/session-auth.guard';
import { StartPaymentDto } from '../payments/payment.dto';
import {
  CreateOrderDto,
  OrderResultDto,
  OrdersListDto,
  PharmacyListDto,
  QuoteItemsDto,
  QuoteOrderDto,
  UpdateOrderStatusDto,
  OrderPaymentResultDto,
} from './orders.dto';
import { OrdersService } from './orders.service';

@ApiTags('orders')
@Controller('orders')
export class OrdersController {
  constructor(private readonly orders: OrdersService) {}
  @Get('mine')
  @Roles(Role.patient)
  @ApiOkResponse({ type: OrdersListDto })
  mine(@Req() req: AuthRequest) {
    return this.orders.mine(req.principal!);
  }
  @Get('entity')
  @Roles(Role.entity_admin)
  @ApiOkResponse({ type: OrdersListDto })
  entity(@Req() req: AuthRequest) {
    return this.orders.entityOrders(req.principal!);
  }
  @Get('pharmacies')
  @Roles(Role.patient)
  @ApiQuery({ name: 'prescriptionId' })
  @ApiOkResponse({ type: PharmacyListDto })
  pharmacies(
    @Req() req: AuthRequest,
    @Query('prescriptionId', ParseUUIDPipe) prescriptionId: string
  ) {
    return this.orders.pharmacies(req.principal!, prescriptionId);
  }
  @Post()
  @Roles(Role.patient)
  @UseGuards(OriginGuard)
  @ApiCreatedResponse({ type: OrderResultDto })
  create(
    @Req() req: AuthRequest,
    @Headers('idempotency-key') key: string,
    @Body() body: CreateOrderDto
  ) {
    return this.orders.create(req.principal!, key, body);
  }
  @Get(':id')
  @Roles(Role.patient, Role.entity_admin)
  @ApiOkResponse({ type: OrderResultDto })
  get(@Req() req: AuthRequest, @Param('id', ParseUUIDPipe) id: string) {
    return this.orders.get(req.principal!, id);
  }
  @Get(':id/quote-items')
  @Roles(Role.entity_admin)
  @ApiOkResponse({ type: QuoteItemsDto })
  quoteItems(@Req() req: AuthRequest, @Param('id', ParseUUIDPipe) id: string) {
    return this.orders.quoteItems(req.principal!, id);
  }
  @Post(':id/quote')
  @Roles(Role.entity_admin)
  @UseGuards(OriginGuard)
  @ApiCreatedResponse({ type: OrderResultDto })
  quote(
    @Req() req: AuthRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Headers('idempotency-key') key: string,
    @Body() body: QuoteOrderDto
  ) {
    return this.orders.quote(req.principal!, key, id, body);
  }
  @Post(':id/accept-quote')
  @Roles(Role.patient)
  @UseGuards(OriginGuard)
  @ApiCreatedResponse({ type: OrderResultDto })
  acceptQuote(
    @Req() req: AuthRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Headers('idempotency-key') key: string
  ) {
    return this.orders.acceptQuote(req.principal!, key, id);
  }
  @Post(':id/pay')
  @Roles(Role.patient)
  @UseGuards(OriginGuard)
  @ApiCreatedResponse({ type: OrderPaymentResultDto })
  pay(
    @Req() req: AuthRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Headers('idempotency-key') key: string,
    @Body() body: StartPaymentDto
  ) {
    return this.orders.pay(req.principal!, key, id, body);
  }
  @Post(':id/status')
  @Roles(Role.entity_admin)
  @UseGuards(OriginGuard)
  @ApiCreatedResponse({ type: OrderResultDto })
  status(
    @Req() req: AuthRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Headers('idempotency-key') key: string,
    @Body() body: UpdateOrderStatusDto
  ) {
    return this.orders.updateStatus(req.principal!, key, id, body.status);
  }
}
