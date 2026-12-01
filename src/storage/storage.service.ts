import 'multer';
import { Injectable, BadRequestException } from '@nestjs/common';
import {
  S3Client,
  PutObjectCommand,
  DeleteObjectCommand,
} from '@aws-sdk/client-s3';
import sharp from 'sharp';
import { fileTypeFromBuffer } from 'file-type';
import { randomUUID } from 'crypto';

export type ImagePreset =
  | 'AVATAR'
  | 'LOGO'
  | 'PROFILE_BANNER'
  | 'EVENT_BANNER'
  | 'PAYMENT_PROOF'
  | 'GALLERY';

@Injectable()
export class StorageService {
  private readonly s3: S3Client;
  private readonly bucket = process.env.DO_SPACES_BUCKET!;
  private readonly cdnBaseUrl = process.env.DO_SPACES_CDN_URL!.replace(
    /\/+$/,
    '',
  );

  constructor() {
    this.s3 = new S3Client({
      region: process.env.DO_SPACES_REGION || 'sgp1',
      endpoint: process.env.DO_SPACES_ENDPOINT!,
      credentials: {
        accessKeyId: process.env.DO_SPACES_KEY!,
        secretAccessKey: process.env.DO_SPACES_SECRET!,
      },
    });
  }

  async uploadImage(
    file: Express.Multer.File,
    folder: string,
    preset: ImagePreset,
  ): Promise<{ url: string; key: string }> {
    if (!file || !file.buffer) {
      throw new BadRequestException('File gambar wajib diunggah.');
    }

    // 1. Validasi magic bytes (isi file asli, bukan cuma ekstensi)
    const detected = await fileTypeFromBuffer(file.buffer);
    const allowedMimes = ['image/jpeg', 'image/png', 'image/webp'];

    if (!detected || !allowedMimes.includes(detected.mime)) {
      throw new BadRequestException(
        'Format gambar tidak valid. Gunakan JPG, PNG, atau WEBP.',
      );
    }

    // 2. Proses & kompres via sharp (auto-rotate EXIF + strip GPS metadata)
    let pipeline = sharp(file.buffer).rotate();

    switch (preset) {
      case 'AVATAR':
      case 'LOGO':
        pipeline = pipeline.resize(400, 400, { fit: 'cover' });
        break;
      case 'PROFILE_BANNER':
        pipeline = pipeline.resize(1200, 400, { fit: 'cover' });
        break;
      case 'EVENT_BANNER':
        pipeline = pipeline.resize(1280, 720, {
          fit: 'inside',
          withoutEnlargement: true,
        });
        break;
      case 'PAYMENT_PROOF':
        pipeline = pipeline.resize(1200, undefined, {
          fit: 'inside',
          withoutEnlargement: true,
        });
        break;
      case 'GALLERY':
        pipeline = pipeline.resize(1600, 1600, {
          fit: 'inside',
          withoutEnlargement: true,
        });
        break;
    }

    const webpBuffer = await pipeline.webp({ quality: 82 }).toBuffer();

    // 3. Upload ke DO Spaces dengan Cache-Control immutable
    const cleanFolder = folder.replace(/^\/+|\/+$/g, '');
    const key = `${cleanFolder}/${randomUUID()}.webp`;

    await this.s3.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: key,
        Body: webpBuffer,
        ContentType: 'image/webp',
        ACL: 'public-read',
        CacheControl: 'public, max-age=31536000, immutable',
      }),
    );

    return {
      key,
      url: `${this.cdnBaseUrl}/${key}`,
    };
  }

  async deleteByUrl(fileUrl?: string | null): Promise<void> {
    if (!fileUrl || !fileUrl.startsWith(this.cdnBaseUrl)) return;
    const key = fileUrl.replace(`${this.cdnBaseUrl}/`, '');
    if (!key) return;

    await this.s3.send(
      new DeleteObjectCommand({
        Bucket: this.bucket,
        Key: key,
      }),
    );
  }
}