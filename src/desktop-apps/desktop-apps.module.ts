import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import {
  DesktopApp,
  DesktopAppRelease,
} from '../database/entities/desktop-app.entity';
import { DesktopAppsAdminController } from './desktop-apps-admin.controller';
import { DesktopAppsPublicController } from './desktop-apps-public.controller';
import { DesktopAppsService } from './desktop-apps.service';

@Module({
  imports: [TypeOrmModule.forFeature([DesktopApp, DesktopAppRelease])],
  controllers: [DesktopAppsAdminController, DesktopAppsPublicController],
  providers: [DesktopAppsService],
  exports: [DesktopAppsService],
})
export class DesktopAppsModule {}
