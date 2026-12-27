import { CreateDateColumn, Entity, PrimaryColumn } from 'typeorm';

/** Was schon als Mitteilung hinausging, damit nichts doppelt klingelt. */
@Entity('push_notices')
export class PushNoticeEntity {
  @PrimaryColumn({ name: 'user_id', type: 'uuid' })
  userId: string;

  @PrimaryColumn({ name: 'notice_key', type: 'text' })
  noticeKey: string;

  @CreateDateColumn({ name: 'sent_at', type: 'timestamptz' })
  sentAt: Date;
}
