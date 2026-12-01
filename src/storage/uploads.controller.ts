import 'multer';
import {
  Controller,
  Post,
  Query,
  UseGuards,
  UseInterceptors,
  UploadedFile,
  BadRequestException,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';
import { JwtAuthGuard } from '../modules/auth/guards/jwt-auth.guard.js';
import { StorageService, ImagePreset } from './storage.service.js';

export type UploadCategory =
  | 'PLAYER_AVATAR'
  | 'PLAYER_BANNER'
  | 'TEAM_LOGO'
  | 'TEAM_BANNER'
  | 'ORGANIZER_LOGO'
  | 'ORGANIZER_BANNER'
  | 'EVENT_BANNER'
  | 'PAYMENT_PROOF'
  | 'GALLERY';

const CATEGORY_MAP: Record<
  UploadCategory,
  { folder: string; preset: ImagePreset }
> = {
  PLAYER_AVATAR: {
    folder: 'avatars/players',
    preset: 'AVATAR',
  },
  PLAYER_BANNER: {
    folder: 'banners/players',
    preset: 'PROFILE_BANNER',
  },
  TEAM_LOGO: {
    folder: 'logos/teams',
    preset: 'LOGO',
  },
  TEAM_BANNER: {
    folder: 'banners/teams',
    preset: 'PROFILE_BANNER',
  },
  ORGANIZER_LOGO: {
    folder: 'logos/organizers',
    preset: 'LOGO',
  },
  ORGANIZER_BANNER: {
    folder: 'banners/organizers',
    preset: 'PROFILE_BANNER',
  },
  EVENT_BANNER: {
    folder: 'banners/events',
    preset: 'EVENT_BANNER',
  },
  PAYMENT_PROOF: {
    folder: 'invoices/proofs',
    preset: 'PAYMENT_PROOF',
  },
  GALLERY: {
    folder: 'gallery',
    preset: 'GALLERY',
  },
};

@Controller('uploads')
@UseGuards(JwtAuthGuard)
export class UploadsController {
  constructor(private readonly storageService: StorageService) {}

  @Post('image')
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: { fileSize: 10 * 1024 * 1024 }, // Maks 10 MB sebelum kompresi
    }),
  )
  async uploadImage(
    @UploadedFile() file: Express.Multer.File,
    @Query('category') category: UploadCategory,
  ) {
    const config = CATEGORY_MAP[category];
    if (!config) {
      throw new BadRequestException(
        `Kategori upload tidak valid. Pilihan: ${Object.keys(CATEGORY_MAP).join(', ')}.`,
      );
    }

    const result = await this.storageService.uploadImage(
      file,
      config.folder,
      config.preset,
    );

    return {
      message: 'Gambar berhasil diunggah.',
      data: result,
    };
  }
}