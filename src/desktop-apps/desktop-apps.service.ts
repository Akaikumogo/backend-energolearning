import {
  BadRequestException,
  Injectable,
  NotFoundException,
  OnModuleInit,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { createHash } from 'crypto';
import * as fs from 'fs';
import { join } from 'path';
import { Repository } from 'typeorm';
import {
  DesktopApp,
  DesktopAppRelease,
  DesktopAppSlug,
} from '../database/entities/desktop-app.entity';

const KNOWN_SLUGS: DesktopAppSlug[] = [
  'exam-desktop',
  'support',
  'energoidagent',
];

const APP_META: Record<
  DesktopAppSlug,
  { name: string; description: string }
> = {
  'exam-desktop': {
    name: 'ElektroLearn Imtihon',
    description: 'Attestatsiya imtihoni (proctor) desktop ilovasi',
  },
  support: {
    name: 'Filial Support',
    description: 'Filial support desktop ilovasi',
  },
  energoidagent: {
    name: 'Energo ID Agent',
    description: 'Energo ID Windows agent',
  },
};

const SEMVER = /^\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?$/;

function assertSlug(value: string): DesktopAppSlug {
  if (!KNOWN_SLUGS.includes(value as DesktopAppSlug)) {
    throw new BadRequestException(
      `Noto‘g‘ri ilova: ${value}. Ruxsat: ${KNOWN_SLUGS.join(', ')}`,
    );
  }
  return value as DesktopAppSlug;
}

function compareSemver(a: string, b: string): number {
  const pa = a.split(/[+-]/)[0].split('.').map((n) => Number(n) || 0);
  const pb = b.split(/[+-]/)[0].split('.').map((n) => Number(n) || 0);
  for (let i = 0; i < 3; i += 1) {
    const d = (pa[i] || 0) - (pb[i] || 0);
    if (d !== 0) return d;
  }
  return 0;
}

function sha512Base64(filePath: string): string {
  const hash = createHash('sha512');
  hash.update(fs.readFileSync(filePath));
  return hash.digest('base64');
}

function ensureDir(dir: string) {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
}

@Injectable()
export class DesktopAppsService implements OnModuleInit {
  constructor(
    @InjectRepository(DesktopApp)
    private readonly apps: Repository<DesktopApp>,
    @InjectRepository(DesktopAppRelease)
    private readonly releases: Repository<DesktopAppRelease>,
  ) {}

  async onModuleInit() {
    for (const slug of KNOWN_SLUGS) {
      const existing = await this.apps.findOne({ where: { slug } });
      if (existing) continue;
      const meta = APP_META[slug];
      await this.apps.save(
        this.apps.create({
          slug,
          name: meta.name,
          description: meta.description,
          isActive: true,
        }),
      );
    }
  }

  async listAdmin() {
    const rows = await this.apps.find({ order: { name: 'ASC' } });
    return rows.map((row) => this.toAdminDto(row));
  }

  async getAdmin(slugRaw: string) {
    const app = await this.requireApp(slugRaw);
    const history = await this.releases.find({
      where: { slug: app.slug },
      order: { createdAt: 'DESC' },
      take: 20,
    });
    return {
      ...this.toAdminDto(app),
      releases: history.map((r) => ({
        id: r.id,
        version: r.version,
        releaseNotes: r.releaseNotes,
        installerUrl: r.installerUrl,
        installerFileName: r.installerFileName,
        installerSize: Number(r.installerSize),
        publishedAt: r.createdAt,
      })),
    };
  }

  async publish(opts: {
    slug: string;
    version: string;
    releaseNotes?: string | null;
    installer: Express.Multer.File;
    blockmap?: Express.Multer.File | null;
    publishedBy?: string | null;
  }) {
    const slug = assertSlug(opts.slug);
    const version = String(opts.version || '').trim();
    if (!SEMVER.test(version)) {
      throw new BadRequestException(
        'Versiya semver bo‘lishi kerak (masalan: 1.2.6)',
      );
    }
    if (!opts.installer?.path && !opts.installer?.buffer) {
      throw new BadRequestException('Installer fayl yuklanmadi');
    }

    const app = await this.requireApp(slug);
    if (app.currentVersion && compareSemver(version, app.currentVersion) <= 0) {
      throw new BadRequestException(
        `Yangi versiya (${version}) joriyidan (${app.currentVersion}) katta bo‘lishi kerak`,
      );
    }

    const dup = await this.releases.findOne({ where: { slug, version } });
    if (dup) {
      throw new BadRequestException(`${slug} ${version} allaqachon mavjud`);
    }

    const dir = join(process.cwd(), 'uploads', 'desktop-apps', slug, version);
    ensureDir(dir);

    const originalName = opts.installer.originalname || `installer-${version}.exe`;
    const safeName = originalName.replace(/[^\w.\- ()\[\]]+/g, '_');
    const destInstaller = join(dir, safeName);

    if (opts.installer.path && fs.existsSync(opts.installer.path)) {
      fs.renameSync(opts.installer.path, destInstaller);
    } else if (opts.installer.buffer) {
      fs.writeFileSync(destInstaller, opts.installer.buffer);
    } else {
      throw new BadRequestException('Installer fayl saqlanmadi');
    }

    const size = fs.statSync(destInstaller).size;
    const sha512 = sha512Base64(destInstaller);
    const installerUrl = `/uploads/desktop-apps/${slug}/${version}/${safeName}`;

    let blockmapUrl: string | null = null;
    if (opts.blockmap?.path || opts.blockmap?.buffer) {
      const blockName = `${safeName}.blockmap`;
      const destBlock = join(dir, blockName);
      if (opts.blockmap.path && fs.existsSync(opts.blockmap.path)) {
        fs.renameSync(opts.blockmap.path, destBlock);
      } else if (opts.blockmap.buffer) {
        fs.writeFileSync(destBlock, opts.blockmap.buffer);
      }
      if (fs.existsSync(destBlock)) {
        blockmapUrl = `/uploads/desktop-apps/${slug}/${version}/${blockName}`;
      }
    }

    const yml = this.buildLatestYml({
      version,
      fileName: safeName,
      size,
      sha512,
      releaseDate: new Date(),
    });
    fs.writeFileSync(join(dir, 'latest.yml'), yml, 'utf8');
    // electron-updater feed ildizi: latest.yml + joriy installer/blockmap
    const feedDir = join(process.cwd(), 'uploads', 'desktop-apps', slug);
    ensureDir(feedDir);
    fs.writeFileSync(join(feedDir, 'latest.yml'), yml, 'utf8');
    fs.copyFileSync(destInstaller, join(feedDir, safeName));
    if (blockmapUrl) {
      const blockName = `${safeName}.blockmap`;
      const srcBlock = join(dir, blockName);
      if (fs.existsSync(srcBlock)) {
        fs.copyFileSync(srcBlock, join(feedDir, blockName));
      }
    }

    const release = await this.releases.save(
      this.releases.create({
        slug,
        version,
        releaseNotes: opts.releaseNotes?.trim() || null,
        installerUrl,
        installerFileName: safeName,
        installerSize: String(size),
        sha512,
        blockmapUrl,
        publishedBy: opts.publishedBy || null,
      }),
    );

    app.currentVersion = version;
    app.releaseNotes = opts.releaseNotes?.trim() || null;
    app.installerUrl = installerUrl;
    app.installerFileName = safeName;
    app.installerSize = String(size);
    app.sha512 = sha512;
    app.blockmapUrl = blockmapUrl;
    app.publishedAt = new Date();
    app.isActive = true;
    await this.apps.save(app);

    return {
      ...this.toAdminDto(app),
      releaseId: release.id,
    };
  }

  /** Public: JSON manifest */
  async getPublicManifest(slugRaw: string) {
    const app = await this.requireApp(slugRaw);
    if (!app.isActive || !app.currentVersion || !app.installerUrl) {
      throw new NotFoundException('Bu ilova uchun release yo‘q');
    }
    return {
      slug: app.slug,
      name: app.name,
      version: app.currentVersion,
      releaseNotes: app.releaseNotes,
      installerUrl: app.installerUrl,
      installerFileName: app.installerFileName,
      installerSize: app.installerSize ? Number(app.installerSize) : null,
      sha512: app.sha512,
      blockmapUrl: app.blockmapUrl,
      publishedAt: app.publishedAt,
      updateFeedUrl: `/api/desktop-apps/${app.slug}/updates`,
    };
  }

  /** Public: electron-updater latest.yml */
  async getLatestYml(slugRaw: string): Promise<string> {
    const app = await this.requireApp(slugRaw);
    if (!app.currentVersion || !app.installerFileName || !app.sha512) {
      throw new NotFoundException('latest.yml mavjud emas');
    }
    return this.buildLatestYml({
      version: app.currentVersion,
      fileName: app.installerFileName,
      size: Number(app.installerSize || 0),
      sha512: app.sha512,
      releaseDate: app.publishedAt || new Date(),
    });
  }

  resolveUpdateFile(slugRaw: string, fileName: string): string {
    const slug = assertSlug(slugRaw);
    const safe = String(fileName || '').replace(/\\/g, '/');
    if (!safe || safe.includes('..') || safe.includes('/')) {
      throw new BadRequestException('Fayl nomi yaroqsiz');
    }

    // latest.yml — joriy release
    if (safe === 'latest.yml') {
      const feed = join(
        process.cwd(),
        'uploads',
        'desktop-apps',
        slug,
        'latest.yml',
      );
      if (fs.existsSync(feed)) return feed;
      throw new NotFoundException('latest.yml topilmadi');
    }

    // Avval feed ildizida, keyin versiya papkalarida qidiramiz
    const rootCandidate = join(
      process.cwd(),
      'uploads',
      'desktop-apps',
      slug,
      safe,
    );
    if (fs.existsSync(rootCandidate)) return rootCandidate;

    const versionsDir = join(process.cwd(), 'uploads', 'desktop-apps', slug);
    if (!fs.existsSync(versionsDir)) {
      throw new NotFoundException('Fayl topilmadi');
    }
    for (const entry of fs.readdirSync(versionsDir)) {
      const candidate = join(versionsDir, entry, safe);
      if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
        return candidate;
      }
    }
    throw new NotFoundException('Fayl topilmadi');
  }

  private buildLatestYml(input: {
    version: string;
    fileName: string;
    size: number;
    sha512: string;
    releaseDate: Date;
  }): string {
    const releaseDate = input.releaseDate.toISOString();
    // YAML: fayl nomida bo‘sh joy bo‘lsa quote
    const quoted =
      /[\s:]/.test(input.fileName) ? JSON.stringify(input.fileName) : input.fileName;
    return [
      `version: ${input.version}`,
      `files:`,
      `  - url: ${quoted}`,
      `    sha512: ${input.sha512}`,
      `    size: ${input.size}`,
      `path: ${quoted}`,
      `sha512: ${input.sha512}`,
      `releaseDate: '${releaseDate}'`,
      '',
    ].join('\n');
  }

  private async requireApp(slugRaw: string): Promise<DesktopApp> {
    const slug = assertSlug(slugRaw);
    const app = await this.apps.findOne({ where: { slug } });
    if (!app) throw new NotFoundException(`Ilova topilmadi: ${slug}`);
    return app;
  }

  private toAdminDto(app: DesktopApp) {
    return {
      id: app.id,
      slug: app.slug,
      name: app.name,
      description: app.description,
      currentVersion: app.currentVersion,
      releaseNotes: app.releaseNotes,
      installerUrl: app.installerUrl,
      installerFileName: app.installerFileName,
      installerSize: app.installerSize ? Number(app.installerSize) : null,
      sha512: app.sha512,
      blockmapUrl: app.blockmapUrl,
      publishedAt: app.publishedAt,
      isActive: app.isActive,
      updateFeedUrl: `/api/desktop-apps/${app.slug}/updates`,
      updatedAt: app.updatedAt,
    };
  }
}
