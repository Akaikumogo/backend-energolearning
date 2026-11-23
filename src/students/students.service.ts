import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Brackets, Repository } from 'typeorm';
import { REPORTING_ROLES, Role, isOrgScopedAdminRole } from '../common/enums/role.enum';
import {
  listTashkentDays,
  parseTashkentRange,
  tashkentDayBounds,
  tashkentToday,
} from '../common/utils/tashkent-time.util';
import { OrganizationsService } from '../organizations/organizations.service';
import { UsersService } from '../users/users.service';
import { User } from '../database/entities/user.entity';
import { UserLevelCompletion } from '../database/entities/user-level-completion.entity';
import { UserQuestionAttempt } from '../database/entities/user-question-attempt.entity';
import { Level } from '../database/entities/level.entity';
import { NesEmployee } from '../database/entities/nes-employee.entity';
import { UserSession } from '../database/entities/user-session.entity';
import {
  splitSearchTokens,
  variantsForSearchToken,
} from '../common/utils/latinize-search.util';
import { extractPersonnelNumberFromLogin } from '../common/utils/personnel-number.util';
import { resolveStoredAvatarUrl } from '../common/avatar-url.util';

const BADGES = [
  { label: 'Yangi ishchi', bolts: 1 },
  { label: 'Elektrik yordamchi', bolts: 2 },
  { label: 'Elektrik mutaxassis', bolts: 3 },
  { label: 'Senior elektrik', bolts: 4 },
  { label: 'Magistral ekspert', bolts: 5 },
];

/** Heartbeat idle — online hisoblanmaydi (user-activity bilan bir xil). */
const ONLINE_THRESHOLD_MS = 2 * 60 * 1000;

@Injectable()
export class StudentsService {
  constructor(
    private readonly organizationsService: OrganizationsService,
    private readonly usersService: UsersService,
    @InjectRepository(User) private readonly userRepo: Repository<User>,
    @InjectRepository(UserLevelCompletion)
    private readonly completionRepo: Repository<UserLevelCompletion>,
    @InjectRepository(UserQuestionAttempt)
    private readonly attemptRepo: Repository<UserQuestionAttempt>,
    @InjectRepository(Level) private readonly levelRepo: Repository<Level>,
    @InjectRepository(NesEmployee)
    private readonly nesEmployeeRepo: Repository<NesEmployee>,
    @InjectRepository(UserSession)
    private readonly sessionRepo: Repository<UserSession>,
  ) {}

  async createStudent(
    _requestingUser: { id: string; role: Role; organizationIds: string[] },
    _dto: {
      email: string;
      firstName: string;
      lastName: string;
      password: string;
      organizationId?: string;
    },
  ) {
    throw new ForbiddenException(
      'Lokal xodim yaratish yopilgan. Faqat Energo ID orqali kelgan xodimlar qo‘shiladi.',
    );
  }

  async deleteStudent(
    studentId: string,
    requestingUser: { id: string; role: Role; organizationIds: string[] },
  ) {
    await this.findOne(studentId, requestingUser);
    await this.usersService.removeUser(studentId);
  }

