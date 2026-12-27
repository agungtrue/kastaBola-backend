import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource, EntityManager, MoreThanOrEqual } from 'typeorm';
import { SubscriptionPlan } from './entities/subscription-plan.entity.js';
import { Subscription } from './entities/subscription.entity.js';
import { SubscriptionInvoice } from './entities/subscription-invoice.entity.js';
import { Event } from '../organizers/entities/event.entity.js';
import { Customer } from '../customers/entities/customer.entity.js';
import { Organizer } from '../organizers/entities/organizer.entity.js';
import { Team } from '../teams/entities/team.entity.js';
import { CreateCheckoutDto } from './dto/create-checkout.dto.js';
import { PaymentWebhookDto } from './dto/payment-webhook.dto.js';
import { InvoiceStatus, PlanType, SubsStatus } from '../../common/enums/subscription.enum.js';
import { EventStatus } from '../../common/enums/identity.enum.js';

@Injectable()
export class SubscriptionsService {
  constructor(
    @InjectRepository(SubscriptionPlan)
    private readonly planRepository: Repository<SubscriptionPlan>,
    @InjectRepository(Subscription)
    private readonly subsRepository: Repository<Subscription>,
    @InjectRepository(SubscriptionInvoice)
    private readonly invoiceRepository: Repository<SubscriptionInvoice>,
    @InjectRepository(Event)
    private readonly eventRepository: Repository<Event>,
    @InjectRepository(Customer)
    private readonly customerRepository: Repository<Customer>,
    @InjectRepository(Organizer)
    private readonly organizerRepository: Repository<Organizer>,
    @InjectRepository(Team)
    private readonly teamRepository: Repository<Team>,
    private readonly dataSource: DataSource,
  ) {}

  // 1. Ambil Katalog Paket Aktif
  async getActivePlans(): Promise<SubscriptionPlan[]> {
    return this.planRepository.find({
      where: { isActive: true },
      order: { price: 'ASC' },
    });
  }

  // 2. Buat Checkout / Invoice Transaksi (Mode MVP Manual Approval)
  async createCheckout(customerId: string, dto: CreateCheckoutDto): Promise<SubscriptionInvoice> {
    const plan = await this.planRepository.findOne({
      where: { id: dto.planId, isActive: true },
    });

    if (!plan) {
      throw new NotFoundException('Paket subskripsi tidak ditemukan atau tidak aktif');
    }

    if (dto.eventId) {
      const event = await this.eventRepository.findOne({
        where: { id: dto.eventId },
      });
      if (!event) {
        throw new NotFoundException('Event tidak ditemukan');
      }
    }

    const dateStr = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const randomCode = Math.random().toString(36).substring(2, 6).toUpperCase();
    const invoiceNumber = `INV/KB/${dateStr}/${randomCode}`;

    // Masa tunggu pembayaran manual (misal 24 jam untuk MVP)
    const expiredAt = new Date();
    expiredAt.setHours(expiredAt.getHours() + 24);

    const invoice = this.invoiceRepository.create({
      invoiceNumber,
      createdById: customerId,
      organizerId: dto.organizerId || null,
      planId: plan.id,
      eventId: dto.eventId || null,
      amount: plan.price,
      status: InvoiceStatus.PENDING,
      expiredAt,
      // Di fase MVP arahkan ke instruksi transfer/konfirmasi manual;
      // di fase lanjut ganti dengan URL invoice payment gateway.
      paymentUrl: `/billing/invoices/${invoiceNumber}`,
    });

    return this.invoiceRepository.save(invoice);
  }

  // 3. Manual Approval oleh Admin Portal (MVP)
  async approveInvoiceByAdmin(
    invoiceId: string,
    adminUserId: string,
    noteOrRef?: string,
  ): Promise<SubscriptionInvoice> {
    if (!adminUserId) {
      throw new ForbiddenException('Hanya admin yang dapat menyetujui invoice.');
    }

    const invoice = await this.invoiceRepository.findOne({
      where: { id: invoiceId },
      relations: { plan: true },
    });

    if (!invoice) {
      throw new NotFoundException('Invoice tidak ditemukan');
    }

    if (invoice.status === InvoiceStatus.PAID) {
      return invoice; // Idempotent: sudah di-approve sebelumnya
    }

    return await this.dataSource.transaction(async (manager) => {
      return this.activatePaidInvoice(
        manager,
        invoice,
        noteOrRef || `MANUAL_APPROVED_BY_${adminUserId}`,
      );
    });
  }

  async approveInvoiceAsTrial(invoiceId: string): Promise<SubscriptionInvoice> {
    return this.dataSource.transaction(async (manager) => {
      const invoice = await manager.findOne(SubscriptionInvoice, {
        where: { id: invoiceId },
        relations: { plan: true },
      });

      if (!invoice) {
        throw new NotFoundException('Invoice tidak ditemukan');
      }

      if (invoice.status === InvoiceStatus.PAID) {
        throw new BadRequestException('Invoice sudah diproses sebelumnya');
      }

      return this.activatePaidInvoice(manager, invoice, `TRIAL-${invoice.invoiceNumber}`, {
        isTrial: true,
      });
    });
  }

