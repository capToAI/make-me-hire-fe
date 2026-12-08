import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { User } from '../../users/entities/user.entity';
import { Resume } from '../../resumes/entities/resume.entity';

/**
 * Entity representing a historical ATS evaluation record.
 * Captures job details, match metrics, strengths, gaps, and recommendations.
 */
@Entity('ats_evaluations')
export class AtsEvaluation {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Index()
  @Column({ name: 'user_id' })
  userId!: number;

  @Index()
  @Column({ name: 'resume_id', type: 'uuid' })
  resumeId!: string;

  @Column({ name: 'job_title', length: 255, default: 'Target Role' })
  jobTitle!: string;

  @Column({ name: 'job_description', type: 'text' })
  jobDescription!: string;

  @Column({ type: 'int' })
  score!: number;

  @Column({ length: 50 })
  rank!: string;

  @Column({ type: 'text', nullable: true })
  summary!: string;

  @Column({ name: 'matched_keywords', type: 'jsonb', default: () => "'[]'" })
  matchedKeywords!: string[];

  @Column({ name: 'missing_keywords', type: 'jsonb', default: () => "'[]'" })
  missingKeywords!: string[];

  @Column({ name: 'matched_skills', type: 'jsonb', default: () => "'[]'" })
  matchedSkills!: string[];

  @Column({ name: 'missing_skills', type: 'jsonb', default: () => "'[]'" })
  missingSkills!: string[];

  @Column({ type: 'jsonb', default: () => "'[]'" })
  strengths!: string[];

  @Column({ type: 'jsonb', default: () => "'[]'" })
  improvements!: string[];

  @Column({ type: 'jsonb', default: () => "'[]'" })
  recommendations!: string[];

  // --- Requirement-based scoring (scoring_version 2+). All nullable: rows created by
  // the old scorer have NULL here and must never be reused as a tailoring baseline. ---

  /** sha256 of the normalised job description (see prepareJobDescription). */
  @Column({ name: 'jd_hash', type: 'varchar', length: 64, nullable: true })
  jdHash!: string | null;

  /** Parsed and verified job requirements (JobRequirements). */
  @Column({ name: 'job_requirements', type: 'jsonb', nullable: true })
  jobRequirements!: Record<string, any> | null;

  /** Per-requirement status + evidence (RequirementResult[]). */
  @Column({ name: 'requirement_results', type: 'jsonb', nullable: true })
  requirementResults!: Record<string, any>[] | null;

  /** Pillar points and caps (ScoreBreakdown). */
  @Column({ name: 'score_breakdown', type: 'jsonb', nullable: true })
  scoreBreakdown!: Record<string, any> | null;

  /** 'ai' or 'heuristic'. */
  @Column({ type: 'varchar', length: 20, nullable: true })
  engine!: string | null;

  /** Prompt versions used, e.g. "jd-parser@1.0.0+ats-assess@2.0.0". */
  @Column({ name: 'prompt_version', type: 'varchar', length: 50, nullable: true })
  promptVersion!: string | null;

  /** Score formula version ("2"), or "heuristic". NULL = old scorer. */
  @Column({ name: 'scoring_version', type: 'varchar', length: 20, nullable: true })
  scoringVersion!: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz', default: () => 'CURRENT_TIMESTAMP' })
  createdAt!: Date;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user!: User;

  @ManyToOne(() => Resume, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'resume_id' })
  resume!: Resume;
}
