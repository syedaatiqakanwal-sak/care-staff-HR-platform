import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, In, Repository } from 'typeorm';
import { InHouseTrainingTemplate } from './inhouse-training-template.entity';
import { InHouseTrainingRecord } from './inhouse-training-record.entity';
import { UpdateInHouseTrainingDto } from './dto/update-inhouse-training.dto';

/** Day 1 and the three refresher blocks. Each is eight separate records. */
const CERTIFICATE_SORT_ORDERS = [
    [10, 11, 12, 13, 14, 15, 16, 17],
    [130, 131, 132, 133, 134, 135, 136, 137],
    [150, 151, 152, 153, 154, 155, 156, 157],
    [170, 171, 172, 173, 174, 175, 176, 177],
];

@Injectable()
export class InHouseTrainingService {
    constructor(
        @InjectRepository(InHouseTrainingTemplate)
        private readonly templateRepo: Repository<InHouseTrainingTemplate>,
        @InjectRepository(InHouseTrainingRecord)
        private readonly recordRepo: Repository<InHouseTrainingRecord>,
        private readonly dataSource: DataSource,
    ) {}

    async findForStaff(staffId: string): Promise<InHouseTrainingRecord[]> {
        const rows = await this.recordRepo.find({
            where: { staffId },
            order: { sortOrder: 'ASC' },
        });
        return rows.map((r) => this.serializeRecord(r));
    }

    /** Ensure date-only fields are always YYYY-MM-DD for HTML date inputs. */
    private formatDateOnly(value: string | Date | null | undefined): string | null {
        if (value == null || value === '') return null;
        if (typeof value === 'string') {
            const match = value.trim().match(/^(\d{4}-\d{2}-\d{2})/);
            return match ? match[1] : null;
        }
        if (value instanceof Date && !Number.isNaN(value.getTime())) {
            return `${value.getUTCFullYear()}-${String(value.getUTCMonth() + 1).padStart(2, '0')}-${String(value.getUTCDate()).padStart(2, '0')}`;
        }
        return null;
    }

    private serializeRecord(record: InHouseTrainingRecord): InHouseTrainingRecord {
        return {
            ...record,
            enrollmentDate: this.formatDateOnly(record.enrollmentDate),
            completionDate: this.formatDateOnly(record.completionDate),
        };
    }

    /** Copies all template rows into staff-specific records. No-op (returns existing) if already initialized. */
    async initForStaff(staffId: string): Promise<InHouseTrainingRecord[]> {
        const existing = await this.recordRepo.find({ where: { staffId } });
        if (existing.length > 0) {
            return this.findForStaff(staffId);
        }

        const templates = await this.templateRepo.find({ order: { sortOrder: 'ASC' } });
        const records = templates.map((t) =>
            this.recordRepo.create({
                staffId,
                templateId: t.id,
                title: t.title,
                group: t.group,
                sortOrder: t.sortOrder,
                filterGroup: t.filterGroup,
                categoryHeader: t.categoryHeader,
                enrollmentDate: null,
                completionDate: null,
                status: null,
                documentPath: null,
                documentName: null,
            }),
        );
        await this.recordRepo.save(records);
        return this.findForStaff(staffId);
    }

    async updateRecord(
        staffId: string,
        recordId: string,
        dto: UpdateInHouseTrainingDto,
    ): Promise<InHouseTrainingRecord> {
        const record = await this.getRecord(staffId, recordId);

        if (dto.enrollmentDate !== undefined) {
            record.enrollmentDate = this.formatDateOnly(dto.enrollmentDate);
        }
        if (dto.completionDate !== undefined) {
            record.completionDate = this.formatDateOnly(dto.completionDate);
        }
        if (dto.status !== undefined) {
            record.status = dto.status || null;
        }

        const saved = await this.recordRepo.save(record);
        return this.serializeRecord(saved);
    }

    async setDocument(
        staffId: string,
        recordId: string,
        documentName: string,
        documentPath: string,
        extras?: {
            enrollmentDate?: string | null;
            completionDate?: string | null;
            status?: string | null;
        },
    ): Promise<InHouseTrainingRecord> {
        const record = await this.getRecord(staffId, recordId);
        record.documentName = documentName;
        record.documentPath = documentPath;
        // Persist dates/status sent with the upload so they are not lost if Save was not clicked
        if (extras && Object.prototype.hasOwnProperty.call(extras, 'enrollmentDate')) {
            record.enrollmentDate = this.formatDateOnly(extras.enrollmentDate);
        }
        if (extras && Object.prototype.hasOwnProperty.call(extras, 'completionDate')) {
            record.completionDate = this.formatDateOnly(extras.completionDate);
        }
        if (extras && Object.prototype.hasOwnProperty.call(extras, 'status')) {
            const status = extras.status || null;
            record.status =
                status && ['enrolled', 'progressing', 'completed'].includes(status)
                    ? status
                    : null;
        }
        const saved = await this.recordRepo.save(record);
        return this.serializeRecord(saved);
    }

