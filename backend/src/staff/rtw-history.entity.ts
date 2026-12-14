import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';
import { StaffProfile } from './staff-profile.entity';

@Entity('rtw_history')
export class RtwHistory {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index()
  @Column()
  staffId: string;

  @ManyToOne(() => StaffProfile, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'staffId' })
  staffProfile: StaffProfile;

  /** Where this snapshot came from: primary form, further form, or add-rtw archive. */
  @Column({ type: 'varchar', length: 32, default: 'archive' })
  source: string;

  @Column({ type: 'boolean', nullable: true, default: null })
  isUkNational: boolean | null;

  @Column({ type: 'boolean', nullable: true, default: null })
  isEeaNational: boolean | null;

  @Column({ type: 'varchar', length: 100, nullable: true, default: null })
  visaType: string | null;

  @Column({ type: 'varchar', length: 100, nullable: true, default: null })
  visaOrBrpNumber: string | null;

  @Column({ type: 'varchar', length: 64, nullable: true, default: null })
  shareCode: string | null;

  @Column({ type: 'date', nullable: true })
  visaExpiryDate: string | null;

  @Column({ type: 'date', nullable: true })
  shareCodeGeneratedDate: string | null;

  @Column({ type: 'boolean', default: false })
  rightToWorkCheckCompleted: boolean;

  @Column({ type: 'date', nullable: true })
  rightToWorkCheckDate: string | null;

  @Column({ type: 'date', nullable: true })
  rightToWorkCheckExpiryDate: string | null;

  @Column({ type: 'uuid', nullable: true })
  shareCodeDocumentId: string | null;

  @Column({ type: 'uuid', nullable: true })
  rightToWorkDocumentId: string | null;

  @Column({ type: 'timestamptz', default: () => 'NOW()' })
  archivedAt: Date;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
