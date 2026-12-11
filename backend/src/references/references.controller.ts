import { Controller, Get, Post, Body, Patch, Param, Delete, UseGuards, Req, ForbiddenException, HttpException, HttpStatus, Ip, Res, UnauthorizedException, UseInterceptors, UploadedFile, NotFoundException, Query } from '@nestjs/common';
import { ReferencesService } from './references.service';
import { AuthGuard } from '@nestjs/passport';
import { Roles } from '../auth/roles.decorator';
import { UserRole } from '../users/user.entity';
import { MANAGEMENT_ROLES, canViewOtherStaffProfiles } from '../users/role.utils';
import { RolesGuard } from '../auth/roles.guard';
import { Public } from '../auth/public.decorator';
import type { Response } from 'express';
import { FileInterceptor } from '@nestjs/platform-express';
import { diskStorage } from 'multer';
import { extname } from 'path';
import * as path from 'path';
import * as fs from 'fs';
import { R2FilesService } from '../common/r2-files.service';

@Controller('references')
@UseGuards(AuthGuard('jwt'), RolesGuard)
export class ReferencesController {
    constructor(private readonly referencesService: ReferencesService) { }

    @Post('send')
    async send(
        @Body() body: {
            staffId: string;
            referenceType: string;
            name: string;
            email: string;
            phone?: string;
            relationship?: string;
            yearsKnown?: string;
            message?: string;
            companyEmailConfirmed?: boolean;
        },
        @Req() req: any,
    ) {
        try {
            // Extract base URL from request headers as fallback
            let requestBaseUrl = '';
            const origin = req.headers?.origin;
            const referer = req.headers?.referer;
            
            if (origin) {
                requestBaseUrl = origin;
            } else if (referer) {
                try {
                    const url = new URL(referer);
                    requestBaseUrl = `${url.protocol}//${url.host}`;
                } catch {
                    // Invalid referer, ignore
                }
            } else if (req.headers?.host) {
                // Fallback to constructing from request
                const protocol = req.protocol || (req.secure ? 'https' : 'http');
                requestBaseUrl = `${protocol}://${req.headers.host}`;
            }

            // Use new secure link method instead of PDF attachment
            const reference = await this.referencesService.sendReferenceWithSecureLink(body, requestBaseUrl);
            return { success: true, reference };
        } catch (error: any) {
            // Return error with proper HTTP status code
            throw new HttpException(
                {
                    success: false,
                    message: error.message || 'Failed to send reference request',
                },
                error.status || HttpStatus.INTERNAL_SERVER_ERROR
            );
        }
    }

    @Get('analytics')
    @Roles(...MANAGEMENT_ROLES)
    async getAnalytics() {
        try {
            const analytics = await this.referencesService.getAnalytics();
            return { success: true, analytics };
        } catch (error: any) {
            throw new HttpException(
                {
                    success: false,
                    message: error.message || 'Failed to fetch analytics',
                },
                error.status || HttpStatus.INTERNAL_SERVER_ERROR
            );
        }
    }

    @Get('analytics/all')
    @Roles(...MANAGEMENT_ROLES)
    async getAllReferencesForAnalytics(
        @Query('page') page?: string,
        @Query('limit') limit?: string,
    ) {
        try {
            const result = await this.referencesService.getAllReferencesForAnalytics(
                page ? parseInt(page, 10) : 1,
                limit ? parseInt(limit, 10) : 100,
            );
            return { success: true, references: result.data, meta: result.meta };
        } catch (error: any) {
            throw new HttpException(
                {
                    success: false,
                    message: error.message || 'Failed to fetch references',
                },
                error.status || HttpStatus.INTERNAL_SERVER_ERROR
            );
        }
    }

    @Post('process-reminders')
    @Roles(...MANAGEMENT_ROLES)
    async processReminders(@Req() req: any) {
        try {
            // Extract base URL from request headers as fallback
            let requestBaseUrl = '';
            const origin = req.headers?.origin;
            const referer = req.headers?.referer;
            
            if (origin) {
                requestBaseUrl = origin;
            } else if (referer) {
                try {
                    const url = new URL(referer);
                    requestBaseUrl = `${url.protocol}//${url.host}`;
                } catch {
                    // Invalid referer, ignore
                }
            } else if (req.headers?.host) {
                const protocol = req.protocol || (req.secure ? 'https' : 'http');
                requestBaseUrl = `${protocol}://${req.headers.host}`;
            }

            const result = await this.referencesService.processAutomatedReminders(requestBaseUrl);
            return {
                success: true,
                message: `Reminder processing completed. Reviewed ${result.totalCandidates || 0} references, qualified ${result.processed}, sent ${result.sent}, errors: ${result.errors}`,
                result,
            };
        } catch (error: any) {
            throw new HttpException(
                {
                    success: false,
                    message: error.message || 'Failed to process reminders',
                },
                error.status || HttpStatus.INTERNAL_SERVER_ERROR
            );
        }
    }

