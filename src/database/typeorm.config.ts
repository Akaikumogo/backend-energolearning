import { DataSource } from 'typeorm';
import { User } from './entities/user.entity';
import { Organization } from './entities/organization.entity';
import { UserOrganization } from './entities/user-organization.entity';
import { RefreshToken } from './entities/refresh-token.entity';
import { Level } from './entities/level.entity';
import { Theory } from './entities/theory.entity';
import { Question } from './entities/question.entity';
import { QuestionOption } from './entities/question-option.entity';
import { UserProgress } from './entities/user-progress.entity';
import { UserLevelCompletion } from './entities/user-level-completion.entity';
import { UserQuestionAttempt } from './entities/user-question-attempt.entity';
import { Certificate } from './entities/certificate.entity';
import { ModeratorPermission } from './entities/moderator-permission.entity';
import { ModeratorViolation } from './entities/moderator-violation.entity';
import { AdminAuditLog } from './entities/admin-audit-log.entity';
import { Position } from './entities/position.entity';
import { UserPosition } from './entities/user-position.entity';
import { Exam } from './entities/exam.entity';
import { ExamQuestion } from './entities/exam-question.entity';
import { ExamQuestionCatalog } from './entities/exam-question-catalog.entity';
import { ExamQuestionOption } from './entities/exam-question-option.entity';
import { ExamQuestionPosition } from './entities/exam-question-position.entity';
import { QuestionPosition } from './entities/question-position.entity';
import { LevelPosition } from './entities/level-position.entity';
import { ExamAssignment } from './entities/exam-assignment.entity';
import { ExamAttempt } from './entities/exam-attempt.entity';
import { ExamSession } from './entities/exam-session.entity';
import { ExamAttemptAnswer } from './entities/exam-attempt-answer.entity';
import { Notification } from './entities/notification.entity';
import { AudioBook } from './entities/audio-book.entity';
import { AudioChapter } from './entities/audio-chapter.entity';
import { AudioParagraph } from './entities/audio-paragraph.entity';
import { LibraryDocument } from './entities/library-document.entity';
import { NesEmployee } from './entities/nes-employee.entity';
import { NesEmployeeHistory } from './entities/nes-employee-history.entity';
import { NesEmployeePositionHistory } from './entities/nes-employee-position-history.entity';
import { Init1743074000000 } from './migrations/0001-init';
import { AddUserAvatar1743076000000 } from './migrations/0002-add-user-avatar';
import { AddContentTables1743078000000 } from './migrations/0003-add-content-tables';
import { AddQuestionType1743080000000 } from './migrations/0004-add-question-type';
import { AddModeratorPermissionsAndViolations1743600000000 } from './migrations/0005-add-moderator-permissions-and-violations';
import { AddExamAndSystemTables1743950000000 } from './migrations/00055-add-exam-and-system-tables';
import { ExamQuestionCatalogs1744000000000 } from './migrations/0006-exam-question-catalogs';
import { TheorySlidesJsonb1744108800000 } from './migrations/0007-theory-slides-jsonb';
import { QuestionsOnLessonRoot1744200000000 } from './migrations/0008-questions-on-lesson-root';
import { TheoryRole1744300000000 } from './migrations/0009-theory-role';
import { AddAudioLibrary1746060000000 } from './migrations/0010-add-audio-library';
import { AddNesEmployees1746070000000 } from './migrations/0011-add-nes-employees';
import { AddActivityAndDailyPlan1746080000000 } from './migrations/0012-add-activity-and-daily-plan';
import { AddEnergoIdToUsers1746090000000 } from './migrations/0013-add-energo-id-to-users';
import { AddEmployeeSyncAndTerminationArchive1746100000000 } from './migrations/0014-add-employee-sync-and-termination-archive';
import { AddOrganizationEnergoMirror1746110000000 } from './migrations/0016-add-organization-energo-mirror';
import { AddAnalyticsIndexes1746200000000 } from './migrations/0015-add-analytics-indexes';
import { FixNesEmployeeUnique1746310000000 } from './migrations/0017-fix-nes-employee-unique';
import { AddAudioBookAudioUrl1746400000000 } from './migrations/0018-add-audio-book-audio-url';
import { AddHeartLostFlag1746500000000 } from './migrations/0019-add-heart-lost-flag';
import { OauthIntegrationSettings1746600000000 } from './migrations/0020-oauth-integration-settings';
import { AddQuestionPositions1746700000000 } from './migrations/0021-add-question-positions';
import { AddLevelPositions1746800000000 } from './migrations/0022-add-level-positions';
import { AddDepartmentsCatalog1746900000000 } from './migrations/0023-add-departments-catalog';
import { AddOrganizationParentAndDefault1746300000000 } from './migrations/0017-add-organization-parent-and-default';
import { AddCountsForXp1747000000000 } from './migrations/0024-add-counts-for-xp';
import { DedupeQuestionAttemptsPerDay1747100000000 } from './migrations/0025-dedupe-question-attempts-per-day';
import { BlockEmailLikeLogins1747200000000 } from './migrations/0026-block-email-like-logins';
import { AddReportSubmissions1747300000000 } from './migrations/0027-add-report-submissions';
import { AddOrganizationArchivedAt1747400000000 } from './migrations/0028-add-organization-archived-at';
import { AddReportSubmissionIntegrity1747500000000 } from './migrations/0029-add-report-submission-integrity';
import { DropEmployeeCertAndChecks1747600000000 } from './migrations/0030-drop-employee-cert-and-checks';
import { BackfillCountsForXp1747700000000 } from './migrations/0031-backfill-counts-for-xp';
import { FixCountsForXpDailyPlanOnly1747800000000 } from './migrations/0032-fix-counts-for-xp-daily-plan-only';
import { BackfillXpWithPlanCutoff1747900000000 } from './migrations/0033-backfill-xp-with-plan-cutoff';
import { AddReportingActivation1748000000000 } from './migrations/0034-add-reporting-activation';
import { ArchiveSelfRegisteredUsers1748100000000 } from './migrations/0035-archive-self-registered-users';
import { AddEmployeeCertificates1748200000000 } from './migrations/0036-add-employee-certificates';
import { AddSafetyRecordsAndAuthMethod1748300000000 } from './migrations/0037-add-safety-records';
import { RenameDirectorToApprover1748400000000 } from './migrations/0038-rename-director-to-approver';
import { NormalizeSingleCorrectOptions1748500000000 } from './migrations/0039-normalize-single-correct-options';
import { AddLibraryDocuments1748600000000 } from './migrations/0040-add-library-documents';
import { EnableSafetyRecordsForModerators1748700000000 } from './migrations/0041-enable-safety-records-for-moderators';
import { AddTelegramReportChats1748800000000 } from './migrations/0042-add-telegram-report-chats';
import { ExpandTelegramBotInbox1748900000000 } from './migrations/0043-expand-telegram-bot-inbox';
import { SafetyRecordDeleteArchive1749000000000 } from './migrations/0044-safety-record-delete-archive';
import { TelegramMessageMediaUrl1749100000000 } from './migrations/0045-telegram-message-media-url';
import { CatalogName1c1749500000000 } from './migrations/0046-catalog-name1c';
import { SafetyBadgePdfFields1749600000000 } from './migrations/0047-safety-badge-pdf-fields';
import { PlanCalendar1759000000000 } from './migrations/0048-plan-calendar';
import { PlanChangeLogs1759100000000 } from './migrations/0049-plan-change-logs';
import { PlanChangeLog } from './entities/plan-change-log.entity';
import { TelegramNews1759200000000 } from './migrations/0050-telegram-news';
import { PlanCalendarFromDbStart1759300000000 } from './migrations/0051-plan-calendar-from-db-start';
import { TelegramNewsPosts1759400000000 } from './migrations/0052-telegram-news-posts';
import { ProctorExam1759500000000 } from './migrations/0053-proctor-exam';
import { KeepAttemptXpWhenQuestionDeleted1759600000000 } from './migrations/0054-keep-attempt-xp-when-question-deleted';
import { AiOutOfScopeQuestions1759700000000 } from './migrations/0055-ai-out-of-scope-questions';
import { AiChatManySessions1759800000000 } from './migrations/0056-ai-chat-many-sessions';
import { AddUserUiMode1759900000000 } from './migrations/0057-add-user-ui-mode';
import { ProctorStandardAttestationFields1760000000000 } from './migrations/0058-proctor-standard-attestation-fields';
import { DesktopApps1760100000000 } from './migrations/0059-desktop-apps';
import { AiOutOfScopeQuestion } from './entities/ai-out-of-scope-question.entity';
import {
  DesktopApp,
  DesktopAppRelease,
} from './entities/desktop-app.entity';
import {
  ProctorAnswer,
  ProctorAttempt,
  ProctorAttemptQuestion,
  ProctorEvent,
  ProctorPolicy,
  ProctorQuestion,
  ProctorQuestionOption,
  ProctorRecording,
  ProctorResult,
  ProctorRoom,
  ProctorRoomModerator,
  ProctorStandard,
  ProctorStandardQuestion,
  ProctorUploadJob,
  ProctorViolation,
} from './entities/proctor.entities';
import {
  TelegramNewsBroadcast,
  TelegramNewsDelivery,
  TelegramNewsPost,
} from './entities/telegram-news.entity';
import { PlanCalendarDay } from './entities/plan-calendar-day.entity';
import { UserPlanDayOverride } from './entities/user-plan-day-override.entity';
import { TelegramReportChat } from './entities/telegram-report-chat.entity';
import { TelegramBotSetting } from './entities/telegram-bot-setting.entity';
import { TelegramChatMessage } from './entities/telegram-chat-message.entity';
import { EmployeeSyncSetting } from './entities/employee-sync-setting.entity';
import { TerminatedEmployee } from './entities/terminated-employee.entity';
import { OAuthIntegrationSetting } from './entities/oauth-integration-setting.entity';
import { Department } from './entities/department.entity';
import { ReportSubmission } from './entities/report-submission.entity';
import { OrganizationDivisionSetting } from './entities/organization-division-setting.entity';
import { ReportingActivationHistory } from './entities/reporting-activation-history.entity';
import { SafetyRecordType } from './entities/safety-record-type.entity';
import { EmployeeSafetyRecord } from './entities/employee-safety-record.entity';
import { EmployeeSafetyRecordChange } from './entities/employee-safety-record-change.entity';
import { EmployeeSafetyProfile } from './entities/employee-safety-profile.entity';
import { getPostgresConnectionOptions } from './postgres-env';