  async findAll(
    requestingUser: { id: string; role: Role; organizationIds: string[] },
    filters: {
      orgId?: string;
      levelId?: string;
      search?: string;
      page?: number;
      limit?: number;
      /** Hierarchy UI: barcha qatorlar + engil payload */
      light?: boolean;
    },
  ) {
    const page = filters.page ?? 1;
    const limit = filters.limit ?? 10;

    const qb = this.userRepo
      .createQueryBuilder('u')
      .leftJoinAndSelect('u.organizations', 'uo')
      .leftJoinAndSelect('uo.organization', 'org')
      .where('u.role IN (:...reportingRoles)', {
        reportingRoles: [...REPORTING_ROLES],
      })
      .andWhere('u.energo_id IS NOT NULL')
      .orderBy('u.createdAt', 'DESC');

    if (isOrgScopedAdminRole(requestingUser.role)) {
      const scopedOrgIds = await this.organizationsService.getAllowedOrgIds(
        requestingUser.role,
        requestingUser.organizationIds,
      );

      // null = no filter (default-org moderator / superadmin path not used here)
      if (scopedOrgIds && scopedOrgIds.length === 0) {
        return { data: [], total: 0, page, limit };
      }
      if (scopedOrgIds) {
        qb.andWhere('org.id IN (:...modOrgIds)', { modOrgIds: scopedOrgIds });
      }
    }

    if (filters.orgId) {
      qb.andWhere('org.id = :orgId', { orgId: filters.orgId });
    }

    if (filters.search) {
      const rawTokens = splitSearchTokens(filters.search);
      rawTokens.forEach((rawToken, i) => {
        const variants = variantsForSearchToken(rawToken);
        qb.andWhere(
          new Brackets((outer) => {
            variants.forEach((token, j) => {
              const key = `searchTok${i}_${j}`;
              outer.orWhere(
                `(
                  LOWER(u.first_name) LIKE :${key}
                  OR LOWER(u.last_name) LIKE :${key}
                  OR LOWER(u.email) LIKE :${key}
                  OR LOWER(CONCAT(u.last_name, ' ', u.first_name)) LIKE :${key}
                  OR LOWER(CONCAT(u.first_name, ' ', u.last_name)) LIKE :${key}
                  OR LOWER(org.name) LIKE :${key}
                  OR EXISTS (
                    SELECT 1 FROM nes_employees nes
                    WHERE nes.user_id = u.id
                    AND (
                      LOWER(nes.login) LIKE :${key}
                      OR LOWER(nes.personnel_number) LIKE :${key}
                      OR LOWER(nes.full_name) LIKE :${key}
                      OR LOWER(COALESCE(nes.division, '')) LIKE :${key}
                      OR LOWER(COALESCE(nes.post, '')) LIKE :${key}
                    )
                  )
                )`,
                { [key]: `%${token}%` },
              );
            });
          }),
        );
      });
    }

    const light = Boolean(filters.light);
    const total = await qb.getCount();

    const users = light
      ? await qb.getMany()
      : await qb
          .skip((page - 1) * limit)
          .take(limit)
          .getMany();

    // Login/email aniq mos kelganlarni sahifa ichida birinchi qatorga (TypeORM
    // CASE/alias orderBy productionda databaseName crash beradi).
    if (filters.search && users.length > 1) {
      const primary = splitSearchTokens(filters.search)[0];
      const primaryNorm = (
        primary ? variantsForSearchToken(primary)[0] || primary : ''
      ).toLowerCase();
      if (primaryNorm) {
        const rank = (u: User) => {
          const email = (u.email || '').toLowerCase();
          if (email === primaryNorm) return 0;
          if (email.startsWith(primaryNorm)) return 1;
          if (email.includes(primaryNorm)) return 2;
          return 3;
        };
        users.sort((a, b) => {
          const d = rank(a) - rank(b);
          if (d !== 0) return d;
          const ln = (a.lastName || '').localeCompare(b.lastName || '');
          if (ln !== 0) return ln;
          return (a.firstName || '').localeCompare(b.firstName || '');
        });
      }
    }

    if (light) {
      const data = await this.toStudentSummariesLight(users, requestingUser);
      const filtered = filters.levelId
        ? data.filter((s) => s.currentLevelId === filters.levelId)
        : data;
      return {
        data: filtered,
        total: filtered.length,
        page: 1,
        limit: filtered.length,
      };
    }

    const data = await this.toStudentSummariesBatched(users, requestingUser);

    if (filters.levelId) {
      const filtered = data.filter((s) => s.currentLevelId === filters.levelId);
      return { data: filtered, total: filtered.length, page, limit };
    }

    return { data, total, page, limit };
  }

