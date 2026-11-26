import {
    Controller,
    Get,
    Post,
    Patch,
    Delete,
    Param,
    Body,
    Res,
    UseGuards,
    UseInterceptors,
    UploadedFile,
    BadRequestException,
    NotFoundException,
    Logger,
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
import { InHouseTrainingService } from './inhouse-training.service';
import { UpdateInHouseCertificateGroupDto, UpdateInHouseTrainingDto } from './dto/update-inhouse-training.dto';
import {
    isLegacyInhouseDocumentPath,
    R2FilesService,
    sanitizeUploadFilename,
} from '../common/r2-files.service';

function ensureInHouseDir() {
    const dir = path.join(process.cwd(), 'uploads', 'inhouse-documents');
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    return dir;
}

const ALLOWED_MIME = [
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'image/jpeg',
    'image/png',
    'image/jpg',
    'image/webp',
    'image/gif',
];

@Controller('staff')
@UseGuards(AuthGuard('jwt'), RolesGuard)
export class InHouseTrainingController {
    private readonly logger = new Logger(InHouseTrainingController.name);

    constructor(
        private readonly service: InHouseTrainingService,
        private readonly r2: R2FilesService,
    ) {
        ensureInHouseDir();
    }

    @Get(':id/inhouse-training')
    @Roles(UserRole.ADMIN, UserRole.HR, UserRole.MANAGER)
    async list(@Param('id') staffId: string) {
        const records = await this.service.findForStaff(staffId);
        return { success: true, records };
    }

    @Post(':id/inhouse-training/init')
    @Roles(UserRole.ADMIN, UserRole.HR)
    async init(@Param('id') staffId: string) {
        const records = await this.service.initForStaff(staffId);
        return { success: true, records };
    }

    @Patch(':id/inhouse-training/certificate-group')
    @Roles(UserRole.ADMIN, UserRole.HR)
    async updateCertificateGroup(
        @Param('id') staffId: string,
        @Body() dto: UpdateInHouseCertificateGroupDto,
    ) {
        const { recordIds, ...fields } = dto;
        const records = await this.service.updateCertificateGroup(staffId, recordIds, fields);
        return { success: true, records };
    }

    @Post(':id/inhouse-training/certificate-group/upload')
    @Roles(UserRole.ADMIN, UserRole.HR)
    @UseInterceptors(
        FileInterceptor('file', {
            storage: diskStorage({
                destination: (_req, _file, cb) => cb(null, ensureInHouseDir()),
                filename: (_req, file, cb) =>
                    cb(null, `${Date.now()}_${file.originalname.replace(/\s+/g, '_')}`),
            }),
            limits: { fileSize: 10 * 1024 * 1024 },
            fileFilter: (_req, file, cb) => {
                if (ALLOWED_MIME.includes(file.mimetype)) {
                    cb(null, true);
                } else {
                    cb(new BadRequestException('Unsupported file type. Allowed: PDF, DOC, DOCX, images.'), false);
                }
            },
        }),
    )
    async uploadCertificateGroup(
        @Param('id') staffId: string,
        @UploadedFile() file: {
            filename: string;
            originalname: string;
            path?: string;
            mimetype?: string;
        },
        @Body() body: { recordIds?: string },
    ) {
        if (!file) throw new BadRequestException('No file uploaded');
        let recordIds: string[] = [];
        try {
            const parsed = JSON.parse(body?.recordIds || '');
            if (!Array.isArray(parsed)) throw new Error('not an array');
            recordIds = parsed.map((id) => String(id));
        } catch {
            throw new BadRequestException('recordIds must be a JSON array of 8 ids');
        }
        const localAbs = file.path || path.join(ensureInHouseDir(), file.filename);
        const safeName = sanitizeUploadFilename(file.originalname);
        const r2Key = `inhouse-documents/${staffId}/${Date.now()}_${safeName}`;
        await this.r2.promoteLocalFileToR2(
            localAbs,
            r2Key,
            file.mimetype || 'application/octet-stream',
        );
        try {
            const { records, previousPaths } = await this.service.attachCertificateDocument(
                staffId,
                recordIds,
                file.originalname,
                r2Key,
            );
            await this.deleteUnreferencedDocuments(previousPaths);
            return { success: true, records };
        } catch (err) {
            await this.r2.deleteStoredFile(r2Key);
            throw err;
        }
    }

    @Delete(':id/inhouse-training/certificate-group/document')
    @Roles(UserRole.ADMIN, UserRole.HR)
    async clearCertificateDocument(
        @Param('id') staffId: string,
        @Body() dto: UpdateInHouseCertificateGroupDto,
    ) {
        const { records, removedPaths } = await this.service.clearCertificateDocument(
            staffId,
            dto.recordIds,
        );
        await this.deleteUnreferencedDocuments(removedPaths);
        return { success: true, records };
    }

    /** Deletes a stored object only after no row still points at it. One object, one delete. */
    private async deleteUnreferencedDocuments(paths: string[]) {
        for (const stored of paths) {
            const still = await this.service.countDocumentPath(stored);
            if (still > 0) continue;
            try {
                await this.r2.deleteStoredFileOrThrow(stored);
            } catch {
                this.logger.warn(
                    `Certificate document reference was cleared but the stored file could not be deleted: ${stored}`,
                );
            }
        }
    }

    @Patch(':id/inhouse-training/:recordId')
    @Roles(UserRole.ADMIN, UserRole.HR)
    async update(
        @Param('id') staffId: string,
        @Param('recordId') recordId: string,
        @Body() dto: UpdateInHouseTrainingDto,
    ) {
        const record = await this.service.updateRecord(staffId, recordId, dto);
        return { success: true, record };
    }

    @Post(':id/inhouse-training/:recordId/upload')
    @Roles(UserRole.ADMIN, UserRole.HR)
    @UseInterceptors(
        FileInterceptor('file', {
            storage: diskStorage({
                destination: (_req, _file, cb) => cb(null, ensureInHouseDir()),
                filename: (_req, file, cb) =>
                    cb(null, `${Date.now()}_${file.originalname.replace(/\s+/g, '_')}`),
            }),
            limits: { fileSize: 10 * 1024 * 1024 },
            fileFilter: (_req, file, cb) => {
                if (ALLOWED_MIME.includes(file.mimetype)) {
                    cb(null, true);
                } else {
                    cb(new BadRequestException('Unsupported file type. Allowed: PDF, DOC, DOCX, images.'), false);
                }
            },
        }),
    )
    async upload(
        @Param('id') staffId: string,
        @Param('recordId') recordId: string,
        @UploadedFile() file: {
            filename: string;
            originalname: string;
            path?: string;
            mimetype?: string;
        },
        @Body()
        body: {
            enrollmentDate?: string;
            completionDate?: string;
            status?: string;
        },
    ) {
        if (!file) throw new BadRequestException('No file uploaded');
        const localAbs =
            file.path || path.join(ensureInHouseDir(), file.filename);
        const safeName = sanitizeUploadFilename(file.originalname);
        const r2Key = `inhouse-documents/${staffId}/${Date.now()}_${safeName}`;
        try {
            await this.r2.promoteLocalFileToR2(
                localAbs,
                r2Key,
                file.mimetype || 'application/octet-stream',
            );
        } catch (err) {
            throw err;
        }
        const emptyToNull = (v?: string) =>
            v === undefined || v === null || v === '' || v === 'null' ? null : v;
        const extras: {
            enrollmentDate?: string | null;
            completionDate?: string | null;
            status?: string | null;
        } = {};
        // Only update fields that were actually sent with the upload (do not wipe existing dates)
        if (body && Object.prototype.hasOwnProperty.call(body, 'enrollmentDate')) {
            extras.enrollmentDate = emptyToNull(body.enrollmentDate);
        }
        if (body && Object.prototype.hasOwnProperty.call(body, 'completionDate')) {
            extras.completionDate = emptyToNull(body.completionDate);
        }
        if (body && Object.prototype.hasOwnProperty.call(body, 'status')) {
            extras.status = emptyToNull(body.status);
        }
        const record = await this.service.setDocument(
            staffId,
            recordId,
            file.originalname,
            r2Key,
            extras,
        );
        return { success: true, record };
    }

    @Get(':id/inhouse-training/:recordId/document')
    @Roles(UserRole.ADMIN, UserRole.HR, UserRole.MANAGER)
    async download(
        @Param('id') staffId: string,
        @Param('recordId') recordId: string,
        @Res() res: Response,
    ) {
        const record = await this.service.getRecord(staffId, recordId);
        if (!record.documentPath) {
            throw new NotFoundException('No document attached to this record');
        }
        const stored = record.documentPath.replace(/\\/g, '/');
        const safeName = (record.documentName || 'document').replace(
            /[^a-zA-Z0-9._-]/g,
            '_',
        );
        const ext = path.extname(safeName).toLowerCase();
        const mimeFromExt =
            ext === '.pdf'
                ? 'application/pdf'
                : ext === '.png'
                  ? 'image/png'
                  : ext === '.jpg' || ext === '.jpeg'
                    ? 'image/jpeg'
                    : ext === '.webp'
                      ? 'image/webp'
                      : ext === '.gif'
                        ? 'image/gif'
                        : ext === '.doc'
                          ? 'application/msword'
                          : ext === '.docx'
                            ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
                            : 'application/octet-stream';

        if (stored.startsWith('inhouse-documents/')) {
            // Proxy R2 bytes so authenticated blob viewers work (redirect breaks CORS).
            const { buffer, contentType } = await this.r2.getObjectBuffer(stored);
            const mime =
                contentType && contentType !== 'application/octet-stream'
                    ? contentType
                    : mimeFromExt;
            res.setHeader('Content-Type', mime);
            res.setHeader('Content-Disposition', `inline; filename="${safeName}"`);
            res.setHeader('Cache-Control', 'private, max-age=60');
            return res.send(buffer);
        }
        if (isLegacyInhouseDocumentPath(stored)) {
            const absPath = stored.includes('/')
                ? path.isAbsolute(stored)
                    ? stored
                    : path.join(process.cwd(), stored)
                : path.join(ensureInHouseDir(), stored);
            if (!fs.existsSync(absPath)) {
                throw new NotFoundException('Document file is missing on the server');
            }
            res.setHeader('Content-Disposition', `inline; filename="${safeName}"`);
            res.setHeader('Content-Type', mimeFromExt);
            fs.createReadStream(absPath).pipe(res);
            return;
        }
        throw new NotFoundException('Document file is missing on the server');
    }
}
