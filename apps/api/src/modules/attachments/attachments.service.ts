import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import { Injectable, Logger, NotFoundException, OnModuleInit } from '@nestjs/common';
import { Client as MinioClient } from 'minio';
import sharp from 'sharp';
import { generateShortId, type AttachmentMeta } from '@nc/shared';

const IMAGE_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif']);

@Injectable()
export class AttachmentsService implements OnModuleInit {
  private readonly logger = new Logger(AttachmentsService.name);
  private minio: MinioClient | null = null;
  private bucket: string;
  private minioReady = false;
  private localDir: string;
  private driver: 'local' | 's3' = 'local';

  constructor() {
    this.bucket = (process.env.S3_BUCKET || process.env.MINIO_BUCKET || 'roytable-attachments').trim() || 'roytable-attachments';
    this.localDir = process.env.LOCAL_STORAGE_DIR?.trim()
      ? path.resolve(process.env.LOCAL_STORAGE_DIR.trim())
      : path.resolve(process.cwd(), '../../data/uploads');

    const driverEnv = (process.env.STORAGE_DRIVER || '').toLowerCase();
    const hasExplicitS3 =
      driverEnv === 's3' ||
      driverEnv === 'minio' ||
      (Boolean(process.env.S3_ENDPOINT?.trim()) && driverEnv !== 'local');

    if (hasExplicitS3) {
      this.driver = 's3';
      try {
        this.minio = new MinioClient({
          endPoint: process.env.S3_ENDPOINT || process.env.MINIO_ENDPOINT || 'localhost',
          port: Number(process.env.S3_PORT || process.env.MINIO_PORT || 9000),
          useSSL: (process.env.S3_USE_SSL || process.env.MINIO_USE_SSL) === 'true',
          accessKey: process.env.S3_ACCESS_KEY || process.env.MINIO_ROOT_USER || '',
          secretKey: process.env.S3_SECRET_KEY || process.env.MINIO_ROOT_PASSWORD || '',
        });
      } catch {
        this.minio = null;
        this.driver = 'local';
      }
    } else {
      this.driver = 'local';
      this.minio = null;
    }
  }

  getRuntimeInfo() {
    return {
      driver: this.minio && this.minioReady ? ('s3' as const) : ('local' as const),
      configuredDriver: this.driver,
      localDir: this.localDir,
      bucket: this.bucket,
      connected: this.driver === 'local' ? true : this.minioReady,
    };
  }

  async onModuleInit(): Promise<void> {
    await fs.mkdir(this.localDir, { recursive: true }).catch(() => undefined);
    if (this.driver === 'local' || !this.minio) {
      this.logger.log(`Local filesystem attachment storage active (${this.localDir})`);
      return;
    }
    try {
      const exists = await this.minio.bucketExists(this.bucket);
      if (!exists) {
        await this.minio.makeBucket(this.bucket, 'us-east-1');
      }
      this.minioReady = true;
      this.logger.log(`S3 / Object Storage connected (bucket: ${this.bucket})`);
    } catch (err: any) {
      this.minioReady = false;
      this.logger.warn(`S3 / Object Storage unavailable (${err?.message}); using local filesystem (${this.localDir})`);
    }
  }

  private async putObject(objectKey: string, buffer: Buffer, contentType: string): Promise<void> {
    if (this.minio && this.minioReady) {
      await this.minio.putObject(this.bucket, objectKey, buffer, buffer.length, {
        'Content-Type': contentType,
      });
      return;
    }
    const targetPath = path.join(this.localDir, objectKey);
    await fs.mkdir(path.dirname(targetPath), { recursive: true });
    await fs.writeFile(targetPath, buffer);
  }

  async uploadFile(file: {
    originalname: string;
    mimetype: string;
    size: number;
    buffer: Buffer;
  }): Promise<AttachmentMeta> {
    const id = generateShortId('att');
    const safeName = file.originalname.replace(/[^a-zA-Z0-9._-]/g, '_');
    const fileKey = `uploads/${id}_${safeName}`;

    await this.putObject(fileKey, file.buffer, file.mimetype || 'application/octet-stream');

    let thumbnailUrl: string | null = null;
    if (IMAGE_MIMES.has(file.mimetype)) {
      try {
        const thumbBuf = await sharp(file.buffer)
          .resize(240, 240, { fit: 'inside', withoutEnlargement: true })
          .webp({ quality: 80 })
          .toBuffer();
        const thumbKey = `thumbnails/${id}_thumb.webp`;
        await this.putObject(thumbKey, thumbBuf, 'image/webp');
        thumbnailUrl = `/api/v1/storage/file/${thumbKey}`;
      } catch (err: any) {
        this.logger.warn(`Thumbnail generation failed for ${safeName}: ${err?.message}`);
      }
    }

    return {
      id,
      title: file.originalname,
      mimetype: file.mimetype || 'application/octet-stream',
      size: file.size,
      path: fileKey,
      url: `/api/v1/storage/file/${fileKey}`,
      thumbnailUrl,
    };
  }

  async getObjectBuffer(objectKey: string): Promise<{ buffer: Buffer; contentType: string }> {
    const cleanKey = objectKey.replace(/^\/+/, '').replace(/\.\./g, '');
    if (this.minio && this.minioReady) {
      try {
        const stat = await this.minio.statObject(this.bucket, cleanKey);
        const stream = await this.minio.getObject(this.bucket, cleanKey);
        const chunks: Buffer[] = [];
        for await (const chunk of stream) {
          chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
        }
        return {
          buffer: Buffer.concat(chunks),
          contentType: stat.metaData?.['content-type'] || 'application/octet-stream',
        };
      } catch {
        // fallback check local
      }
    }

    const localPath = path.join(this.localDir, cleanKey);
    try {
      const buffer = await fs.readFile(localPath);
      const ext = path.extname(cleanKey).toLowerCase();
      const mimeMap: Record<string, string> = {
        '.png': 'image/png',
        '.jpg': 'image/jpeg',
        '.jpeg': 'image/jpeg',
        '.webp': 'image/webp',
        '.gif': 'image/gif',
        '.pdf': 'application/pdf',
        '.json': 'application/json',
        '.csv': 'text/csv',
      };
      return {
        buffer,
        contentType: mimeMap[ext] || 'application/octet-stream',
      };
    } catch {
      throw new NotFoundException('File not found');
    }
  }
}
