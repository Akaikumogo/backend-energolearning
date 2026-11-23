import {
  Controller,
  Get,
  Param,
  Res,
  StreamableFile,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { createReadStream } from 'fs';
import { basename } from 'path';
import { DesktopAppsService } from './desktop-apps.service';

@ApiTags('Desktop Apps (public updates)')
@Controller('desktop-apps')
export class DesktopAppsPublicController {
  constructor(private readonly apps: DesktopAppsService) {}

  @Get(':slug/latest')
  @ApiOperation({ summary: 'Joriy versiya JSON (ilovalar tekshiradi)' })
  latest(@Param('slug') slug: string) {
    return this.apps.getPublicManifest(slug);
  }

  @Get(':slug/updates/latest.yml')
  @ApiOperation({ summary: 'electron-updater latest.yml' })
  async latestYml(
    @Param('slug') slug: string,
    @Res({ passthrough: true }) res: Response,
  ) {
    const yml = await this.apps.getLatestYml(slug);
    res.setHeader('Content-Type', 'text/yaml; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    return yml;
  }

  @Get(':slug/updates/:fileName')
  @ApiOperation({ summary: 'Update fayl (installer / blockmap / yml)' })
  async file(
    @Param('slug') slug: string,
    @Param('fileName') fileName: string,
    @Res({ passthrough: true }) res: Response,
  ) {
    if (fileName === 'latest.yml') {
      const yml = await this.apps.getLatestYml(slug);
      res.setHeader('Content-Type', 'text/yaml; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store');
      return yml;
    }
    const abs = this.apps.resolveUpdateFile(slug, fileName);
    const name = basename(abs);
    res.setHeader('Content-Type', 'application/octet-stream');
    res.setHeader('Content-Disposition', `attachment; filename="${name}"`);
    res.setHeader('Cache-Control', 'public, max-age=3600');
    return new StreamableFile(createReadStream(abs));
  }
}
