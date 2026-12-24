import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { AccountType } from '../../../common/enums/identity.enum.js';

@Injectable()
export class StaffGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest();
    if (request.user?.accountType !== AccountType.STAFF) {
      throw new ForbiddenException('Akses khusus staf/admin portal KastaBola.');
    }
    return true;
  }
}