export const AppDataSource = new DataSource({
  type: 'postgres',
  ...getPostgresConnectionOptions(),
  entities: [
    User,
    Organization,
    UserOrganization,
    RefreshToken,
    Level,
    Theory,
    Question,
    QuestionOption,
    UserProgress,
    UserLevelCompletion,
    UserQuestionAttempt,
    Certificate,
    ModeratorPermission,
    ModeratorViolation,
    AdminAuditLog,
    Position,
    UserPosition,
    Exam,
    ExamQuestion,
    ExamQuestionCatalog,
    ExamQuestionOption,
    ExamQuestionPosition,
    QuestionPosition,
    LevelPosition,
    ExamAssignment,
    ExamAttempt,
    ExamSession,
    ExamAttemptAnswer,
    Notification,
    AudioBook,
    AudioChapter,
    AudioParagraph,
    LibraryDocument,
    NesEmployee,
    NesEmployeeHistory,
    NesEmployeePositionHistory,
    EmployeeSyncSetting,
    TerminatedEmployee,
    OAuthIntegrationSetting,
    Department,
    ReportSubmission,
    OrganizationDivisionSetting,
    ReportingActivationHistory,
    PlanCalendarDay,
    UserPlanDayOverride,
    PlanChangeLog,
    TelegramNewsBroadcast,
    TelegramNewsDelivery,
    TelegramNewsPost,
    SafetyRecordType,
    EmployeeSafetyRecord,
    EmployeeSafetyRecordChange,
    EmployeeSafetyProfile,
    TelegramReportChat,
    TelegramBotSetting,
    TelegramChatMessage,
    ProctorQuestion,
    ProctorQuestionOption,
    ProctorStandard,
    ProctorStandardQuestion,
    ProctorPolicy,
    ProctorRoom,
    ProctorRoomModerator,
    ProctorAttempt,
    ProctorAttemptQuestion,
    ProctorAnswer,
    ProctorEvent,
    ProctorResult,
    ProctorRecording,
    ProctorUploadJob,
    ProctorViolation,
    AiOutOfScopeQuestion,
    DesktopApp,
    DesktopAppRelease,
  ],
  migrations: [
    Init1743074000000,
    AddUserAvatar1743076000000,
    AddContentTables1743078000000,
    AddQuestionType1743080000000,
    AddModeratorPermissionsAndViolations1743600000000,
    AddExamAndSystemTables1743950000000,
    ExamQuestionCatalogs1744000000000,
    TheorySlidesJsonb1744108800000,
    QuestionsOnLessonRoot1744200000000,
    TheoryRole1744300000000,
    AddAudioLibrary1746060000000,
    AddNesEmployees1746070000000,
    AddActivityAndDailyPlan1746080000000,
    AddEnergoIdToUsers1746090000000,
    AddEmployeeSyncAndTerminationArchive1746100000000,
    AddOrganizationEnergoMirror1746110000000,
    AddAnalyticsIndexes1746200000000,
    AddOrganizationParentAndDefault1746300000000,
    FixNesEmployeeUnique1746310000000,
    AddAudioBookAudioUrl1746400000000,
    AddHeartLostFlag1746500000000,
    OauthIntegrationSettings1746600000000,
    AddQuestionPositions1746700000000,
    AddLevelPositions1746800000000,
    AddDepartmentsCatalog1746900000000,
    AddCountsForXp1747000000000,
    DedupeQuestionAttemptsPerDay1747100000000,
    BlockEmailLikeLogins1747200000000,
    AddReportSubmissions1747300000000,
    AddOrganizationArchivedAt1747400000000,
    AddReportSubmissionIntegrity1747500000000,
    DropEmployeeCertAndChecks1747600000000,
    BackfillCountsForXp1747700000000,
    FixCountsForXpDailyPlanOnly1747800000000,
    BackfillXpWithPlanCutoff1747900000000,
    AddReportingActivation1748000000000,
    ArchiveSelfRegisteredUsers1748100000000,
    AddEmployeeCertificates1748200000000,
    AddSafetyRecordsAndAuthMethod1748300000000,
    RenameDirectorToApprover1748400000000,
    NormalizeSingleCorrectOptions1748500000000,
    AddLibraryDocuments1748600000000,
    EnableSafetyRecordsForModerators1748700000000,
    AddTelegramReportChats1748800000000,
    ExpandTelegramBotInbox1748900000000,
    SafetyRecordDeleteArchive1749000000000,
    TelegramMessageMediaUrl1749100000000,
    CatalogName1c1749500000000,
    SafetyBadgePdfFields1749600000000,
    PlanCalendar1759000000000,
    PlanChangeLogs1759100000000,
    TelegramNews1759200000000,
    PlanCalendarFromDbStart1759300000000,
    TelegramNewsPosts1759400000000,
    ProctorExam1759500000000,
    KeepAttemptXpWhenQuestionDeleted1759600000000,
    AiOutOfScopeQuestions1759700000000,
    AiChatManySessions1759800000000,
    AddUserUiMode1759900000000,
    ProctorStandardAttestationFields1760000000000,
    DesktopApps1760100000000,
  ],
  migrationsTableName: '_migrations',
  synchronize: false,
});
