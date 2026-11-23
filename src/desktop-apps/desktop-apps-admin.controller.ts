import {
  BadRequestException,
  Controller,
  Get,
  Param,
  Post,
  Req,
  UploadedFiles,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileFieldsInterceptor } from '@nestjs/platform-express';
import {
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import type { Request } from 'express';
import { diskStorage } from 'multer';
import * as fs from 'fs';
import { extname, join } from 'path';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { Role } from '../common/enums/role.enum';
import { RolesGuard } from '../common/guards/roles.guard';
import { DesktopAppsService } from './desktop-apps.service';

const tmpDir = () => {
  const dir = join(process.cwd(), 'uploads', 'desktop-apps', '_tmp');
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  return dir;
};

const releaseUpload = FileFieldsInterceptor(
  [
    { name: 'installer', maxCount: 1 },
    { name: 'blockmap', maxCount: 1 },
  ],
  {
    storage: diskStorage({
      destination: (_req, _file, cb) => cb(null, tmpDir()),
      filename: (_req, file, cb) => {
        const unique = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
        const ext = (extname(file.originalname) || '').toLowerCase();
        cb(null, `${unique}${ext}`);
      },
    }),
    limits: { fileSize: 600 * 1024 * 1024 }, // 600MB
    fileFilter: (
      _req: Request,
      file: Express.Multer.File,
      cb: (error: Error | null, accept: boolean) => void,
    ) => {
      const name = (file.originalname || '').toLowerCase();
      if (file.fieldname === 'blockmap') {
        if (!name.endsWith('.blockmap') && !name.endsWith('.yml')) {
          cb(
            new BadRequestException('Blockmap .blockmap yoki .yml bo‘lishi kerak'),
            false,
          );
          return;
        }
        cb(null, true);
        return;
      }
      const ok =
        name.endsWith('.exe') ||
        name.endsWith('.msi') ||
        name.endsWith('.zip') ||
        name.endsWith('.nupkg') ||
        file.mimetype === 'application/octet-stream' ||
        file.mimetype === 'application/x-msdownload' ||
        file.mimetype === 'application/zip';
      if (!ok) {
        cb(
          new BadRequestException(
            'Installer .exe / .msi / .zip formatida bo‘lishi kerak',
          ),
          false,
        );
        return;
      }
      cb(null, true);
    },
  },
);

@ApiTags('Admin Desktop Apps')
@Controller('admin/desktop-apps')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.SUPERADMIN)
@ApiBearerAuth('bearer')
export class DesktopAppsAdminController {
  constructor(private readonly apps: DesktopAppsService) {}

  @Get()
  @ApiOperation({ summary: 'Barcha desktop ilovalar (versiya holati)' })
  list() {
    return this.apps.listAdmin();
  }

  @Get(':slug')
  @ApiOperation({ summary: 'Bitta ilova + release tarixi' })
  getOne(@Param('slug') slug: string) {
    return this.apps.getAdmin(slug);
  }

  @Post(':slug/publish')
  @UseInterceptors(releaseUpload)
  @ApiConsumes('multipart/form-data')
  @ApiOperation({
    summary: 'Yangi versiya publish (installer + optional blockmap)',
  })
  @ApiBody({
    schema: {
      type: 'object',
      required: ['version', 'installer'],
      properties: {
        version: { type: 'string', example: '1.2.6' },
        releaseNotes: { type: 'string' },
        installer: { type: 'string', format: 'binary' },
        blockmap: { type: 'string', format: 'binary' },
      },
    },
  })
  async publish(
    @Param('slug') slug: string,
    @UploadedFiles()
    files: {
      installer?: Express.Multer.File[];
      blockmap?: Express.Multer.File[];
    },
    @Req()
    req: Request & {
      user?: { id: string };
      body: { version?: string; releaseNotes?: string };
    },
  ) {
    const installer = files?.installer?.[0];
    if (!installer) throw new BadRequestException('Installer fayl majburiy');
    return this.apps.publish({
      slug,
      version: String(req.body?.version || ''),
      releaseNotes: req.body?.releaseNotes ?? null,
      installer,
      blockmap: files?.blockmap?.[0] || null,
      publishedBy: req.user?.id || null,
    });
  }
}