  async findOne(
    id: string,
    requestingUser: { id: string; role: Role; organizationIds: string[] },
  ) {
    const user = await this.userRepo.findOne({
      where: { id, role: In([...REPORTING_ROLES]) },
      relations: ['organizations', 'organizations.organization'],
    });
    if (!user || !user.energoId) {
      throw new NotFoundException('Xodim topilmadi');
    }

    const levels = await this.levelRepo.find({ order: { orderIndex: 'ASC' } });
    const orgIds = isOrgScopedAdminRole(requestingUser.role)
      ? await this.organizationsService.getAllowedOrgIds(
          requestingUser.role,
          requestingUser.organizationIds,
        )
      : null;

    if (isOrgScopedAdminRole(requestingUser.role)) {
      const allowed = (user.organizations ?? []).some((uo) =>
        orgIds ? orgIds.includes(uo.organization?.id ?? '') : true,
      );
      if (!allowed) throw new NotFoundException('Xodim topilmadi');
    }

    const completions = await this.completionRepo.find({
      where:
        isOrgScopedAdminRole(requestingUser.role) && orgIds && orgIds.length
          ? { userId: id, organizationId: In(orgIds) }
          : { userId: id },
    });

    // Agar xodim bir nechta organization'da bo'lsa (MODERATOR uchun ham) bu level
    // bo'yicha eng yuqori completionPercent'ni olamiz.
    const completionMap = new Map<
      string,
      { completionPercent: number; completedAt: Date | null }
    >();
    for (const c of completions) {
      const existing = completionMap.get(c.levelId);
      if (!existing || c.completionPercent > existing.completionPercent) {
        completionMap.set(c.levelId, {
          completionPercent: c.completionPercent,
          completedAt: c.completedAt,
        });
      }
    }

    const xpCount = await this.attemptRepo.count({
      where:
        isOrgScopedAdminRole(requestingUser.role) && orgIds && orgIds.length
          ? { userId: id, isCorrect: true, countsForXp: true, organizationId: In(orgIds) }
          : { userId: id, isCorrect: true, countsForXp: true },
    });
    const correctCount = await this.attemptRepo.count({
      where:
        isOrgScopedAdminRole(requestingUser.role) && orgIds && orgIds.length
          ? { userId: id, isCorrect: true, organizationId: In(orgIds) }
          : { userId: id, isCorrect: true },
    });
    const wrongCount = await this.attemptRepo.count({
      where:
        isOrgScopedAdminRole(requestingUser.role) && orgIds && orgIds.length
          ? { userId: id, isCorrect: false, organizationId: In(orgIds) }
          : { userId: id, isCorrect: false },
    });

    const uniqueCorrectQb = this.attemptRepo
      .createQueryBuilder('a')
      .select('COUNT(DISTINCT a.question_id)', 'cnt')
      .where('a.user_id = :userId', { userId: id })
      .andWhere('a.is_correct = true');
    if (isOrgScopedAdminRole(requestingUser.role) && orgIds && orgIds.length) {
      uniqueCorrectQb.andWhere('a.organization_id IN (:...orgIds)', { orgIds });
    }
    const uniqueCorrectRow = await uniqueCorrectQb.getRawOne<{ cnt: string }>();
    const uniqueCorrectQuestions = Number(uniqueCorrectRow?.cnt ?? 0);

    // Guvohnoma uchun kerak: otasining ismi, lavozim, bo‘lim, tabel raqami.
    const nes = await this.nesEmployeeRepo.findOne({
      where: { userId: id },
      select: [
        'personnelNumber',
        'division',
        'post',
        'middleName',
        'firstName',
        'lastName',
        'rawPayload',
      ],
    });
    const nesPayload = (nes?.rawPayload ?? {}) as Record<string, string>;

    const totalXp = xpCount * 10;
    const completedLevels = Array.from(completionMap.values()).filter(
      (c) => c.completionPercent >= 100,
    ).length;
    const badgeIndex = Math.min(completedLevels, BADGES.length - 1);

    const levelProgress = levels.map((level) => {
      const c = completionMap.get(level.id);
      return {
        levelId: level.id,
        title: level.title,
        orderIndex: level.orderIndex,
        completionPercent: c?.completionPercent ?? 0,
        completedAt: c?.completedAt ?? null,
      };
    });

    return {
      id: user.id,
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
      middleName: nes?.middleName?.trim() || null,
      avatarUrl: resolveStoredAvatarUrl(user.avatarUrl),
      role: user.role,
      energoId: user.energoId,
      personnelNumber:
        nes?.personnelNumber ??
        extractPersonnelNumberFromLogin(user.email) ??
        null,
      division: nes?.division?.trim() || null,
      post: nes?.post?.trim() || null,
      firstName1c:
        nesPayload.firstName1c?.trim() ||
        nes?.firstName?.trim() ||
        user.firstName,
      lastName1c:
        nesPayload.lastName1c?.trim() ||
        nes?.lastName?.trim() ||
        user.lastName,
      middleName1c:
        nesPayload.middleName1c?.trim() || nes?.middleName?.trim() || null,
      division1c:
        nesPayload.division1c?.trim() || nes?.division?.trim() || null,
      post1c: nesPayload.post1c?.trim() || nes?.post?.trim() || null,
      organizations:
        isOrgScopedAdminRole(requestingUser.role) && orgIds && orgIds.length
          ? (user.organizations ?? [])
              .filter((uo) => orgIds.includes(uo.organization?.id ?? ''))
              .map((uo) => ({
                id: uo.organization?.id,
                name: uo.organization?.name,
              }))
          : (user.organizations ?? []).map((uo) => ({
              id: uo.organization?.id,
              name: uo.organization?.name,
            })),
      totalXp,
      correctAnswers: correctCount,
      uniqueCorrectQuestions,
      completedLevels,
      totalErrors: wrongCount,
      badge: { ...BADGES[badgeIndex] },
      levelProgress,
      createdAt: user.createdAt,
      ...(await this.loadOnlinePresence([id]).then((m) => {
        const p = m.get(id);
        return {
          isOnline: p?.isOnline ?? false,
          lastSeenAt: p?.lastSeenAt ?? null,
        };
      })),
    };
  }

  async getLostQuestions(
    studentId: string,
    requestingUser: { id: string; role: Role; organizationIds: string[] },
  ) {
    const user = await this.userRepo.findOne({
      where: { id: studentId, role: In([...REPORTING_ROLES]) },
      relations: ['organizations', 'organizations.organization'],
    });
    if (!user || !user.energoId) {
      throw new NotFoundException('Xodim topilmadi');
    }

    const orgIds =
      requestingUser.role === Role.MODERATOR
        ? await this.organizationsService.resolveModeratorScope(
            requestingUser.organizationIds,
          )
        : undefined;
    if (isOrgScopedAdminRole(requestingUser.role) && orgIds && orgIds.length) {
      const allowed = (user.organizations ?? []).some((uo) =>
        orgIds.includes(uo.organization?.id ?? ''),
      );
      // Admin list orqali kirilsa odatda allowed bo'ladi, lekin safety uchun bo'lmasa empty qaytaramiz.
      if (!allowed) return [];
    }

    const rows = await this.attemptRepo
      .createQueryBuilder('a')
      .innerJoin('a.question', 'q')
      .innerJoin('q.level', 'l')
      .innerJoin('q.theory', 't')
      .select('q.id', 'questionId')
      .addSelect('q.prompt', 'prompt')
      .addSelect('l.title', 'levelTitle')
      .addSelect('t.title', 'theoryTitle')
      .addSelect('COUNT(*)', 'totalAttempts')
      .addSelect(
        'SUM(CASE WHEN a.is_correct = false THEN 1 ELSE 0 END)',
        'wrongCount',
      )
      .where('a.user_id = :userId', { userId: studentId })
      .andWhere(
        isOrgScopedAdminRole(requestingUser.role) && orgIds && orgIds.length
          ? 'a.organization_id IN (:...orgIds)'
          : '1=1',
        { orgIds: orgIds ?? [] },
      )
      .groupBy('q.id')
      .addGroupBy('q.prompt')
      .addGroupBy('l.title')
      .addGroupBy('t.title')
      .having('SUM(CASE WHEN a.is_correct = false THEN 1 ELSE 0 END) >= 2')
      .orderBy('"wrongCount"', 'DESC')
      .getRawMany();

    return rows.map((r) => ({
      questionId: r.questionId,
      prompt: r.prompt,
      levelTitle: r.levelTitle,
      theoryTitle: r.theoryTitle,
      wrongCount: parseInt(r.wrongCount, 10),
      totalAttempts: parseInt(r.totalAttempts, 10),
    }));
  }

