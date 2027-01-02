import {
  BadRequestException,
  Injectable,
  InternalServerErrorException,
} from '@nestjs/common';
import { v2 as cloudinary } from 'cloudinary';

const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const ALLOWED_VIDEO_TYPES = ['video/mp4'];
const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5MB
const MAX_VIDEO_BYTES = 20 * 1024 * 1024; // 20MB

@Injectable()
export class UploadsService {
  constructor() {
    if (process.env.CLOUDINARY_URL) {
      cloudinary.config({ cloudinary_url: process.env.CLOUDINARY_URL });
    }
  }

  async uploadFile(file: Express.Multer.File): Promise<{ url: string; type: 'IMAGE' | 'VIDEO' }> {
    if (!file) {
      throw new BadRequestException({
        code: 'FILE_REQUIRED',
        message: 'Vui lòng chọn file tải lên',
      });
    }

    const isImage = ALLOWED_IMAGE_TYPES.includes(file.mimetype);
    const isVideo = ALLOWED_VIDEO_TYPES.includes(file.mimetype);

    if (!isImage && !isVideo) {
      throw new BadRequestException({
        code: 'INVALID_FILE_TYPE',
        message: 'Chỉ chấp nhận ảnh JPEG/PNG/WEBP hoặc video MP4',
      });
    }

    if (isImage && file.size > MAX_IMAGE_BYTES) {
      throw new BadRequestException({
        code: 'IMAGE_TOO_LARGE',
        message: 'Dung lượng ảnh tối đa 5MB',
      });
    }

    if (isVideo && file.size > MAX_VIDEO_BYTES) {
      throw new BadRequestException({
        code: 'VIDEO_TOO_LARGE',
        message: 'Dung lượng video tối đa 20MB',
      });
    }

    if (!process.env.CLOUDINARY_URL) {
      throw new InternalServerErrorException({
        code: 'CLOUDINARY_NOT_CONFIGURED',
        message: 'Chưa cấu hình CLOUDINARY_URL trong biến môi trường',
      });
    }

    const resourceType = isVideo ? 'video' : 'image';
    const folder = isVideo ? 'reloop/evidence' : 'reloop/listings';

    const result = await new Promise<{ secure_url: string }>((resolve, reject) => {
      const stream = cloudinary.uploader.upload_stream(
        {
          folder,
          resource_type: resourceType,
          transformation: isImage ? [{ quality: 'auto', fetch_format: 'auto' }] : undefined,
        },
        (error, uploaded) => {
          if (error || !uploaded) {
            return reject(error ?? new Error('Upload thất bại'));
          }
          resolve(uploaded);
        },
      );
      stream.end(file.buffer);
    });

    return {
      url: result.secure_url,
      type: isVideo ? 'VIDEO' : 'IMAGE',
    };
  }
}
