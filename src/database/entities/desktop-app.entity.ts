import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

/** Desktop ilovalar katalogi (exam-desktop, support, energoidagent). */
export type DesktopAppSlug = 'exam-desktop' | 'support' | 'energoidagent';

@Entity({ name: 'desktop_apps' })
export class DesktopApp {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index({ unique: true })
  @Column({ type: 'text' })
  slug: DesktopAppSlug;

  @Column({ type: 'text' })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string | null;

  /** Hozirgi aktiv versiya (semver). Null = hali release yo‘q. */
  @Column({ type: 'text', name: 'current_version', nullable: true })
  currentVersion: string | null;

  @Column({ type: 'text', name: 'release_notes', nullable: true })
  releaseNotes: string | null;

  /** Relativ URL: /uploads/desktop-apps/... */
  @Column({ type: 'text', name: 'installer_url', nullable: true })
  installerUrl: string | null;

  @Column({ type: 'text', name: 'installer_file_name', nullable: true })
  installerFileName: string | null;

  @Column({ type: 'bigint', name: 'installer_size', nullable: true })
  installerSize: string | null;

  /** electron-updater latest.yml dagi sha512 (base64). */
  @Column({ type: 'text', name: 'sha512', nullable: true })
  sha512: string | null;

  @Column({ type: 'text', name: 'blockmap_url', nullable: true })
  blockmapUrl: string | null;

  @Column({ type: 'timestamptz', name: 'published_at', nullable: true })
  publishedAt: Date | null;

  @Column({ type: 'boolean', name: 'is_active', default: true })
  isActive: boolean;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity({ name: 'desktop_app_releases' })
export class DesktopAppRelease {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index()
  @Column({ type: 'text' })
  slug: DesktopAppSlug;

  @Column({ type: 'text' })
  version: string;

  @Column({ type: 'text', name: 'release_notes', nullable: true })
  releaseNotes: string | null;

  @Column({ type: 'text', name: 'installer_url' })
  installerUrl: string;

  @Column({ type: 'text', name: 'installer_file_name' })
  installerFileName: string;

  @Column({ type: 'bigint', name: 'installer_size' })
  installerSize: string;

  @Column({ type: 'text', name: 'sha512' })
  sha512: string;

  @Column({ type: 'text', name: 'blockmap_url', nullable: true })
  blockmapUrl: string | null;

  @Column({ type: 'uuid', name: 'published_by', nullable: true })
  publishedBy: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}
