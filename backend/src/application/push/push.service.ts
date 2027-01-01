import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import {
  ALERT_PREFIX,
  OFFER_PREFIX,
  SALE_PREFIX,
  alertNotices,
  offerNotices,
  questionNotices,
  saleNotice,
  type PushMessage,
} from '../../domain/push/notices';
import { arePushKeys, isPushServiceEndpoint } from '../../domain/push/push-endpoint';
import {
  AnkaufWatchOfferEntity,
  DetectedEbaySaleEntity,
  PushNoticeEntity,
  PushSubscriptionEntity,
} from '../../infrastructure/database/entities';
import { EbayQuestionService } from '../ebay/ebay-question.service';
import { OpsStatusService } from '../ops-status/ops-status.service';
import { PushSender, type PushResult, type PushTarget } from './push-sender';

const TEST_MESSAGE: PushMessage = {
  title: 'Testmitteilung',
  body: 'Mitteilungen kommen auf diesem Gerät an.',
  url: '/mitteilungen',
  tag: 'test',
};

@Injectable()
export class PushService {
  private readonly logger = new Logger(PushService.name);

  constructor(
    private readonly sender: PushSender,
    private readonly ops: OpsStatusService,
    private readonly questions: EbayQuestionService,
    private readonly config: ConfigService,
    @InjectRepository(PushSubscriptionEntity) private readonly subscriptions: Repository<PushSubscriptionEntity>,
    @InjectRepository(PushNoticeEntity) private readonly notices: Repository<PushNoticeEntity>,
    @InjectRepository(DetectedEbaySaleEntity) private readonly sales: Repository<DetectedEbaySaleEntity>,
    @InjectRepository(AnkaufWatchOfferEntity) private readonly offers: Repository<AnkaufWatchOfferEntity>,
  ) {}

  publicKey(): string {
    return this.sender.publicKey();
  }

  /** Dasselbe Gerät darf sich beliebig oft melden; createdAt bleibt dann stehen. */
  async subscribe(userId: string, target: PushTarget): Promise<void> {
    if (!isPushServiceEndpoint(target.endpoint) || !arePushKeys(target)) {
      throw new BadRequestException('Dieser Browser liefert keine bekannte Push-Adresse.');
    }
    const { endpoint, p256dh, auth } = target;
    await this.subscriptions.upsert({ userId, endpoint, p256dh, auth }, ['endpoint']);
  }

  async unsubscribe(userId: string, endpoint: string): Promise<void> {
    await this.subscriptions.delete({ userId, endpoint });
  }

  async sendTest(userId: string, endpoint: string): Promise<PushResult> {
    const target = await this.subscriptions.findOneBy({ userId, endpoint });
    if (!target) throw new NotFoundException('Dieses Gerät ist nicht angemeldet. Schalte die Mitteilungen neu ein.');
    const [result] = await this.deliver([target], TEST_MESSAGE);
    return result;
  }

  /**
   * Ein Durchgang: neue Verkäufe, offene Störungen und neue Angebote melden, jede einmal.
   * Eine Störung darf erneut klingeln, wenn sie zwischendurch weg war.
   */
  async notifyDue(): Promise<number> {
    const userId = this.config.get<string>('APP_USER_ID')?.trim();
    if (!userId) return 0;
    let targets = await this.subscriptions.find({ where: { userId }, order: { createdAt: 'ASC' } });
    if (targets.length === 0) return 0;

    const since = targets[0].createdAt;
    const due = [
      saleNotice(await this.newSales(userId, since)),
      ...(await this.newQuestions(userId, since)),
      ...(await this.newAlerts(userId)),
      ...offerNotices(await this.newOffers(userId, since)),
    ];
    let sent = 0;
    for (const notice of due) {
      if (!notice) continue;
      const results = await this.deliver(targets, notice);
      targets = targets.filter((_, index) => results[index] !== 'gone');
      // Hat kein Gerät sie angenommen, versucht es der nächste Durchgang wieder.
      if (!results.includes('delivered')) continue;
      await this.markSent(userId, notice.keys);
      sent += 1;
    }
    return sent;
  }

