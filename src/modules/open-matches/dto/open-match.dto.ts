import { IsUUID, IsDateString, IsInt, IsNumber, Min } from 'class-validator';

export class CreateOpenMatchDto {
  @IsUUID()
  venueId: string;

  @IsDateString()
  matchDate: string;

  @IsInt()
  @Min(2)
  totalSlots: number;

  @IsNumber()
  @Min(0)
  pricePerSlot: number;
}