  /**
   * XP tarixi: har bir to‘g‘ri javob = +10 XP (reyting bilan bir xil formula).
   * Shikoyatlar uchun: qachon, qaysi savol, necha ball.
   */
  async getXpHistory(
    studentId: string,
    requestingUser: { id: string; role: Role; organizationIds: string[] },
    filters?: { page?: number; limit?: number; onlyCorrect?: boolean },
  ) {
    const user = await this.userRepo.findOne({
      where: { id: studentId, role: In([...REPORTING_ROLES]) },
      relations: ['organizations', 'organizations.organization'],
    });
    if (!user || !user.energoId) {
      throw new NotFoundException('Xodim topilmadi');
    }

    const orgIds =
      requestingUser.role === Role.MODERATOR
        ? await this.organizationsService.resolveModeratorScope(
            requestingUser.organizationIds,
          )
        : undefined;
    if (isOrgScopedAdminRole(requestingUser.role) && orgIds && orgIds.length) {
      const allowed = (user.organizations ?? []).some((uo) =>
        orgIds.includes(uo.organization?.id ?? ''),
      );
      if (!allowed) {
        return { data: [], total: 0, page: 1, limit: 20, totalXp: 0, correctAnswers: 0 };
      }
    }

    const page = Math.max(1, filters?.page ?? 1);
    const limit = Math.min(100, Math.max(1, filters?.limit ?? 30));
    const onlyCorrect = filters?.onlyCorrect !== false;

    const qb = this.attemptRepo
      .createQueryBuilder('a')
      .innerJoin('a.question', 'q')
      .leftJoin('q.level', 'l')
      .leftJoin('q.theory', 't')
      .where('a.user_id = :userId', { userId: studentId });

    if (onlyCorrect) {
      qb.andWhere('a.is_correct = true');
    }
    if (isOrgScopedAdminRole(requestingUser.role) && orgIds && orgIds.length) {
      qb.andWhere('a.organization_id IN (:...orgIds)', { orgIds });
    }

    const total = await qb.clone().getCount();

    const rows = await qb
      .select([
        'a.id AS "id"',
        'a.is_correct AS "isCorrect"',
        'a.counts_for_xp AS "countsForXp"',
        'a.attempt_source AS "attemptSource"',
        'a.answered_at AS "answeredAt"',
        'q.id AS "questionId"',
        'q.prompt AS "prompt"',
        'l.title AS "levelTitle"',
        't.title AS "theoryTitle"',
      ])
      .orderBy('a.answered_at', 'DESC')
      .offset((page - 1) * limit)
      .limit(limit)
      .getRawMany<{
        id: string;
        isCorrect: boolean;
        countsForXp: boolean;
        attemptSource: string | null;
        answeredAt: Date | string;
        questionId: string;
        prompt: string;
        levelTitle: string | null;
        theoryTitle: string | null;
      }>();

    const data = rows.map((r) => {
      const isCorrect = Boolean(r.isCorrect);
      const countsForXp = Boolean(r.countsForXp);
      return {
        id: r.id,
        questionId: r.questionId,
        prompt: r.prompt ?? '',
        levelTitle: r.levelTitle ?? '—',
        theoryTitle: r.theoryTitle ?? '—',
        isCorrect,
        countsForXp,
        attemptSource: r.attemptSource ?? null,
        xpEarned: countsForXp ? 10 : 0,
        answeredAt:
          r.answeredAt instanceof Date
            ? r.answeredAt.toISOString()
            : new Date(r.answeredAt).toISOString(),
      };
    });

    const xpTotalRow = await this.attemptRepo
      .createQueryBuilder('a')
      .select('COUNT(*)', 'cnt')
      .where('a.user_id = :userId', { userId: studentId })
      .andWhere('a.is_correct = true')
      .andWhere('a.counts_for_xp = true')
      .getRawOne<{ cnt: string }>();
    const xpAnswers = Number(xpTotalRow?.cnt ?? 0);

    return {
      data,
      total,
      page,
      limit,
      totalXp: xpAnswers * 10,
      correctAnswers: onlyCorrect ? total : data.filter((d) => d.isCorrect).length,
    };
  }

