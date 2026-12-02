import { AuthModule } from '../auth/auth.module';
import { WorkoutAdminGuard } from '../treinos/workout-admin.guard';
import { VideoThumbnailService } from './video-thumbnail.service';
import { Module } from '@nestjs/common';
import { UploadController } from './upload.controller';
import { UploadService } from './upload.service';
import { SupabaseService } from '../common/supabase.service';

@Module({
  imports: [AuthModule],
  controllers: [UploadController],
  providers: [UploadService, SupabaseService, VideoThumbnailService, WorkoutAdminGuard],
})
export class UploadModule {}
