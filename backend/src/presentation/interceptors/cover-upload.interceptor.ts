import {
  applyDecorators,
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
  UseInterceptors,
} from '@nestjs/common';
import { AnyFilesInterceptor } from '@nestjs/platform-express';
import { rm } from 'fs/promises';
import { catchError, mergeMap, Observable } from 'rxjs';
import { coverUploadOptions } from '../../infra/config/multer.config';

type UploadRequest = { files?: Express.Multer.File[] };

/** Deletes the files of a request that failed, so rejected uploads leave nothing behind. */
@Injectable()
export class DiscardFailedUploadsInterceptor implements NestInterceptor {
  intercept(
    context: ExecutionContext,
    next: CallHandler<{ success: boolean }>,
  ): Observable<{ success: boolean }> {
    const { files = [] } = context.switchToHttp().getRequest<UploadRequest>();
    const discard = () =>
      Promise.all(files.map((file) => rm(file.path, { force: true })));

    return next.handle().pipe(
      mergeMap(async (response) => {
        if (!response.success) await discard();
        return response;
      }),
      catchError(async (error) => {
        await discard();
        throw error;
      }),
    );
  }
}

/** Receives title cover images; see coverUploadOptions for what is accepted. */
export const CoverUpload = () =>
  applyDecorators(
    UseInterceptors(
      AnyFilesInterceptor(coverUploadOptions),
      DiscardFailedUploadsInterceptor,
    ),
  );
