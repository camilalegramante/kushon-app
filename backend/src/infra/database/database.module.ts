import { Global, Module } from '@nestjs/common';
import { PrismaService } from './prisma.service';

/** One PrismaService for the whole app. Do not list it in other modules' providers. */
@Global()
@Module({
  providers: [PrismaService],
  exports: [PrismaService],
})
export class DatabaseModule {}