    @Post('send-reminders-opened')
    @Roles(...MANAGEMENT_ROLES)
    async sendRemindersToOpenedNotSubmitted(@Req() req: any) {
        try {
            // Extract base URL from request headers as fallback
            let requestBaseUrl = '';
            const origin = req.headers?.origin;
            const referer = req.headers?.referer;
            
            if (origin) {
                requestBaseUrl = origin;
            } else if (referer) {
                try {
                    const url = new URL(referer);
                    requestBaseUrl = `${url.protocol}//${url.host}`;
                } catch {
                    // Invalid referer, ignore
                }
            } else if (req.headers?.host) {
                const protocol = req.protocol || (req.secure ? 'https' : 'http');
                requestBaseUrl = `${protocol}://${req.headers.host}`;
            }

            const result = await this.referencesService.sendManualReminders(requestBaseUrl);
            return {
                success: true,
                message: `Manual reminders completed. Reviewed ${result.totalCandidates || 0} references, qualified ${result.processed}, sent ${result.sent}, errors: ${result.errors}`,
                result,
            };
        } catch (error: any) {
            throw new HttpException(
                {
                    success: false,
                    message: error.message || 'Failed to send reminders',
                },
                error.status || HttpStatus.INTERNAL_SERVER_ERROR
            );
        }
    }

    @Patch(':id')
    @Roles(...MANAGEMENT_ROLES)
    update(@Param('id') id: string, @Body() body) {
        return this.referencesService.update(id, body);
    }

    @Delete(':id')
    @Roles(...MANAGEMENT_ROLES)
    remove(
        @Param('id') id: string,
        @Req() req: { user: { userId: string; role: string } },
        @Body() body?: { reason?: string },
        @Query('reason') reasonQuery?: string,
    ) {
        return this.referencesService.remove(id, req.user, body?.reason ?? reasonQuery);
    }

    @Get(':id')
    @Roles(...MANAGEMENT_ROLES)
    async getReference(@Param('id') id: string) {
        try {
            const reference = await this.referencesService.findOne(id);
            if (!reference) {
                throw new HttpException(
                    {
                        success: false,
                        message: 'Reference not found',
                    },
                    HttpStatus.NOT_FOUND
                );
            }
            const [flagged] = await this.referencesService.attachFlags([reference]);
            // Ensure all fields are included, especially submissionData
            return { 
                success: true, 
                reference: {
                    ...flagged,
                    submissionData: reference.submissionData || null,
                }
            };
        } catch (error: any) {
            // Log the error for debugging
            console.error(`[GET Reference] Error fetching reference ${id}:`, error);
            throw new HttpException(
                {
                    success: false,
                    message: error.message || 'Failed to fetch reference',
                    error: process.env.NODE_ENV === 'development' ? error.stack : undefined,
                },
                error.status || HttpStatus.INTERNAL_SERVER_ERROR
            );
        }
    }

    @Get(':id/download')
    @Roles(...MANAGEMENT_ROLES)
    async downloadReferencePDF(@Param('id') id: string, @Res() res: Response) {
        try {
            const pdfBuffer = await this.referencesService.generateSubmittedReferencePDF(id);
            
            const reference = await this.referencesService.findOne(id);
            const candidateName = reference?.staff 
                ? `${reference.staff.firstName || ''} ${reference.staff.middleName || ''} ${reference.staff.lastName || ''}`.trim().replace(/\s+/g, '_')
                : 'Unknown';
            const refName = reference?.name?.replace(/\s+/g, '_') || 'Unknown';
            const dateStr = reference?.submittedAt 
                ? new Date(reference.submittedAt).toISOString().split('T')[0]
                : new Date().toISOString().split('T')[0];
            
            res.setHeader('Content-Type', 'application/pdf');
            res.setHeader('Content-Disposition', `attachment; filename="Reference_${candidateName}_${refName}_${dateStr}.pdf"`);
            res.send(pdfBuffer);
        } catch (error: any) {
            throw new HttpException(
                {
                    success: false,
                    message: error.message || 'Failed to generate PDF',
                },
                error.status || HttpStatus.INTERNAL_SERVER_ERROR
            );
        }
    }

