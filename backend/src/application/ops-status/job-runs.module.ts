import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { JobRunEntity } from '../../infrastructure/database/entities/job-run.entity';
import { JobRunRecorder } from './job-run.recorder';

@Module({
  imports: [TypeOrmModule.forFeature([JobRunEntity])],
  providers: [JobRunRecorder],
  exports: [JobRunRecorder],
})
export class JobRunsModule {}
