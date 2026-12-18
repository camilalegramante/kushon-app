import { BadRequestException } from '@nestjs/common';
import { MulterOptions } from '@nestjs/platform-express/multer/interfaces/multer-options.interface';
import { randomUUID } from 'crypto';
import { mkdirSync } from 'fs';
import { diskStorage } from 'multer';
import { join } from 'path';

// The saved extension comes from this list, never from the client's file name:
// it decides the Content-Type the file is later served with.
const EXTENSIONS = new Map([
  ['image/jpeg', '.jpg'],
  ['image/png', '.png'],
  ['image/gif', '.gif'],
  ['image/webp', '.webp'],
]);

const COVER_FIELD = /^(mainCover|volume_[1-9]\d*)$/;

export const MAX_COVER_BYTES = 5 * 1024 * 1024;

/** UPLOADS_DIR is set by the tests so they never write to the real folder. */
export function getUploadsDir(): string {
  return process.env.UPLOADS_DIR || join(process.cwd(), 'uploads');
}

/** Accepts `mainCover` and `volume_<number>` images. */
export const coverUploadOptions: MulterOptions = {
  storage: diskStorage({
    destination: (req, file, cb) => {
      const dir = getUploadsDir();
      mkdirSync(dir, { recursive: true });
      cb(null, dir);
    },
    filename: (req, file, cb) => {
      cb(null, `${file.fieldname}-${randomUUID()}${EXTENSIONS.get(file.mimetype)}`);
    },
  }),
  fileFilter: (req, file, cb) => {
    if (!COVER_FIELD.test(file.fieldname)) {
      cb(new BadRequestException('Campo de arquivo inválido'), false);
    } else if (!EXTENSIONS.has(file.mimetype)) {
      cb(
        new BadRequestException(
          'Apenas imagens JPG, PNG, GIF ou WebP são permitidas',
        ),
        false,
      );
    } else {
      cb(null, true);
    }
  },
  limits: {
    fileSize: MAX_COVER_BYTES,
    // The admin form allows 200 volumes, plus the main cover.
    files: 201,
  },
};