  async cancelInvoiceByAdmin(
    invoiceId: string,
    adminUserId: string,
    reason?: string,
  ): Promise<SubscriptionInvoice> {
    if (!adminUserId) {
      throw new ForbiddenException('Hanya admin yang dapat membatalkan invoice.');
    }

    const invoice = await this.invoiceRepository.findOne({
      where: { id: invoiceId },
    });

    if (!invoice) {
      throw new NotFoundException('Invoice tidak ditemukan');
    }

    if (invoice.status === InvoiceStatus.PAID) {
      throw new BadRequestException('Invoice yang sudah PAID tidak dapat dibatalkan.');
    }

    if (invoice.status === InvoiceStatus.FAILED) {
      return invoice; // Idempotent
    }

    invoice.status = InvoiceStatus.FAILED;
    if (reason) {
      invoice.paymentGatewayTxId = `CANCELLED_BY_${adminUserId}: ${reason}`;
    }

    return this.invoiceRepository.save(invoice);
  }

  // 4. Webhook Handler (Disiapkan untuk integrasi gateway di fase berikutnya)
  async handlePaymentWebhook(dto: PaymentWebhookDto): Promise<SubscriptionInvoice> {
    const invoice = await this.invoiceRepository.findOne({
      where: { invoiceNumber: dto.invoiceNumber },
      relations: { plan: true },
    });

    if (!invoice) {
      throw new NotFoundException('Invoice tidak ditemukan');
    }

    if (invoice.status === InvoiceStatus.PAID) {
      return invoice; // Idempotency check
    }

    if (dto.status === InvoiceStatus.PAID) {
      return await this.dataSource.transaction(async (manager) => {
        return this.activatePaidInvoice(manager, invoice, dto.paymentGatewayTxId || null);
      });
    }

    invoice.status = dto.status;
    return this.invoiceRepository.save(invoice);
  }

  // 5. Satu Sumber Kebenaran Aktivasi Paket & Kuota (dipakai Manual Approval & Webhook)
  private async activatePaidInvoice(
    manager: EntityManager,
    invoice: SubscriptionInvoice,
    paymentRef: string | null,
    options?: { isTrial?: boolean },
  ): Promise<SubscriptionInvoice> {
    const isTrial = Boolean(options?.isTrial);

    invoice.status = InvoiceStatus.PAID;
    invoice.paidAt = new Date();
    invoice.isTrial = isTrial;

    if (isTrial) {
      invoice.amount = 0; // Jaring pengaman ganda agar omzet 100% bersih
    }

    if (paymentRef) {
      invoice.paymentGatewayTxId = paymentRef;
    }

    await manager.save(SubscriptionInvoice, invoice);

    const plan =
      invoice.plan ??
      (await manager.findOne(SubscriptionPlan, {
        where: { id: invoice.planId },
      }));

    if (!plan) {
      throw new NotFoundException('Paket langganan terkait invoice tidak ditemukan');
    }

    // Jika checkout berasal dari event spesifik (opsional), pastikan event terpublikasi
    if (invoice.eventId) {
      await manager.update(Event, invoice.eventId, {
        status: EventStatus.PUBLISHED,
      });
    }

    const startDate = new Date();
    const endDate = new Date();
    const durationDays = plan.durationDays || (plan.type === PlanType.PAY_PER_EVENT ? 1 : 30);
    endDate.setDate(startDate.getDate() + durationDays);

    const quota = plan.maxPremiumQuota ?? (plan.type === PlanType.PAY_PER_EVENT ? 2 : 6);

    const subscription = manager.create(Subscription, {
      createdById: invoice.createdById,
      organizerId: invoice.organizerId,
      planId: plan.id,
      status: isTrial ? SubsStatus.TRIAL : SubsStatus.ACTIVE,
      usedPremiumQuota: 0,
      remainingPremiumQuota: quota,
      startDate,
      endDate,
    });

    await manager.save(Subscription, subscription);
    return invoice;
  }

  // 6. Daftar Invoice untuk Admin Portal (filter opsional berdasarkan status)
  async getAdminInvoices(status?: InvoiceStatus): Promise<SubscriptionInvoice[]> {
    return this.invoiceRepository.find({
      where: status ? { status } : {},
      relations: { plan: true, createdBy: true, organizer: true },
      order: { createdAt: 'DESC' },
    });
  }

