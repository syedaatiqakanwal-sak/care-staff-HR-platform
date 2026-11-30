import {
    Body,
    Controller,
    Get,
    Param,
    Patch,
    Post,
    Request,
    UseGuards,
    BadRequestException,
    ForbiddenException,
    NotFoundException,
    UnauthorizedException,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { AuthGuard } from '@nestjs/passport';
import * as bcrypt from 'bcrypt';
import { UsersService } from './users.service';
import { User, UserRole } from './user.entity';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { CreateUserDto } from './dto/create-user.dto';
import { ResetUserPasswordDto } from './dto/reset-user-password.dto';
import { ChangeOwnPasswordDto } from './dto/change-own-password.dto';
import { generateTemporaryPassword } from './password-generator.util';
import { MANAGEMENT_ROLES } from './role.utils';
import { UpdateUserRoleDto } from './dto/update-user-role.dto';
import { StaffService } from '../staff/staff.service';
import { AuditService } from '../audit/audit.service';
import { AuditAction } from '../audit/audit-action.enum';
import { clientIpFromRequest } from '../audit/audit-request.util';
import { EmailService } from '../email/email.service';
import type { Request as ExpressRequest } from 'express';

@Controller('users')
@UseGuards(AuthGuard('jwt'), RolesGuard)
export class UsersController {
    constructor(
        private readonly usersService: UsersService,
        private readonly staffService: StaffService,
        private readonly audit: AuditService,
        private readonly emailService: EmailService,
    ) {}

    @Get()
    @Roles(UserRole.ADMIN)
    async listUsers() {
        const users = await this.usersService.findAllSummaries();
        return {
            success: true,
            users: users.map((u) => ({
                id: u.id,
                email: u.email,
                role: (u.role as UserRole).toLowerCase(),
                isActive: u.isActive,
                readOnly: u.readOnly ?? false,
                lastLoginAt: u.lastLoginAt,
                createdAt: u.createdAt,
            })),
        };
    }

    @Post()
    @Roles(...MANAGEMENT_ROLES)
    async createUser(
        @Body() dto: CreateUserDto,
        @Request() req: ExpressRequest & { user: { userId: string; role: string } },
    ) {
        const email = dto.email.toLowerCase().trim();
        if (await this.usersService.exists(email)) {
            throw new BadRequestException('Email already registered');
        }

        let lcaNumber: string | undefined;
        if (dto.role === UserRole.STAFF) {
            if (!dto.firstName?.trim() || !dto.lastName?.trim()) {
                throw new BadRequestException('firstName and lastName are required for STAFF users');
            }
            lcaNumber = await this.staffService.resolveLcaNumber(dto.lcaNumber);
        }

        const hashedPassword = await bcrypt.hash(dto.password, 12);
        const user = await this.usersService.create({
            email,
            password: hashedPassword,
            role: dto.role,
            readOnly: dto.readOnly ?? false,
            isActive: dto.isActive ?? true,
        });

        if (user.role === UserRole.STAFF) {
            await this.staffService.createProfile(
                user,
                dto.firstName!.trim(),
                dto.lastName!.trim(),
                dto.phone,
                dto.ilccsNumber,
                dto.department?.trim() || undefined,
                lcaNumber,
                dto.middleName?.trim(),
                dto.startDate?.trim() || undefined,
            );
        }

        await this.audit.log({
            userId: req.user.userId,
            userRole: req.user.role,
            action: AuditAction.CREATE,
            entityType: 'user',
            entityId: user.id,
            summary: `Created user ${email} with role ${user.role}`,
            ipAddress: clientIpFromRequest(req),
        });

        return {
            success: true,
            user: {
                id: user.id,
                email: user.email,
                role: user.role.toLowerCase(),
                isActive: user.isActive,
                readOnly: user.readOnly,
            },
        };
    }

    @Patch(':id')
    @Roles(UserRole.ADMIN)
    async updateUser(
        @Param('id') id: string,
        @Body() dto: UpdateUserRoleDto,
        @Request() req: ExpressRequest & { user: { userId: string; role: string } },
    ) {
        const existing = await this.usersService.findById(id);
        if (!existing) {
            throw new NotFoundException('User not found');
        }

        if (dto.role !== undefined && dto.role !== UserRole.STAFF && existing.role === UserRole.STAFF) {
            // Staff profile may remain orphaned; acceptable for phase 1 (admin reassigns role)
        }

        const updated = await this.usersService.update(id, {
            ...(dto.role !== undefined ? { role: dto.role } : {}),
            ...(dto.readOnly !== undefined ? { readOnly: dto.readOnly } : {}),
            ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
        });

        if (!updated) {
            throw new NotFoundException('User not found');
        }

        const changes: string[] = [];
        if (dto.role !== undefined && dto.role !== existing.role) {
            changes.push(`role ${existing.role} → ${dto.role}`);
        }
        if (dto.readOnly !== undefined && dto.readOnly !== existing.readOnly) {
            changes.push(`readOnly → ${dto.readOnly}`);
        }
        if (dto.isActive !== undefined && dto.isActive !== existing.isActive) {
            changes.push(`isActive → ${dto.isActive}`);
        }
        if (changes.length > 0) {
            await this.audit.log({
                userId: req.user.userId,
                userRole: req.user.role,
                action: AuditAction.UPDATE,
                entityType: 'user',
                entityId: id,
                summary: `Updated user ${existing.email}: ${changes.join(', ')}`,
                ipAddress: clientIpFromRequest(req),
            });
        }

        return {
            success: true,
            user: {
                id: updated.id,
                email: updated.email,
                role: updated.role.toLowerCase(),
                isActive: updated.isActive,
                readOnly: updated.readOnly,
            },
        };
    }

    @Post('me/change-password')
    @Throttle({ default: { ttl: 900000, limit: 5 } })
    async changeOwnPassword(
        @Body() dto: ChangeOwnPasswordDto,
        @Request() req: ExpressRequest & { user: { userId: string; role: string } },
    ) {
        const userId = req.user.userId;
        const user = await this.usersService.findByIdWithPassword(userId);
        if (!user) {
            throw new NotFoundException('User not found');
        }

        const currentMatches = await bcrypt.compare(dto.currentPassword, user.password);
        if (!currentMatches) {
            throw new UnauthorizedException('Current password is incorrect');
        }

        const hashedPassword = await bcrypt.hash(dto.newPassword, 12);
        const updated = await this.usersService.update(userId, {
            password: hashedPassword,
            resetOtp: null,
            resetOtpExpiry: null,
        } as unknown as Partial<User>);
        if (!updated) {
            throw new NotFoundException('User not found');
        }

        await this.audit.log({
            userId,
            userRole: req.user.role,
            action: AuditAction.UPDATE,
            entityType: 'user',
            entityId: userId,
            summary: `Changed own password for ${user.email}`,
            ipAddress: clientIpFromRequest(req),
        });

        return { success: true };
    }

    @Post(':id/reset-password')
    @Roles(...MANAGEMENT_ROLES)
    async resetUserPassword(
        @Param('id') id: string,
        @Body() dto: ResetUserPasswordDto,
        @Request() req: ExpressRequest & { user: { userId: string; role: string } },
    ) {
        if (req.user.userId === id) {
            throw new ForbiddenException('Use the account recovery flow to reset your own password');
        }

        const targetUser = await this.usersService.findById(id);
        if (!targetUser) {
            throw new NotFoundException('User not found');
        }

        const plainPassword = dto.autoGenerate
            ? generateTemporaryPassword()
            : dto.password;
        if (!plainPassword) {
            throw new BadRequestException('Password is required when autoGenerate is false');
        }

        const hashedPassword = await bcrypt.hash(plainPassword, 12);
        const updated = await this.usersService.update(id, {
            password: hashedPassword,
            resetOtp: null,
            resetOtpExpiry: null,
        } as unknown as Partial<User>);
        if (!updated) {
            throw new NotFoundException('User not found');
        }

        await this.audit.log({
            userId: req.user.userId,
            userRole: req.user.role,
            action: AuditAction.UPDATE,
            entityType: 'user',
            entityId: targetUser.id,
            summary: `Reset password for user ${targetUser.email}`,
            ipAddress: clientIpFromRequest(req),
        });

        let emailSent = false;
        if (dto.sendEmail) {
            try {
                const fullName = await this.staffDisplayName(id, targetUser.email);
                await this.emailService.sendTemporaryPasswordEmail(
                    targetUser.email,
                    fullName,
                    plainPassword,
                );
                emailSent = true;
            } catch (error) {
                const reason = error instanceof Error ? error.message : 'Email send failed';
                console.error(
                    `Temporary password email failed for user ${targetUser.email}: ${reason}`,
                );
            }
        }

        return {
            success: true,
            password: dto.autoGenerate ? plainPassword : null,
            emailSent,
        };
    }

    private async staffDisplayName(userId: string, fallback: string): Promise<string> {
        try {
            const profile = await this.staffService.getProfileByUserId(userId);
            const name = [profile.firstName, profile.middleName, profile.lastName]
                .filter((part): part is string => typeof part === 'string' && part.trim().length > 0)
                .map((part) => part.trim())
                .join(' ');
            return name || fallback;
        } catch (error) {
            if (error instanceof NotFoundException) return fallback;
            throw error;
        }
    }
}
