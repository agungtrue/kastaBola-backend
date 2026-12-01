import { Global, Module } from '@nestjs/common';
import { StorageService } from './storage.service.js';
import { UploadsController } from './uploads.controller.js';
import { AuthModule } from '../modules/auth/auth.module.js';

@Global()
@Module({
  imports: [AuthModule],
  controllers: [UploadsController],
  providers: [StorageService],
  exports: [StorageService],
})
export class StorageModule {}
