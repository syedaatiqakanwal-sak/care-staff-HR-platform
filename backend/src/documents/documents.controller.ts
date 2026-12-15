import {
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Request,
  Res,
  Body,
  UseGuards,
  UseInterceptors,
  UploadedFile,
  BadRequestException,
  ParseIntPipe,
  DefaultValuePipe,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { FileInterceptor } from '@nestjs/platform-express';
import { diskStorage } from 'multer';
import * as path from 'path';
import * as fs from 'fs';
import type { Response } from 'express';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { UserRole } from '../users/user.entity';
import { DASHBOARD_ROLES, MANAGEMENT_ROLES, PAYROLL_ROLES } from '../users/role.utils';
import { DocumentsService } from './documents.service';
import { DocumentsAccessService } from './documents-access.service';
import {
  CreateStaffDocumentDto,
  CreateDbsRecordDto,
  UpdateDbsRecordDto,
} from './dto/documents.dto';

function ensureDocumentsDir() {
  const dir = path.join(process.cwd(), 'uploads', 'documents');
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  return dir;
}

const DOCUMENT_MIME_ALLOWLIST = new Set([
  'application/pdf',
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/gif',
  'image/webp',
  'image/bmp',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'text/plain',
  'application/rtf',
  'text/rtf',
  'application/vnd.oasis.opendocument.text',
  'application/vnd.oasis.opendocument.spreadsheet',
  'application/vnd.oasis.opendocument.presentation',
  'application/octet-stream',
]);

const DOCUMENT_EXT_ALLOWLIST = new Set([
  '.pdf',
  '.jpg',
  '.jpeg',
  '.png',
  '.gif',
  '.webp',
  '.bmp',
  '.doc',
  '.docx',
  '.ppt',
  '.pptx',
  '.xls',
  '.xlsx',
  '.txt',
  '.rtf',
  '.odt',
  '.ods',
  '.odp',
]);

function documentFileFilter(
  _req: unknown,
  file: { originalname: string; mimetype: string },
  cb: (error: Error | null, acceptFile: boolean) => void,
) {
  const ext = path.extname(file.originalname || '').toLowerCase();
  const mimeOk = DOCUMENT_MIME_ALLOWLIST.has((file.mimetype || '').toLowerCase());
  const extOk = DOCUMENT_EXT_ALLOWLIST.has(ext);
  if (mimeOk || extOk) {
    cb(null, true);
    return;
  }
  cb(
    new BadRequestException(
      'Only document files are allowed (PDF, Word, Excel, PowerPoint, images, text)',
    ),
    false,
  );
}

@Controller('staff')
@UseGuards(AuthGuard('jwt'), RolesGuard)
export class StaffDocumentsController {
  constructor(
    private readonly documentsService: DocumentsService,
    private readonly access: DocumentsAccessService,
  ) {
    ensureDocumentsDir();
  }

  @Post(':id/documents')
  @Roles(...MANAGEMENT_ROLES)
  @UseInterceptors(
    FileInterceptor('file', {
      storage: diskStorage({
        destination: (_req, _file, cb) => cb(null, ensureDocumentsDir()),
        filename: (_req, file, cb) =>
          cb(null, `${Date.now()}_${file.originalname.replace(/\s+/g, '_')}`),
      }),
      limits: { fileSize: 50 * 1024 * 1024 },
      fileFilter: documentFileFilter,
    }),
  )
  async upload(
    @Param('id') userId: string,
    @Request() req,
    @Body() dto: CreateStaffDocumentDto,
    @UploadedFile() file: { filename: string; originalname: string; size: number; mimetype?: string; path?: string },
  ) {
    try {
      const profile = await this.access.assertCanWriteStaffDocuments(
        req.user,
        userId,
        dto.documentType,
      );
      const doc = await this.documentsService.uploadDocument(
        profile.id,
        req.user.userId,
        dto,
        file,
        req.user,
        req.ip,
        { r2StaffId: userId },
      );
      return { success: true, document: doc };
    } catch (err) {
      // Clean up orphaned Multer file on validation/service failure
      if (file?.filename) {
        const orphan = path.join(ensureDocumentsDir(), file.filename);
        if (fs.existsSync(orphan)) {
          try {
            fs.unlinkSync(orphan);
          } catch {
            /* ignore */
          }
        }
      }
      throw err;
    }
  }

  @Get(':id/documents')
  @Roles(...DASHBOARD_ROLES, UserRole.STAFF)
  async list(@Param('id') userId: string, @Request() req) {
    const profile = await this.access.assertCanViewStaffDocuments(req.user, userId);
    const documents = await this.documentsService.listForStaffProfile(profile.id);
    return {
      success: true,
      documents: this.access.filterDocumentsForRole(documents, req.user.role),
    };
  }

  @Post(':id/dbs')
  @Roles(...MANAGEMENT_ROLES)
  async createDbs(
    @Param('id') userId: string,
    @Request() req,
    @Body() dto: CreateDbsRecordDto,
  ) {
    const profile = await this.access.assertCanWriteStaffDocuments(req.user, userId);
    const record = await this.documentsService.createDbs(profile.id, dto);
    return { success: true, dbs: record };
  }

  @Get(':id/dbs')
  @Roles(...DASHBOARD_ROLES, UserRole.STAFF)
  async getDbs(@Param('id') userId: string, @Request() req) {
    const profile = await this.access.assertCanViewStaffDocuments(req.user, userId);
    const dbs = await this.documentsService.getDbsForStaff(profile.id);
    return { success: true, dbs };
  }

}

@Controller('documents')
@UseGuards(AuthGuard('jwt'), RolesGuard)
export class DocumentsController {
  constructor(
    private readonly documentsService: DocumentsService,
    private readonly access: DocumentsAccessService,
  ) {}

  @Get('dbs/analytics')
  @Roles(...MANAGEMENT_ROLES)
  async getDbsAnalytics() {
    return this.documentsService.getDbsAnalytics();
  }

  @Get('dbs/analytics/missing')
  @Roles(...MANAGEMENT_ROLES)
  async getMissingDbsStaff() {
    return this.documentsService.getMissingDbsStaff();
  }

  @Get('dbs/analytics/all')
  @Roles(...MANAGEMENT_ROLES)
  async getAllDbsRecords(
    @Query('page', new DefaultValuePipe(1), ParseIntPipe) page: number,
    @Query('limit', new DefaultValuePipe(100), ParseIntPipe) limit: number,
  ) {
    return this.documentsService.getAllDbsForAnalytics(page, limit);
  }

  @Get('expiring')
  @Roles(...DASHBOARD_ROLES)
  async expiring(
    @Query('withinDays', new DefaultValuePipe(30), ParseIntPipe) withinDays: number,
  ) {
    const items = await this.documentsService.findExpiring(withinDays);
    return { success: true, withinDays, items };
  }

  @Delete(':id/file')
  @Roles(...MANAGEMENT_ROLES)
  async clearDeclarationFile(@Param('id') id: string, @Request() req) {
    await this.documentsService.clearDeclarationFile(id, req.user);
    return { success: true };
  }

  @Delete(':id')
  @Roles(...MANAGEMENT_ROLES, ...PAYROLL_ROLES)
  async remove(@Param('id') id: string, @Request() req) {
    await this.documentsService.deleteDocument(id, req.user);
    return { success: true };
  }

  @Get(':id/download')
  @Roles(...DASHBOARD_ROLES, UserRole.STAFF)
  async download(
    @Param('id') id: string,
    @Query('inline') inline: string,
    @Request() req,
    @Res() res: Response,
  ) {
    const result = await this.documentsService.getDocumentForDownload(
      id,
      req.user,
    );
    const isInline = inline === 'true' || inline === '1';
    const safeName = result.doc.fileName.replace(/[^a-zA-Z0-9._-]/g, '_');
    const ext = path.extname(result.doc.fileName).toLowerCase();
    const mimeFromExt =
      ext === '.pdf'
        ? 'application/pdf'
        : ext === '.png'
          ? 'image/png'
          : ext === '.jpg' || ext === '.jpeg'
            ? 'image/jpeg'
            : ext === '.gif'
              ? 'image/gif'
              : 'application/octet-stream';

    if (result.kind === 'r2') {
      const { buffer, contentType } = await this.documentsService.getR2DocumentBuffer(
        result.r2Key,
      );
      const mime =
        contentType && contentType !== 'application/octet-stream'
          ? contentType
          : mimeFromExt;
      res.setHeader('Content-Type', mime);
      res.setHeader(
        'Content-Disposition',
        `${isInline ? 'inline' : 'attachment'}; filename="${safeName}"`,
      );
      res.setHeader('Cache-Control', 'private, max-age=60');
      return res.send(buffer);
    }

    res.setHeader('Content-Type', isInline ? mimeFromExt : 'application/octet-stream');
    res.setHeader(
      'Content-Disposition',
      `${isInline ? 'inline' : 'attachment'}; filename="${safeName}"`,
    );
    fs.createReadStream(result.absPath).pipe(res);
  }
}

@Controller('dbs')
@UseGuards(AuthGuard('jwt'), RolesGuard)
export class DbsController {
  constructor(private readonly documentsService: DocumentsService) {}

  @Patch(':id')
  @Roles(...MANAGEMENT_ROLES)
  async update(@Param('id') id: string, @Body() dto: UpdateDbsRecordDto) {
    const dbs = await this.documentsService.updateDbs(id, dto);
    return { success: true, dbs };
  }
}
