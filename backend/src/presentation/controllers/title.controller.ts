import {
  Body,
  Controller,
  Delete,
  Get,
  Logger,
  Param,
  Post,
  Put,
  UploadedFiles,
} from '@nestjs/common';
import { CreateTitleDto } from '../../application/dtos/create-title.dto';
import { UpdateTitleDto } from '../../application/dtos/update-title.dto';
import { TitleRepository } from '../../infra/repositories/title.repository';
import { AdminOnly } from '../guards/admin.guard';
import { CoverUpload } from '../interceptors/cover-upload.interceptor';
import { JsonDataPipe, type JsonData } from '../pipes/json-data.pipe';

@Controller('titles')
export class TitleController {
  private readonly logger = new Logger(TitleController.name);

  constructor(private readonly titleRepository: TitleRepository) {}

  @Post()
  @AdminOnly()
  @CoverUpload()
  async create(
    @Body(new JsonDataPipe(CreateTitleDto))
    createTitleDto: JsonData<CreateTitleDto>,
    @UploadedFiles() files?: Express.Multer.File[],
  ) {
    const covers = coverPaths(files);
    try {
      const title = await this.titleRepository.create({
        ...createTitleDto,
        coverImage: covers.get('mainCover') ?? createTitleDto.coverImage,
        volumes: createTitleDto.volumes.map((volume) => ({
          ...volume,
          coverImage:
            covers.get(`volume_${volume.number}`) ?? volume.coverImage,
        })),
      });
      return {
        success: true,
        data: title,
        message: 'Título criado com sucesso',
      };
    } catch (error) {
      return this.failure('Erro ao criar título', error);
    }
  }

  @Get()
  async findAll() {
    const titles = await this.titleRepository.findAll();
    return {
      success: true,
      data: titles,
    };
  }

  @Get(':id')
  async findOne(@Param('id') id: string) {
    const title = await this.titleRepository.findById(id);
    if (!title) {
      return {
        success: false,
        message: 'Título não encontrado',
      };
    }

    return {
      success: true,
      data: title,
    };
  }

  @Get(':id/volumes')
  async findVolumes(@Param('id') id: string) {
    const volumes = await this.titleRepository.findVolumes(id);
    return {
      success: true,
      data: volumes,
    };
  }

  @Put(':id')
  @AdminOnly()
  @CoverUpload()
  async update(
    @Param('id') id: string,
    @Body(new JsonDataPipe(UpdateTitleDto))
    updateTitleDto: JsonData<UpdateTitleDto>,
    @UploadedFiles() files?: Express.Multer.File[],
  ) {
    const covers = coverPaths(files);
    if (Object.keys(updateTitleDto).length === 0 && covers.size === 0) {
      return {
        success: false,
        message: 'Nenhum dado fornecido para atualização',
      };
    }

    try {
      const mainCover = covers.get('mainCover');
      const title = await this.titleRepository.update(id, {
        ...updateTitleDto,
        ...(mainCover && { coverImage: mainCover }),
      });

      if (!title) {
        return {
          success: false,
          message: 'Título não encontrado',
        };
      }

      covers.delete('mainCover');
      for (const [field, path] of covers) {
        const volumeNumber = Number(field.replace('volume_', ''));
        await this.titleRepository.updateVolumeCover(volumeNumber, id, path);
      }

      return {
        success: true,
        data: title,
        message: 'Título atualizado com sucesso',
      };
    } catch (error) {
      return this.failure('Erro ao atualizar título', error);
    }
  }

  @Delete(':id')
  @AdminOnly()
  async delete(@Param('id') id: string) {
    try {
      if (await this.titleRepository.hasUserProgress(id)) {
        return {
          success: false,
          message:
            'Este título não pode ser excluído porque há usuários com progresso salvo nele',
        };
      }

      if (!(await this.titleRepository.delete(id))) {
        return {
          success: false,
          message: 'Título não encontrado',
        };
      }

      return {
        success: true,
        message: 'Título excluído com sucesso',
      };
    } catch (error) {
      return this.failure('Erro ao excluir título', error);
    }
  }

  /** Explains the failures an admin can fix; logs the rest without exposing details. */
  private failure(message: string, error: { code?: string; stack?: string }) {
    if (error.code === 'P2002') {
      return {
        success: false,
        message: `${message}: já existe um título com nome igual ou equivalente nesta editora`,
      };
    }
    if (error.code === 'P2003') {
      return { success: false, message: `${message}: editora não encontrada` };
    }
    this.logger.error(message, error.stack);
    return { success: false, message };
  }
}

/** Form field name -> path stored in the database. */
function coverPaths(files: Express.Multer.File[] = []): Map<string, string> {
  return new Map(
    files.map((file) => [file.fieldname, `/uploads/${file.filename}`]),
  );
}
