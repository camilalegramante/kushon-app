import { Body, Controller, Get, Post } from '@nestjs/common';
import { CreatePublisherDto } from '../../application/dtos/create-publisher.dto';
import { PublisherRepository } from '../../infra/repositories/publisher.repository';
import { AdminOnly } from '../guards/admin.guard';

@Controller('publishers')
export class PublisherController {
  constructor(private readonly publisherRepository: PublisherRepository) {}

  @Get()
  async findAll() {
    const publishers = await this.publisherRepository.findAll();
    return {
      success: true,
      data: publishers,
    };
  }

  @Post()
  @AdminOnly()
  async create(@Body() createPublisherDto: CreatePublisherDto) {
    try {
      const publisher =
        await this.publisherRepository.create(createPublisherDto);
      return {
        success: true,
        data: publisher,
        message: 'Editora criada com sucesso',
      };
    } catch (error) {
      if ((error as { code?: string }).code === 'P2002') {
        return {
          success: false,
          message: 'Já existe uma editora com este nome',
        };
      }
      throw error;
    }
  }
}