  // 7. Ringkasan Metrik Bisnis untuk Admin Portal Dashboard
  async getAdminBusinessSummary() {
    // Awal hari ini (00:00:00 WIB)
    const now = new Date();
    const wibOffsetMs = 7 * 60 * 60 * 1000;
    const wibNow = new Date(now.getTime() + wibOffsetMs);
    const startOfTodayWib = new Date(
      Date.UTC(wibNow.getUTCFullYear(), wibNow.getUTCMonth(), wibNow.getUTCDate(), 0, 0, 0) -
        wibOffsetMs,
    );

    const [
      totalCustomers,
      totalTeams,
      totalOrganizers,
      totalEvents,
      todayLogins,
      pendingInvoicesCount,
      trialInvoicesCount,
      paidInvoices,
    ] = await Promise.all([
      this.customerRepository.count(),
      this.teamRepository.count(),
      this.organizerRepository.count(),
      this.eventRepository.count(),
      this.customerRepository.count({
        where: { lastLoginAt: MoreThanOrEqual(startOfTodayWib) },
      }),
      this.invoiceRepository.count({
        where: { status: InvoiceStatus.PENDING },
      }),
      this.invoiceRepository.count({
        where: { status: InvoiceStatus.PAID, isTrial: true },
      }),
      this.invoiceRepository.find({
        where: { status: InvoiceStatus.PAID, isTrial: false },
      }),
    ]);

    const paidRevenue = paidInvoices.reduce((sum, inv) => sum + Number(inv.amount || 0), 0);

    return {
      totalCustomers,
      totalTeams,
      totalOrganizers,
      totalEvents,
      todayLogins,
      pendingInvoicesCount,
      trialInvoicesCount,
      paidInvoicesCount: paidInvoices.length,
      paidRevenue,
    };
  }

  // 8. Cek Subskripsi Aktif User / EO
  async getMyActiveSubscription(
    customerId: string,
    organizerId?: string,
  ): Promise<Subscription | null> {
    const now = new Date();
    const query = this.subsRepository
      .createQueryBuilder('subs')
      .leftJoinAndSelect('subs.plan', 'plan')
      .where('subs.status IN (:...statuses)', {
        statuses: [SubsStatus.ACTIVE, SubsStatus.TRIAL],
      })
      .andWhere('subs.endDate >= :now', { now });

    if (organizerId) {
      query.andWhere('(subs.organizerId = :organizerId OR subs.createdById = :customerId)', {
        organizerId,
        customerId,
      });
    } else {
      query.andWhere('subs.createdById = :customerId', { customerId });
    }

    return query.orderBy('subs.endDate', 'DESC').getOne();
  }

  // 9. Histori Invoice User
  async getMyInvoices(customerId: string): Promise<SubscriptionInvoice[]> {
    return this.invoiceRepository.find({
      where: { createdById: customerId },
      relations: { plan: true },
      order: { createdAt: 'DESC' },
    });
  }

  async consumePremiumQuotaForEvent(
    manager: EntityManager,
    userId: string,
    eventId: string,
    organizerId?: string | null,
  ): Promise<void> {
    const event = await manager.findOne(Event, {
      where: { id: eventId },
      lock: { mode: 'pessimistic_write' },
    });
    if (!event) throw new NotFoundException('Event tidak ditemukan');

    // Idempotent: jika event ini sudah pernah membuka akses premium, jangan potong kuota lagi
    if (event.isPremiumUnlocked) return;

    const now = new Date();
    const qb = manager
      .createQueryBuilder(Subscription, 'sub')
      .setLock('pessimistic_write')
      .where('sub.status IN (:...statuses)', {
        statuses: [SubsStatus.ACTIVE, SubsStatus.TRIAL],
      })
      .andWhere('sub.endDate >= :now', { now })
      .andWhere('sub.remainingPremiumQuota > 0')
      .orderBy('sub.endDate', 'ASC') // Pakai paket yang paling cepat habis masa berlakunya dulu
      .addOrderBy('sub.createdAt', 'ASC');

    if (organizerId) {
      qb.andWhere('(sub.organizerId = :organizerId OR sub.createdById = :userId)', {
        organizerId,
        userId,
      });
    } else {
      qb.andWhere('sub.createdById = :userId', { userId });
    }

    const activeSub = await qb.getOne();
    if (!activeSub) {
      throw new ForbiddenException('Kuota Premium Event habis atau langganan tidak aktif.');
    }

    activeSub.usedPremiumQuota += 1;
    activeSub.remainingPremiumQuota = Math.max(0, activeSub.remainingPremiumQuota - 1);

    // Otomatis nonaktifkan subscription jika kuota sudah habis (0)
    if (activeSub.remainingPremiumQuota === 0) {
      activeSub.status = SubsStatus.EXPIRED; // Sesuaikan jika ada enum SubsStatus.COMPLETED / DEPLETED
    }

    event.isPremiumUnlocked = true;

    await manager.save(Subscription, activeSub);
    await manager.save(Event, event);
  }

  async getAdminSubscriptions(status?: SubsStatus) {
    return this.subsRepository.find({
      where: status ? { status } : {},
      relations: { plan: true, createdBy: true, organizer: true },
      order: { createdAt: 'DESC' },
    });
  }
}
