import { IsString, IsEnum, IsOptional } from 'class-validator';
import { InvoiceStatus } from '../../../common/enums/subscription.enum.js';

export class PaymentWebhookDto {
  @IsString()
  invoiceNumber: string;

  @IsEnum(InvoiceStatus)
  status: InvoiceStatus;

  @IsOptional()
  @IsString()
  paymentGatewayTxId?: string;
}