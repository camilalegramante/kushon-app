import { Module } from '@nestjs/common';
import { PublisherController } from '../controllers/publisher.controller';
import { PublisherRepository } from '../../infra/repositories/publisher.repository';

@Module({
  controllers: [PublisherController],
  providers: [PublisherRepository],
  exports: [PublisherRepository],
})
export class PublisherModule {}