    async getRecord(staffId: string, recordId: string): Promise<InHouseTrainingRecord> {
        const record = await this.recordRepo.findOne({ where: { id: recordId, staffId } });
        if (!record) {
            throw new NotFoundException('In-house training record not found');
        }
        return record;
    }

    /**
     * Writes the shared date and status onto all 8 certificate rows.
     * Uses the caller's transaction, so a caller can roll the write back.
     */
    async applyCertificateGroupUpdate(
        manager: EntityManager,
        staffId: string,
        recordIds: string[],
        dto: UpdateInHouseTrainingDto,
    ): Promise<InHouseTrainingRecord[]> {
        const records = await this.requireCertificateGroup(manager, staffId, recordIds);
        for (const record of records) {
            if (dto.enrollmentDate !== undefined) {
                record.enrollmentDate = this.formatDateOnly(dto.enrollmentDate);
            }
            if (dto.completionDate !== undefined) {
                record.completionDate = this.formatDateOnly(dto.completionDate);
            }
            if (dto.status !== undefined) {
                record.status = dto.status || null;
            }
        }
        return manager.getRepository(InHouseTrainingRecord).save(records);
    }

    async updateCertificateGroup(
        staffId: string,
        recordIds: string[],
        dto: UpdateInHouseTrainingDto,
    ): Promise<InHouseTrainingRecord[]> {
        const saved = await this.dataSource.transaction((manager) =>
            this.applyCertificateGroupUpdate(manager, staffId, recordIds, dto),
        );
        return saved.map((record) => this.serializeRecord(record));
    }

    /** Points all 8 rows at one already-stored document. Does not change dates. */
    async attachCertificateDocument(
        staffId: string,
        recordIds: string[],
        documentName: string,
        documentPath: string,
    ): Promise<{ records: InHouseTrainingRecord[]; previousPaths: string[] }> {
        const previousPaths: string[] = [];
        const saved = await this.dataSource.transaction(async (manager) => {
            const records = await this.requireCertificateGroup(manager, staffId, recordIds);
            for (const record of records) {
                if (record.documentPath && record.documentPath !== documentPath) {
                    previousPaths.push(record.documentPath);
                }
                record.documentName = documentName;
                record.documentPath = documentPath;
            }
            return manager.getRepository(InHouseTrainingRecord).save(records);
        });
        return {
            records: saved.map((record) => this.serializeRecord(record)),
            previousPaths: [...new Set(previousPaths)],
        };
    }

    /** Clears the document columns on all 8 rows. Does not delete the stored object. */
    async clearCertificateDocument(
        staffId: string,
        recordIds: string[],
    ): Promise<{ records: InHouseTrainingRecord[]; removedPaths: string[] }> {
        const removedPaths: string[] = [];
        const saved = await this.dataSource.transaction(async (manager) => {
            const records = await this.requireCertificateGroup(manager, staffId, recordIds);
            for (const record of records) {
                if (record.documentPath) removedPaths.push(record.documentPath);
                record.documentName = null;
                record.documentPath = null;
            }
            return manager.getRepository(InHouseTrainingRecord).save(records);
        });
        return {
            records: saved.map((record) => this.serializeRecord(record)),
            removedPaths: [...new Set(removedPaths)],
        };
    }

    async countDocumentPath(documentPath: string): Promise<number> {
        return this.recordRepo.count({ where: { documentPath } });
    }

    private async requireCertificateGroup(
        manager: EntityManager,
        staffId: string,
        recordIds: string[],
    ): Promise<InHouseTrainingRecord[]> {
        const unique = [...new Set(recordIds)];
        if (unique.length !== 8) {
            throw new BadRequestException('A certificate group must contain 8 records');
        }
        const records = await manager.getRepository(InHouseTrainingRecord).find({
            where: { staffId, id: In(unique) },
        });
        if (records.length !== 8) {
            throw new BadRequestException('Certificate group records were not found for this staff member');
        }
        const key = records
            .map((record) => record.sortOrder)
            .sort((a, b) => a - b)
            .join(',');
        const allowed = CERTIFICATE_SORT_ORDERS.some((orders) => orders.join(',') === key);
        if (!allowed) {
            throw new BadRequestException('These records are not a Rapid Induction certificate group');
        }
        return records;
    }
}