  /**
   * Ball hisoboti kalendari: har kun necha XP (counts_for_xp), reja/bonus.
   * Faqat ball olgan kunlar + oralig‘idagi bo‘sh kunlar grid uchun.
   */
  async getXpCalendar(
    studentId: string,
    requestingUser: { id: string; role: Role; organizationIds: string[] },
  ) {
    const access = await this.assertEmployeeAccess(studentId, requestingUser);
    if (!access) {
      return { days: [], totalXp: 0, from: null, to: null };
    }
    const { orgIds } = access;

    const params: unknown[] = [studentId];
    let orgFilter = '';
    if (orgIds?.length) {
      params.push(orgIds);
      orgFilter = `AND a.organization_id = ANY($${params.length}::uuid[])`;
    }

    const rows = await this.attemptRepo.query(
      `
      WITH daily AS (
        SELECT
          ((a.answered_at AT TIME ZONE 'Asia/Tashkent')::date) AS day,
          COUNT(*)::int AS total_attempts,
          COUNT(*) FILTER (WHERE a.is_correct)::int AS correct_answers,
          COUNT(*) FILTER (WHERE NOT a.is_correct)::int AS wrong_answers,
          COUNT(*) FILTER (WHERE a.counts_for_xp)::int AS xp_answers
        FROM user_question_attempts a
        WHERE a.user_id = $1
          ${orgFilter}
        GROUP BY 1
        HAVING COUNT(*) FILTER (WHERE a.counts_for_xp) > 0
      )
      SELECT
        d.day::text AS date,
        d.total_attempts AS "totalAttempts",
        d.correct_answers AS "correctAnswers",
        d.wrong_answers AS "wrongAnswers",
        d.xp_answers AS "xpAnswers",
        (d.xp_answers * 10)::int AS xp,
        CASE
          WHEN effective_daily_goal($1::uuid, d.day) = 0 THEN 'BONUS'
          ELSE 'PLAN'
        END AS kind
      FROM daily d
      ORDER BY d.day ASC
    `,
      params,
    );

    const days = (rows as any[]).map((r) => ({
      date: String(r.date).slice(0, 10),
      xp: Number(r.xp) || 0,
      xpAnswers: Number(r.xpAnswers) || 0,
      correctAnswers: Number(r.correctAnswers) || 0,
      wrongAnswers: Number(r.wrongAnswers) || 0,
      totalAttempts: Number(r.totalAttempts) || 0,
      kind: (r.kind as 'PLAN' | 'BONUS' | null) ?? null,
    }));

    return {
      days,
      totalXp: days.reduce((s, d) => s + d.xp, 0),
      from: days[0]?.date ?? null,
      to: days[days.length - 1]?.date ?? null,
    };
  }