    @Post(':id/remind')
    @Roles(...MANAGEMENT_ROLES)
    async sendReminder(
        @Param('id') id: string,
        @Req() req: any,
    ) {
        try {
            // Extract base URL from request headers as fallback
            let requestBaseUrl = '';
            const origin = req.headers?.origin;
            const referer = req.headers?.referer;
            
            if (origin) {
                requestBaseUrl = origin;
            } else if (referer) {
                try {
                    const url = new URL(referer);
                    requestBaseUrl = `${url.protocol}//${url.host}`;
                } catch {
                    // Invalid referer, ignore
                }
            } else if (req.headers?.host) {
                const protocol = req.protocol || (req.secure ? 'https' : 'http');
                requestBaseUrl = `${protocol}://${req.headers.host}`;
            }

            // Try new secure link method first, fallback to legacy if no token
            try {
                return await this.referencesService.sendReminderWithSecureLink(id, requestBaseUrl);
            } catch (error: any) {
                // Fallback to legacy PDF method if token doesn't exist
                if (error.message?.includes('secure token')) {
                    return await this.referencesService.sendReminder(id);
                }
                throw error;
            }
        } catch (error: any) {
            throw new HttpException(
                {
                    success: false,
                    message: error.message || 'Failed to send reminder',
                },
                error.status || HttpStatus.INTERNAL_SERVER_ERROR
            );
        }
    }
}

// Public controller for reference submission (no auth required)
@Controller('reference')
export class ReferenceSubmissionController {
    constructor(private readonly referencesService: ReferencesService) { }

    // Alias route for convenience: GET /api/v1/reference/:token
    @Public()
    @Get(':token')
    async getReferenceFormByToken(@Param('token') token: string, @Ip() ipAddress: string) {
        return this.getReferenceForm(token, ipAddress);
    }

    @Public()
    @Get('submit/:token')
    async getReferenceForm(@Param('token') token: string, @Ip() ipAddress: string) {
        try {
            const reference = await this.referencesService.validateAndOpenToken(token, ipAddress);
            
            // Return reference data for form rendering
            const staff = await (this.referencesService as any).staffRepository.findOne({
                where: { id: reference.staffId },
                relations: ['user'],
            });
            const candidateName = staff
                ? `${staff.firstName || ''} ${staff.middleName || ''} ${staff.lastName || ''}`.trim()
                : 'N/A';

            return {
                success: true,
                reference: {
                    id: reference.id,
                    token: reference.token,
                    referenceType: reference.referenceType,
                    candidateName,
                    name: reference.name,
                    email: reference.email,
                    status: reference.status,
                },
            };
        } catch (error: any) {
            throw new HttpException(
                {
                    success: false,
                    message: error.message || 'Invalid or expired reference link',
                },
                error.status || HttpStatus.BAD_REQUEST
            );
        }
    }

    @Public()
    @Post('submit/:token')
    async submitReference(
        @Param('token') token: string,
        @Body() submissionData: any,
        @Ip() ipAddress: string,
    ) {
        try {
            const reference = await this.referencesService.submitReference(token, submissionData, ipAddress);
            return {
                success: true,
                message: 'Thank you. Your reference has been successfully submitted.',
                reference: {
                    id: reference.id,
                    status: reference.status,
                    submittedAt: reference.submittedAt,
                },
            };
        } catch (error: any) {
            throw new HttpException(
                {
                    success: false,
                    message: error.message || 'Failed to submit reference',
                },
                error.status || HttpStatus.BAD_REQUEST
            );
        }
    }
}

@Controller('staff/:staffId/references')
@UseGuards(AuthGuard('jwt'), RolesGuard)
export class StaffReferencesController {
    constructor(
        private readonly referencesService: ReferencesService,
        private readonly r2: R2FilesService,
    ) { }

    @Post()
    @Roles(...MANAGEMENT_ROLES)
    create(@Param('staffId') staffId: string, @Body() body) {
        return this.referencesService.create({
            ...body,
            staffId: staffId,
        });
    }

