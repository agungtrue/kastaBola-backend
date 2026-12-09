import { IsBoolean } from 'class-validator';

export class ToggleRegistrationLockDto {
  @IsBoolean()
  isRegistrationLocked: boolean;
}