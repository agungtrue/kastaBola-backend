import { IsInt, IsOptional, Min } from 'class-validator';
import { Type } from 'class-transformer';

export class UpdateEventFinancialsDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  pitchCost?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  refereeFee?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  photographerFee?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  otherCosts?: number;
}