  private async markSent(userId: string, keys: string[]): Promise<void> {
    const offerIds = keys.filter((key) => key.startsWith(OFFER_PREFIX)).map((key) => key.slice(OFFER_PREFIX.length));
    if (offerIds.length > 0) {
      await this.offers.update({ id: In(offerIds) }, { announcedAt: new Date() });
      return;
    }
    await this.notices.upsert(
      keys.map((noticeKey) => ({ userId, noticeKey })),
      ['userId', 'noticeKey'],
    );
  }

  /** Neue Treffer der Suchaufträge, solange der letzte Lauf sie noch gesehen hat. */
  private async newOffers(userId: string, since: Date) {
    const rows = await this.offers
      .createQueryBuilder('offer')
      .innerJoinAndSelect('offer.watch', 'watch')
      .where('watch.userId = :userId', { userId })
      .andWhere('offer.announcedAt IS NULL')
      .andWhere('offer.createdAt >= :since', { since })
      .andWhere('offer.lastSeenAt = watch.lastCheckedAt')
      .orderBy('offer.priceEur', 'ASC')
      .getMany();
    return rows.map((row) => ({
      id: row.id,
      watchId: row.watchId,
      keywords: row.watch.keywords,
      title: row.title,
      priceEur: row.priceEur,
    }));
  }

  private async newQuestions(userId: string, since: Date) {
    const open = questionNotices(await this.questions.unreadSince(userId, since));
    if (open.length === 0) return [];
    const known = await this.notices.findBy({ userId, noticeKey: In(open.flatMap((notice) => notice.keys)) });
    return open.filter((notice) => !known.some((row) => notice.keys.includes(row.noticeKey)));
  }

  /** Verkäufe von vor dem Einschalten bleiben still. */
  private async newSales(userId: string, since: Date) {
    const rows = await this.sales
      .createQueryBuilder('sale')
      .where('sale.userId = :userId', { userId })
      .andWhere('sale.status IN (:...statuses)', { statuses: ['pending', 'unmatched'] })
      .andWhere('sale.createdAt >= :since', { since })
      .andWhere(
        `NOT EXISTS (SELECT 1 FROM push_notices notice
          WHERE notice.user_id = sale.user_id AND notice.notice_key = :prefix || sale.id::text)`,
        { prefix: SALE_PREFIX },
      )
      .orderBy('sale.soldAt', 'DESC')
      .getMany();
    return rows.map((row) => ({
      id: row.id,
      title: row.title,
      salePriceEur: row.salePriceEur,
      matched: row.status === 'pending',
    }));
  }

  private async newAlerts(userId: string) {
    const codes = (await this.ops.status()).warnings.map((warning) => warning.code);
    const open = alertNotices(codes);
    const openKeys = open.flatMap((notice) => notice.keys);
    const known = (await this.notices.findBy({ userId }))
      .map((notice) => notice.noticeKey)
      .filter((key) => key.startsWith(ALERT_PREFIX));

    // Konnte der Status etwas nicht lesen, heißt „fehlt“ nicht „behoben“.
    const readable = !codes.some((code) => code.startsWith('check.') || code.startsWith('dependency.'));
    const resolved = known.filter((key) => !openKeys.includes(key));
    if (readable && resolved.length > 0) await this.notices.delete({ userId, noticeKey: In(resolved) });

    return open.filter((notice) => !notice.keys.some((key) => known.includes(key)));
  }

  private async deliver(targets: PushSubscriptionEntity[], message: PushMessage): Promise<PushResult[]> {
    const results = await Promise.all(targets.map((target) => this.sender.send(target, message)));
    const gone = targets.filter((_, index) => results[index] === 'gone').map((target) => target.id);
    if (gone.length > 0) {
      await this.subscriptions.delete(gone);
      this.logger.log(`${gone.length} abgemeldete Geräte entfernt.`);
    }
    return results;
  }
}