  /** Bitta kun: qaysi savolga qanday javob, necha ball. */
  async getXpDayDetail(
    studentId: string,
    day: string,
    requestingUser: { id: string; role: Role; organizationIds: string[] },
  ) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) {
      return { day, xp: 0, kind: null, attempts: [] };
    }
    const access = await this.assertEmployeeAccess(studentId, requestingUser);
    if (!access) {
      return { day, xp: 0, kind: null, attempts: [] };
    }
    const { orgIds } = access;
    const { from, to } = tashkentDayBounds(day);

    const qb = this.attemptRepo
      .createQueryBuilder('a')
      .innerJoin('a.question', 'q')
      .leftJoin('q.level', 'l')
      .leftJoin('q.theory', 't')
      .leftJoin('a.selectedOption', 'sel')
      .where('a.user_id = :userId', { userId: studentId })
      .andWhere('a.answered_at >= :from AND a.answered_at < :to', { from, to });

    if (orgIds?.length) {
      qb.andWhere('a.organization_id IN (:...orgIds)', { orgIds });
    }

    const rows = await qb
      .select([
        'a.id AS "id"',
        'a.is_correct AS "isCorrect"',
        'a.counts_for_xp AS "countsForXp"',
        'a.attempt_source AS "attemptSource"',
        'a.answered_at AS "answeredAt"',
        'q.id AS "questionId"',
        'q.prompt AS "prompt"',
        'q.type AS "questionType"',
        'l.title AS "levelTitle"',
        't.title AS "theoryTitle"',
        'sel.id AS "selectedOptionId"',
        'sel.option_text AS "selectedOptionText"',
      ])
      .addSelect(
        `(SELECT o.option_text FROM question_options o WHERE o.question_id = q.id AND o.is_correct = true ORDER BY o.id ASC LIMIT 1)`,
        'correctOptionText',
      )
      .orderBy('a.answered_at', 'ASC')
      .getRawMany<{
        id: string;
        isCorrect: boolean;
        countsForXp: boolean;
        attemptSource: string | null;
        answeredAt: Date | string;
        questionId: string;
        prompt: string;
        questionType: string | null;
        levelTitle: string | null;
        theoryTitle: string | null;
        selectedOptionId: string | null;
        selectedOptionText: string | null;
        correctOptionText: string | null;
      }>();

    const attempts = rows.map((r) => {
      const countsForXp = Boolean(r.countsForXp);
      return {
        id: r.id,
        questionId: r.questionId,
        prompt: r.prompt ?? '',
        questionType: r.questionType ?? null,
        levelTitle: r.levelTitle ?? '—',
        theoryTitle: r.theoryTitle ?? '—',
        isCorrect: Boolean(r.isCorrect),
        countsForXp,
        attemptSource: r.attemptSource ?? null,
        xpEarned: countsForXp ? 10 : 0,
        selectedOptionId: r.selectedOptionId ?? null,
        selectedOptionText: r.selectedOptionText ?? null,
        correctOptionText: r.correctOptionText ?? null,
        answeredAt:
          r.answeredAt instanceof Date
            ? r.answeredAt.toISOString()
            : new Date(r.answeredAt).toISOString(),
      };
    });

    const xpAnswers = attempts.filter((a) => a.xpEarned > 0).length;
    const xp = xpAnswers * 10;
    const correctAnswers = attempts.filter((a) => a.isCorrect).length;
    const wrongAnswers = attempts.filter((a) => !a.isCorrect).length;
    const zeroXpCorrect = attempts.filter(
      (a) => a.isCorrect && a.xpEarned === 0,
    ).length;

    const goalRow = await this.attemptRepo.query(
      `SELECT effective_daily_goal($1::uuid, $2::date) AS goal`,
      [studentId, day],
    );
    const goal = Number(goalRow?.[0]?.goal);
    const isBonus = goal === 0;
    const kind: 'PLAN' | 'BONUS' | null = xp > 0 ? (isBonus ? 'BONUS' : 'PLAN') : null;
    const dailyCap = isBonus ? 10 : Math.max(0, goal);
    const maxXp = dailyCap * 10;

    let fact: string;
    if (xpAnswers === 0) {
      fact = 'Bu kunda reytingga qo‘shilgan ball yo‘q.';
    } else if (isBonus) {
      fact =
        `Dam olish bonusi: ${xpAnswers} ta to‘g‘ri javob × 10 = ${xp} ball` +
        (xpAnswers < 10
          ? ` (maksimum 100; ${10 - xpAnswers} tasi yetmagan yoki to‘xtagan).`
          : ' (maksimum to‘liq).');
    } else {
      fact =
        `Kunlik reja: ${xpAnswers} ta hisoblangan to‘g‘ri × 10 = ${xp} ball` +
        ` (kunlik norma ${goal}, maksimum ${maxXp})` +
        (zeroXpCorrect > 0
          ? `. ${zeroXpCorrect} ta to‘g‘ri javob ball bermagan (takror yoki norma to‘lgan).`
          : xpAnswers < goal
            ? `. Normaga ${goal - xpAnswers} ta yetmagan.`
            : '.');
    }

    return {
      day,
      xp,
      kind,
      goal: isBonus ? 0 : goal,
      dailyCap,
      maxXp,
      xpAnswers,
      correctAnswers,
      wrongAnswers,
      zeroXpCorrect,
      formula: `${xpAnswers} × 10 = ${xp}`,
      fact,
      attempts,
    };
  }

  private async assertEmployeeAccess(
    studentId: string,
    requestingUser: { id: string; role: Role; organizationIds: string[] },
  ): Promise<{ orgIds?: string[] } | null> {
    const user = await this.userRepo.findOne({
      where: { id: studentId, role: In([...REPORTING_ROLES]) },
      relations: ['organizations', 'organizations.organization'],
    });
    if (!user || !user.energoId) {
      throw new NotFoundException('Xodim topilmadi');
    }

    const orgIds =
      requestingUser.role === Role.MODERATOR
        ? await this.organizationsService.resolveModeratorScope(
            requestingUser.organizationIds,
          )
        : undefined;
    if (isOrgScopedAdminRole(requestingUser.role) && orgIds && orgIds.length) {
      const allowed = (user.organizations ?? []).some((uo) =>
        orgIds.includes(uo.organization?.id ?? ''),
      );
      if (!allowed) return null;
    }
    return { orgIds };
  }

  async getActivity(
    studentId: string,
    requestingUser: { id: string; role: Role; organizationIds: string[] },
  ) {
    const user = await this.userRepo.findOne({
      where: { id: studentId, role: In([...REPORTING_ROLES]) },
      relations: ['organizations', 'organizations.organization'],
    });
    if (!user || !user.energoId) {
      throw new NotFoundException('Xodim topilmadi');
    }

    const { from: since, to: rangeTo, fromStr, toStr } = parseTashkentRange(
      undefined,
      tashkentToday(),
      28,
    );
    const dayKeys = listTashkentDays(fromStr, toStr);

    const orgIds =
      requestingUser.role === Role.MODERATOR
        ? await this.organizationsService.resolveModeratorScope(
            requestingUser.organizationIds,
          )
        : undefined;

    // Moderator uchun allowance check: agar xodim ularning organization'lardan biriga tegishli bo'lmasa, empty heatmap qaytaramiz.
    if (isOrgScopedAdminRole(requestingUser.role) && orgIds && orgIds.length) {
      // attempts query ham org bilan kesiladi (quyida), lekin membership check uchun relations kerak bo'ladi.
      const allowed = (user.organizations ?? []).some((uo) =>
        orgIds.includes(uo.organization?.id ?? ''),
      );
      if (!allowed) {
        return dayKeys.map((date) => ({ date, count: 0 }));
      }
    }

    const rows = await this.attemptRepo
      .createQueryBuilder('a')
      .select("TO_CHAR(a.answered_at AT TIME ZONE 'Asia/Tashkent', 'YYYY-MM-DD')", 'date')
      .addSelect('COUNT(*)', 'count')
      .where('a.user_id = :userId', { userId: studentId })
      .andWhere(
        isOrgScopedAdminRole(requestingUser.role) && orgIds && orgIds.length
          ? 'a.organization_id IN (:...orgIds)'
          : '1=1',
        { orgIds: orgIds ?? [] },
      )
      .andWhere('a.answered_at >= :since AND a.answered_at < :rangeTo', { since, rangeTo })
      .groupBy("TO_CHAR(a.answered_at AT TIME ZONE 'Asia/Tashkent', 'YYYY-MM-DD')")
      .orderBy('"date"', 'ASC')
      .getRawMany();

    const countByDate = new Map(rows.map((r) => [r.date, Number(r.count) || 0]));
    return dayKeys.map((date) => ({ date, count: countByDate.get(date) ?? 0 }));
  }

  private async resolveModeratorOrgIds(
    requestingUser: { id: string; role: Role; organizationIds: string[] },
  ): Promise<string[] | undefined> {
    if (requestingUser.role !== Role.MODERATOR) return undefined;
    return this.organizationsService.resolveModeratorScope(
      requestingUser.organizationIds,
    );
  }

  private mapOrgs(
    user: User,
    orgIds: string[] | undefined | null,
  ): { id: string; name: string; reportActive: boolean }[] {
    const list = user.organizations ?? [];
    const filtered =
      orgIds && orgIds.length
        ? list.filter((uo) => orgIds.includes(uo.organization?.id ?? ''))
        : list;
    return filtered.map((uo) => ({
      id: uo.organization?.id,
      name: uo.organization?.name,
      reportActive: uo.organization?.reportActive !== false,
    }));
  }

  private async loadOnlinePresence(
    userIds: string[],
  ): Promise<Map<string, { isOnline: boolean; lastSeenAt: Date | null }>> {
    const map = new Map<string, { isOnline: boolean; lastSeenAt: Date | null }>();
    if (userIds.length === 0) return map;

    const onlineThreshold = new Date(Date.now() - ONLINE_THRESHOLD_MS);
    const rows = await this.sessionRepo
      .createQueryBuilder('s')
      .select('s.user_id', 'userId')
      .addSelect(
        'BOOL_OR(s.is_online AND s.last_seen_at >= :onlineThreshold)',
        'isOnline',
      )
      .addSelect('MAX(s.last_seen_at)', 'lastSeenAt')
      .where('s.user_id IN (:...userIds)', { userIds })
      .groupBy('s.user_id')
      .setParameters({ onlineThreshold })
      .getRawMany<{
        userId: string;
        isOnline: boolean | string;
        lastSeenAt: Date | null;
      }>();

    for (const r of rows) {
      map.set(r.userId, {
        isOnline: r.isOnline === true || r.isOnline === 'true',
        lastSeenAt: r.lastSeenAt ?? null,
      });
    }
    return map;
  }

  /** Hierarchy / yirik ro‘yxat: batch NES + XP, daraja ixtiyoriy. */
  private async toStudentSummariesLight(
    users: User[],
    requestingUser: { id: string; role: Role; organizationIds: string[] },
  ) {
    if (users.length === 0) return [];
    const orgIds = await this.resolveModeratorOrgIds(requestingUser);
    const userIds = users.map((u) => u.id);

    const nesRows = await this.nesEmployeeRepo.find({
      where: { userId: In(userIds) },
      select: ['userId', 'personnelNumber', 'division', 'post', 'middleName'],
    });
    const nesByUser = new Map(nesRows.map((n) => [n.userId, n]));

    const xpQb = this.attemptRepo
      .createQueryBuilder('a')
      .select('a.user_id', 'userId')
      .addSelect('COUNT(*)::int', 'cnt')
      .where('a.user_id IN (:...userIds)', { userIds })
      .andWhere('a.is_correct = true')
      .andWhere('a.counts_for_xp = true')
      .groupBy('a.user_id');
    if (orgIds && orgIds.length) {
      xpQb.andWhere('a.organization_id IN (:...orgIds)', { orgIds });
    }
    const xpRows = await xpQb.getRawMany<{ userId: string; cnt: number }>();
    const xpByUser = new Map(
      xpRows.map((r) => [r.userId, Number(r.cnt) || 0]),
    );
    const presenceByUser = await this.loadOnlinePresence(userIds);

    return users.map((user) => {
      const nes = nesByUser.get(user.id);
      const correctCount = xpByUser.get(user.id) ?? 0;
      const presence = presenceByUser.get(user.id);
      return {
        id: user.id,
        firstName: user.firstName,
        lastName: user.lastName,
        middleName: nes?.middleName?.trim() || null,
        email: user.email,
        avatarUrl: resolveStoredAvatarUrl(user.avatarUrl),
        role: user.role,
        personnelNumber:
          nes?.personnelNumber ??
          extractPersonnelNumberFromLogin(user.email) ??
          null,
        division: nes?.division?.trim() || null,
        post: nes?.post?.trim() || null,
        reportActive: user.reportActive !== false,
        completedLevels: 0,
        totalXp: correctCount * 10,
        currentLevelId: null as string | null,
        currentLevelTitle: null as string | null,
        badge: { ...BADGES[0] },
        organizations: this.mapOrgs(user, orgIds),
        isOnline: presence?.isOnline ?? false,
        lastSeenAt: presence?.lastSeenAt ?? null,
      };
    });
  }

  private async toStudentSummariesBatched(
    users: User[],
    requestingUser: { id: string; role: Role; organizationIds: string[] },
  ) {
    if (users.length === 0) return [];
    const orgIds = await this.resolveModeratorOrgIds(requestingUser);
    const userIds = users.map((u) => u.id);

    const nesRows = await this.nesEmployeeRepo.find({
      where: { userId: In(userIds) },
      select: ['userId', 'personnelNumber', 'division', 'post', 'middleName'],
    });
    const nesByUser = new Map(nesRows.map((n) => [n.userId, n]));
    const presenceByUser = await this.loadOnlinePresence(userIds);

    const summaries = await Promise.all(
      users.map((user) =>
        this.toStudentSummary(user, requestingUser, nesByUser.get(user.id), orgIds),
      ),
    );

    return summaries.map((s) => {
      const presence = presenceByUser.get(s.id);
      return {
        ...s,
        isOnline: presence?.isOnline ?? false,
        lastSeenAt: presence?.lastSeenAt ?? null,
      };
    });
  }

  private async toStudentSummary(
    user: User,
    requestingUser: { id: string; role: Role; organizationIds: string[] },
    nesEmployee?: Pick<
      NesEmployee,
      'personnelNumber' | 'division' | 'post' | 'middleName'
    > | null,
    preloadedOrgIds?: string[] | null,
  ) {
    const orgIds =
      preloadedOrgIds !== undefined
        ? preloadedOrgIds
        : await this.resolveModeratorOrgIds(requestingUser);

    const completions = await this.completionRepo.find({
      where:
        isOrgScopedAdminRole(requestingUser.role) && orgIds && orgIds.length
          ? { userId: user.id, organizationId: In(orgIds) }
          : { userId: user.id },
    });

    const correctCount = await this.attemptRepo.count({
      where:
        isOrgScopedAdminRole(requestingUser.role) && orgIds && orgIds.length
          ? {
              userId: user.id,
              isCorrect: true,
              countsForXp: true,
              organizationId: In(orgIds),
            }
          : { userId: user.id, isCorrect: true, countsForXp: true },
    });
    const totalXp = correctCount * 10;
    const levels = await this.levelRepo.find({ order: { orderIndex: 'ASC' } });
    let currentLevelId: string | null = null;
    let currentLevelTitle: string | null = null;
    const completionMap = new Map<
      string,
      { completionPercent: number; completedAt: Date | null }
    >();
    for (const c of completions) {
      const existing = completionMap.get(c.levelId);
      if (!existing || c.completionPercent > existing.completionPercent) {
        completionMap.set(c.levelId, {
          completionPercent: c.completionPercent,
          completedAt: c.completedAt,
        });
      }
    }

    const completedLevels = Array.from(completionMap.values()).filter(
      (c) => c.completionPercent >= 100,
    ).length;
    const badgeIndex = Math.min(completedLevels, BADGES.length - 1);

    let nes = nesEmployee;
    if (nes === undefined) {
      nes = await this.nesEmployeeRepo.findOne({
        where: { userId: user.id },
        select: ['personnelNumber', 'division', 'post', 'middleName'],
      });
    }

    for (const level of levels) {
      const c = completionMap.get(level.id);
      if (!c || c.completionPercent < 100) {
        currentLevelId = level.id;
        currentLevelTitle = level.title;
        break;
      }
    }

    return {
      id: user.id,
      firstName: user.firstName,
      lastName: user.lastName,
      middleName: nes?.middleName?.trim() || null,
      email: user.email,
      avatarUrl: resolveStoredAvatarUrl(user.avatarUrl),
      role: user.role,
      personnelNumber:
        nes?.personnelNumber ??
        extractPersonnelNumberFromLogin(user.email) ??
        null,
      division: nes?.division?.trim() || null,
      post: nes?.post?.trim() || null,
      reportActive: user.reportActive !== false,
      completedLevels,
      totalXp,
      currentLevelId,
      currentLevelTitle,
      badge: { ...BADGES[badgeIndex] },
      organizations: this.mapOrgs(user, orgIds),
      isOnline: false,
      lastSeenAt: null as Date | null,
    };
  }
}