    @Post('upload')
    @UseInterceptors(
        FileInterceptor('file', {
            storage: diskStorage({
                destination: (_req, _file, cb) => {
                    const uploadPath = './uploads/references';
                    if (!fs.existsSync(uploadPath)) {
                        fs.mkdirSync(uploadPath, { recursive: true });
                    }
                    cb(null, uploadPath);
                },
                filename: (_req, file, cb) => {
                    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1e9);
                    cb(null, `ref-${uniqueSuffix}${extname(file.originalname)}`);
                },
            }),
            limits: { fileSize: 10 * 1024 * 1024 },
            fileFilter: (_req, file, cb) => {
                const allowed = /pdf|jpg|jpeg|png|doc|docx/;
                const ext = allowed.test(extname(file.originalname).toLowerCase());
                if (ext) {
                    cb(null, true);
                } else {
                    cb(new Error('Only PDF, images and Word documents allowed'), false);
                }
            },
        })
    )
    async uploadReference(
        @Param('staffId') staffId: string,
        @UploadedFile() file: { path: string; originalname: string; filename?: string; size?: number; mimetype?: string },
        @Body() body: { referenceType: string; refereeName: string; refereeEmail?: string },
        @Req() req,
    ) {
        const user = req.user;
        if (!canViewOtherStaffProfiles(user.role)) {
            const isOwner = await this.referencesService.verifyStaffOwnership(
                staffId, user.userId
            );
            if (!isOwner) {
                throw new ForbiddenException('You can only manage your own references');
            }
        }
        if (!file) {
            throw new HttpException('No file uploaded', HttpStatus.BAD_REQUEST);
        }
        return this.referencesService.createUploadedReference(staffId, {
            file,
            referenceType: body.referenceType || 'professional',
            refereeName: body.refereeName || 'Uploaded Reference',
            refereeEmail: body.refereeEmail || null,
        });
    }

    @Get(':referenceId/download-uploaded')
    async downloadUploadedReference(
        @Param('staffId') staffId: string,
        @Param('referenceId') referenceId: string,
        @Res() res: Response,
        @Req() req,
    ) {
        const user = req.user;
        const resolvedStaffId = await this.referencesService.resolveStaffProfileId(staffId);
        if (!canViewOtherStaffProfiles(user.role)) {
            const isOwner = await this.referencesService.verifyStaffOwnership(
                resolvedStaffId, user.userId
            );
            if (!isOwner) {
                throw new ForbiddenException('You can only view your own references');
            }
        }

        const reference = await this.referencesService.findOne(referenceId);

        if (!reference?.uploadedFilePath) {
            throw new NotFoundException('No uploaded file found for this reference');
        }

        const served = await this.referencesService.resolveUploadedFileServe(
            reference.uploadedFilePath,
        );
        if (served.kind === 'r2') {
            // Proxy bytes so authenticated blob viewers work (R2 redirect breaks CORS).
            const { buffer, contentType } = await this.r2.getObjectBuffer(served.r2Key);
            const fileName = (reference.uploadedFileName || 'reference').replace(
                /[^a-zA-Z0-9._-]/g,
                '_',
            );
            const ext = path.extname(fileName).toLowerCase();
            const mimeFromExt =
                ext === '.pdf'
                    ? 'application/pdf'
                    : ext === '.png'
                      ? 'image/png'
                      : ext === '.jpg' || ext === '.jpeg'
                        ? 'image/jpeg'
                        : 'application/octet-stream';
            const mime =
                contentType && contentType !== 'application/octet-stream'
                    ? contentType
                    : mimeFromExt;
            res.setHeader('Content-Type', mime);
            res.setHeader('Content-Disposition', `inline; filename="${fileName}"`);
            res.setHeader('Cache-Control', 'private, max-age=60');
            return res.send(buffer);
        }

        const localName = (reference.uploadedFileName || 'reference').replace(
            /[^a-zA-Z0-9._-]/g,
            '_',
        );
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', `inline; filename="${localName}"`);
        return res.sendFile(served.absPath);
    }

    @Get('received')
    async findReceived(@Param('staffId') staffId: string, @Req() req) {
        const user = req.user;
        const resolvedStaffId = await this.referencesService.resolveStaffProfileId(staffId);
        if (!canViewOtherStaffProfiles(user.role)) {
            const isOwner = await this.referencesService.verifyStaffOwnership(resolvedStaffId, user.userId);
            if (!isOwner) {
                throw new ForbiddenException('You can only view your own references');
            }
        }
        return this.referencesService.findReceived(resolvedStaffId);
    }

    @Get()
    async findAll(@Param('staffId') staffId: string, @Req() req) {
        const user = req.user;
        const resolvedStaffId = await this.referencesService.resolveStaffProfileId(staffId);
        if (!canViewOtherStaffProfiles(user.role)) {
            const isOwner = await this.referencesService.verifyStaffOwnership(resolvedStaffId, user.userId);
            if (!isOwner) {
                throw new ForbiddenException('You can only view your own references');
            }
        }

        return this.referencesService.findAll(resolvedStaffId);
    }
}
