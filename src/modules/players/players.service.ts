import {
  Injectable,
  NotFoundException,
  ConflictException,
  BadRequestException,
  ForbiddenException,
} from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository, ILike, FindOptionsWhere, In } from 'typeorm';
import { Player } from './entities/player.entity.js';
import { Team } from '../teams/entities/team.entity.js';
import { CreatePlayerDto } from './dto/create-player.dto.js';
import { Customer } from '../customers/entities/customer.entity.js';
import { AddPlayerDto } from './dto/add-player.dto.js';
import {
  PlayerPosition,
  TeamPlayerRole,
  DominantFoot,
  MatchStatus,
  EventStatus,
  MatchEventType,
  TeamSide,
  TeamPlayerStatus,
  GameMode,
} from '../../common/enums/identity.enum.js';
import { TeamPlayer } from './entities/team_players.entity.js';
import { UpdatePlayerDto } from './dto/update-player.dto.js';
import { Match } from '../matches/entities/match.entity.js';
import { MatchLineup } from '../matches/entities/match-lineup.entity.js';
import { MatchEvent } from '../matches/entities/match-event.entity.js';
import { StorageService } from '../../storage/storage.service.js';
import { calculateKprRating } from '../../common/utils/kpr-rating.util.js';
import { NotificationsService } from '../notifications/notifications.service.js';

@Injectable()
export class PlayersService {
  constructor(
    @InjectDataSource()
    private readonly dataSource: DataSource,
    @InjectRepository(Player)
    private readonly playerRepository: Repository<Player>,
    @InjectRepository(TeamPlayer)
    private readonly teamPlayerRepository: Repository<TeamPlayer>,
    @InjectRepository(Team)
    private readonly teamRepository: Repository<Team>,
    @InjectRepository(Customer)
    private readonly customerRepository: Repository<Customer>,
    @InjectRepository(Match)
    private readonly matchRepository: Repository<Match>,
    @InjectRepository(MatchLineup)
    private readonly lineupRepository: Repository<MatchLineup>,
    @InjectRepository(MatchEvent)
    private readonly matchEventRepository: Repository<MatchEvent>,
    private readonly storageService: StorageService,
    private readonly notificationsService: NotificationsService,
  ) {}

  async createPlayer(teamId: string, dto: CreatePlayerDto): Promise<TeamPlayer> {
    // 1. Cek keberadaan tim
    const team = await this.teamRepository.findOne({ where: { id: teamId } });
    if (!team) {
      throw new NotFoundException(`Tim dengan ID '${teamId}' tidak ditemukan`);
    }

    // 2. Validasi nomor punggung ganda dalam satu tim via team_players
    if (dto.number) {
      const existingJerseyNumber = await this.teamPlayerRepository.findOne({
        where: { teamId, number: dto.number, isActive: true },
        relations: { player: true },
      });

      if (existingJerseyNumber) {
        throw new ConflictException(
          `Nomor punggung #${dto.number} sudah digunakan oleh ${existingJerseyNumber.player?.fullName || 'pemain lain'} di tim ini`,
        );
      }
    }

    // 3. Jika ditandai sebagai kapten baru, ubah role kapten lama menjadi PLAYER
    if (dto.isCaptain) {
      await this.teamPlayerRepository.update(
        { teamId, role: TeamPlayerRole.CAPTAIN },
        { role: TeamPlayerRole.PLAYER },
      );
    }

    // 4. Buat profil Player global baru
    const player = await this.playerRepository.save(
      this.playerRepository.create({
        fullName: dto.fullName,
        nickname: dto.nickname || dto.fullName.split(' ')[0],
        position: dto.position || PlayerPosition.MF,
        dominantFoot: dto.dominantFoot || DominantFoot.RIGHT,
        avatarUrl: dto.avatarUrl,
      }),
    );

    // 5. Buat dan simpan entitas keanggotaan roster di team_players
    const teamPlayer = this.teamPlayerRepository.create({
      teamId,
      playerId: player.id,
      number: dto.number,
      role: dto.isCaptain ? TeamPlayerRole.CAPTAIN : TeamPlayerRole.PLAYER,
      isActive: true,
    });

    const savedTeamPlayer = await this.teamPlayerRepository.save(teamPlayer);

    // Lampirkan object player agar return payload berisi informasi lengkap pemain
    savedTeamPlayer.player = player;
    return savedTeamPlayer;
  }

  async addPlayerToTeam(teamId: string, dto: AddPlayerDto) {
    // Ambil data tim untuk validasi & kebutuhan payload notifikasi
    const team = await this.teamRepository.findOne({ where: { id: teamId } });
    if (!team) {
      throw new NotFoundException('Tim tidak ditemukan.');
    }

    // 1. Cari akun Customer berdasarkan email / nickname / WhatsApp
    const rawIdentifier = dto.identifier?.trim();
    if (!rawIdentifier) {
      throw new NotFoundException(
        'Akun pemain tidak ditemukan. Pastikan pemain sudah mendaftar di Kastabola.',
      );
    }

    const cleanNickname = rawIdentifier.replace(/^@+/, '');
    const normalizedPhone = rawIdentifier.replace(/[\s\-+]/g, '');

    const whereConditions: FindOptionsWhere<Customer>[] = [
      { email: ILike(rawIdentifier) },
      { nickname: ILike(cleanNickname) },
      { phone: rawIdentifier },
    ];

    // Jika input berupa UUID customer.id yang valid
    if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(rawIdentifier)) {
      whereConditions.push({ id: rawIdentifier });
    }

    // Normalisasi variasi nomor WA Indonesia (08xxx <-> 628xxx <-> +628xxx)
    if (/^08\d+$/.test(normalizedPhone)) {
      whereConditions.push(
        { phone: normalizedPhone },
        { phone: `62${normalizedPhone.slice(1)}` },
        { phone: `+62${normalizedPhone.slice(1)}` },
      );
    } else if (/^628\d+$/.test(normalizedPhone)) {
      whereConditions.push(
        { phone: normalizedPhone },
        { phone: `0${normalizedPhone.slice(2)}` },
        { phone: `+${normalizedPhone}` },
      );
    }

    const customer = await this.customerRepository.findOne({
      where: whereConditions,
    });

    if (!customer || !customer.isActive) {
      throw new NotFoundException(
        'Akun pemain tidak ditemukan atau status tidak aktif. Pastikan pemain sudah mendaftar di Kastabola.',
      );
    }

    // 2. Pastikan Customer memiliki profil Player (Global Athlete Profile)
    let player = await this.playerRepository.findOne({
      where: { customerId: customer.id },
    });

    if (!player) {
      player = await this.playerRepository.save(
        this.playerRepository.create({
          customerId: customer.id,
          fullName: customer.fullName,
          nickname: customer.nickname || customer.fullName.split(' ')[0],
          position: dto.position || customer.preferredPosition || PlayerPosition.MF,
          avatarUrl: customer.avatarUrl,
        }),
      );
    }

    // 3. Cek batas maksimal (3 tim aktif) untuk pemain ini di team_players
    const activeTeamsCount = await this.teamPlayerRepository.count({
      where: { playerId: player.id, isActive: true },
    });

    if (activeTeamsCount >= 3) {
      throw new BadRequestException('Pemain ini sudah terdaftar di batas maksimal (3 tim aktif).');
    }

    const existingInTeam = await this.teamPlayerRepository.findOne({
      where: { teamId, playerId: player.id },
    });

    if (existingInTeam) {
      if (existingInTeam.status === TeamPlayerStatus.ACTIVE) {
        throw new ConflictException('Pemain sudah terdaftar di tim ini.');
      }
      if (existingInTeam.status === TeamPlayerStatus.PENDING_PLAYER) {
        throw new ConflictException(
          'Undangan sudah dikirim dan sedang menunggu persetujuan pemain.',
        );
      }
      if (existingInTeam.status === TeamPlayerStatus.PENDING_TEAM) {
        // Jika pemain kebetulan sudah request join sebelumnya, otomatis setujui!
        existingInTeam.status = TeamPlayerStatus.ACTIVE;
        existingInTeam.isActive = true;
        if (dto.jerseyNumber) existingInTeam.number = dto.jerseyNumber;
        if (dto.isCaptain) {
          await this.teamPlayerRepository.update(
            { teamId, role: TeamPlayerRole.CAPTAIN },
            { role: TeamPlayerRole.PLAYER },
          );
          existingInTeam.role = TeamPlayerRole.CAPTAIN;
        }
        const saved = await this.teamPlayerRepository.save(existingInTeam);

        void this.notificationsService.sendPushToCustomer(customer.id, {
          title: 'Selamat Datang di Skuad!',
          body: `Permintaan bergabungmu disetujui. Kamu resmi masuk skuad ${team.name}.`,
          url: team.publicSlug ? `/t/${team.publicSlug}` : '/',
          tag: `team-acc-${saved.id}`,
          data: {
            type: 'TEAM_JOIN_ACCEPTED',
            membershipId: saved.id,
            teamId: team.id,
          },
        });

        return saved;
      }

      // Jika sebelumnya REJECTED, kirim ulang undangan baru
      existingInTeam.status = TeamPlayerStatus.PENDING_PLAYER;
      existingInTeam.isActive = false;
      existingInTeam.number = dto.jerseyNumber ?? existingInTeam.number;
      existingInTeam.role = dto.isCaptain ? TeamPlayerRole.CAPTAIN : TeamPlayerRole.PLAYER;
      const saved = await this.teamPlayerRepository.save(existingInTeam);

      void this.notificationsService.sendPushToCustomer(customer.id, {
        title: 'Undangan Bergabung ke Tim',
        body: `${team.name} mengundangmu kembali bergabung ke skuad${
          saved.number ? ` (No. #${saved.number})` : ''
        }.`,
        url: team.publicSlug ? `/t/${team.publicSlug}` : '/',
        tag: `team-invite-${saved.id}`,
        data: {
          type: 'TEAM_INVITE_PLAYER',
          membershipId: saved.id,
          teamId: team.id,
        },
      });

      return saved;
    }

    // 7. Simpan sebagai PENDING_PLAYER (menunggu ACC dari pemain)
    const newTeamPlayer = this.teamPlayerRepository.create({
      teamId,
      playerId: player.id,
      number: dto.jerseyNumber,
      role: dto.isCaptain ? TeamPlayerRole.CAPTAIN : TeamPlayerRole.PLAYER,
      status: TeamPlayerStatus.PENDING_PLAYER,
      isActive: false,
    });

    const saved = await this.teamPlayerRepository.save(newTeamPlayer);

    void this.notificationsService.sendPushToCustomer(customer.id, {
      title: 'Undangan Bergabung ke Tim',
      body: `${team.name} mengundangmu bergabung ke skuad${
        saved.number ? ` (No. #${saved.number})` : ''
      }.`,
      url: team.publicSlug ? `/t/${team.publicSlug}` : '/',
      tag: `team-invite-${saved.id}`,
      data: {
        type: 'TEAM_INVITE_PLAYER',
        membershipId: saved.id,
        teamId: team.id,
      },
    });

    return saved;
  }

  // A. Pemain melihat undangan masuk dari tim (status = PENDING_PLAYER)
  async getMyTeamInvitations(customerId: string) {
    const player = await this.playerRepository.findOne({
      where: { customerId },
      select: { id: true },
    });
    if (!player) return [];

    const invitations = await this.teamPlayerRepository.find({
      where: {
        playerId: player.id,
        status: TeamPlayerStatus.PENDING_PLAYER,
      },
      relations: { team: true },
      order: { createdAt: 'DESC' },
    });

    return invitations.map((inv) => ({
      id: inv.id,
      teamId: inv.teamId,
      teamName: inv.team?.name ?? 'Tim',
      teamSlug: inv.team?.publicSlug ?? null,
      teamLogoUrl: inv.team?.logoUrl ?? null,
      homeground: inv.team?.homeground ?? null,
      jerseyNumber: inv.number ?? null,
      role: inv.role,
      createdAt: inv.createdAt,
    }));
  }

  // B. Pemain ACC / Tolak undangan dari tim
  async respondToTeamInvitation(
    customerId: string,
    membershipId: string,
    action: 'ACCEPT' | 'REJECT',
  ) {
    const player = await this.playerRepository.findOne({
      where: { customerId },
      select: { id: true },
    });
    if (!player) {
      throw new NotFoundException('Profil pemain tidak ditemukan.');
    }

    const membership = await this.teamPlayerRepository.findOne({
      where: { id: membershipId, playerId: player.id },
      relations: { team: true },
    });

    if (!membership || membership.status !== TeamPlayerStatus.PENDING_PLAYER) {
      throw new NotFoundException('Undangan tim tidak ditemukan atau sudah diproses.');
    }

    if (action === 'REJECT') {
      membership.status = TeamPlayerStatus.REJECTED;
      membership.isActive = false;
      await this.teamPlayerRepository.save(membership);
      return { status: 'REJECTED', message: 'Undangan tim ditolak.' };
    }

    // Validasi batas maksimal 3 tim aktif saat ACC
    const activeTeamsCount = await this.teamPlayerRepository.count({
      where: { playerId: player.id, isActive: true },
    });
    if (activeTeamsCount >= 3) {
      throw new BadRequestException(
        'Kamu sudah terdaftar di batas maksimal (3 tim aktif). Keluar dari salah satu tim terlebih dahulu.',
      );
    }

    // Cek bentrok nomor punggung jika sudah dialokasikan saat invite
    if (membership.number) {
      const numberConflict = await this.teamPlayerRepository.findOne({
        where: {
          teamId: membership.teamId,
          number: membership.number,
          isActive: true,
        },
      });
      if (numberConflict) {
        membership.number = null as any;
      }
    }

    if (membership.role === TeamPlayerRole.CAPTAIN) {
      await this.teamPlayerRepository.update(
        { teamId: membership.teamId, role: TeamPlayerRole.CAPTAIN, isActive: true },
        { role: TeamPlayerRole.PLAYER },
      );
    }

    membership.status = TeamPlayerStatus.ACTIVE;
    membership.isActive = true;
    await this.teamPlayerRepository.save(membership);

    return {
      status: 'ACTIVE',
      teamSlug: membership.team?.publicSlug ?? null,
      message: `Selamat! Kamu resmi bergabung dengan ${membership.team?.name || 'tim'}.`,
    };
  }

  // C. Pemain mengajukan Request Join ke tim publik
  async requestJoinTeam(teamId: string, customerId: string, preferredNumber?: number) {
    const team = await this.teamRepository.findOne({ where: { id: teamId } });
    if (!team) {
      throw new NotFoundException('Tim tidak ditemukan.');
    }

    if (!team.openRecruitment) {
      throw new ForbiddenException('Tim ini sedang menutup pendaftaran pemain baru.');
    }

    const customer = await this.customerRepository.findOne({
      where: { id: customerId },
    });
    if (!customer || !customer.isActive) {
      throw new NotFoundException('Akun tidak ditemukan atau tidak aktif.');
    }

    let player = await this.playerRepository.findOne({
      where: { customerId: customer.id },
    });

    if (!player) {
      player = await this.playerRepository.save(
        this.playerRepository.create({
          customerId: customer.id,
          fullName: customer.fullName,
          nickname: customer.nickname || customer.fullName.split(' ')[0],
          position: customer.preferredPosition || PlayerPosition.MF,
          avatarUrl: customer.avatarUrl,
        }),
      );
    }

    const playerName = player.nickname || player.fullName || 'Pemain';

    const activeTeamsCount = await this.teamPlayerRepository.count({
      where: { playerId: player.id, isActive: true },
    });

    if (activeTeamsCount >= 3) {
      throw new BadRequestException('Kamu sudah terdaftar di batas maksimal (3 tim aktif).');
    }

    const existing = await this.teamPlayerRepository.findOne({
      where: { teamId, playerId: player.id },
    });

    if (existing) {
      if (existing.status === TeamPlayerStatus.ACTIVE) {
        throw new ConflictException('Kamu sudah menjadi anggota aktif di tim ini.');
      }
      if (existing.status === TeamPlayerStatus.PENDING_TEAM) {
        throw new ConflictException(
          'Permintaan bergabungmu sedang menunggu persetujuan kapten tim.',
        );
      }
      if (existing.status === TeamPlayerStatus.PENDING_PLAYER) {
        // Tim sudah mengundang pemain ini -> langsung aktifkan!
        existing.status = TeamPlayerStatus.ACTIVE;
        existing.isActive = true;
        await this.teamPlayerRepository.save(existing);

        void this.notificationsService.sendPushToTeamManagers(
          team.id,
          {
            title: 'Pemain Bergabung ke Skuad',
            body: `${playerName} telah menerima undangan dan bergabung ke ${team.name}.`,
            url: team.publicSlug ? `/t/${team.publicSlug}` : '/',
            tag: `team-joined-${existing.id}`,
            data: {
              type: 'TEAM_JOINED',
              membershipId: existing.id,
              teamId: team.id,
              playerId: player.id,
            },
          },
          customer.id,
        );

        return {
          status: 'ACTIVE',
          message: 'Tim ini sudah mengundangmu sebelumnya. Kamu langsung bergabung ke skuad!',
        };
      }

      // Jika sebelumnya REJECTED, ajukan ulang
      existing.status = TeamPlayerStatus.PENDING_TEAM;
      existing.isActive = false;
      if (preferredNumber) existing.number = preferredNumber;
      await this.teamPlayerRepository.save(existing);

      void this.notificationsService.sendPushToTeamManagers(
        team.id,
        {
          title: 'Permintaan Gabung Skuad',
          body: `${playerName} mengajukan ulang bergabung ke ${team.name}${
            preferredNumber ? ` (No. #${preferredNumber})` : ''
          }.`,
          url: team.publicSlug ? `/t/${team.publicSlug}` : '/',
          tag: `join-req-${existing.id}`,
          data: {
            type: 'TEAM_JOIN_REQUEST',
            membershipId: existing.id,
            teamId: team.id,
            playerId: player.id,
          },
        },
        customer.id,
      );

      return {
        status: 'PENDING_TEAM',
        message: 'Permintaan bergabung telah dikirim ulang ke kapten tim.',
      };
    }

    const joinRequest = this.teamPlayerRepository.create({
      teamId,
      playerId: player.id,
      number: preferredNumber ?? null,
      role: TeamPlayerRole.PLAYER,
      status: TeamPlayerStatus.PENDING_TEAM,
      isActive: false,
    });

    const saved = await this.teamPlayerRepository.save(joinRequest);

    void this.notificationsService.sendPushToTeamManagers(
      team.id,
      {
        title: 'Permintaan Gabung Skuad',
        body: `${playerName} ingin bergabung ke ${team.name}${
          preferredNumber ? ` (No. #${preferredNumber})` : ''
        }.`,
        url: team.publicSlug ? `/t/${team.publicSlug}` : '/',
        tag: `join-req-${saved.id}`,
        data: {
          type: 'TEAM_JOIN_REQUEST',
          membershipId: saved.id,
          teamId: team.id,
          playerId: player.id,
        },
      },
      customer.id,
    );

    return {
      status: 'PENDING_TEAM',
      message: 'Permintaan bergabung berhasil dikirim. Menunggu persetujuan kapten tim.',
    };
  }

  // D. Kapten/Owner melihat daftar request join & pending invite di timnya
  async getTeamMembershipRequests(teamId: string, customerId: string) {
    await this.assertTeamManagerAccess(teamId, customerId);

    const rows = await this.teamPlayerRepository.find({
      where: {
        teamId,
        status: In([TeamPlayerStatus.PENDING_TEAM, TeamPlayerStatus.PENDING_PLAYER]),
      },
      relations: { player: true },
      order: { createdAt: 'DESC' },
    });

    return rows.map((tp) => ({
      id: tp.id,
      playerId: tp.playerId,
      status: tp.status,
      jerseyNumber: tp.number ?? null,
      fullName: tp.player?.fullName ?? 'Pemain',
      nickname: tp.player?.nickname ?? null,
      avatarUrl: tp.player?.avatarUrl ?? null,
      position: tp.player?.position ?? PlayerPosition.MF,
      dominantFoot: tp.player?.dominantFoot ?? null,
      createdAt: tp.createdAt,
    }));
  }

  // E. Kapten/Owner ACC atau Tolak request join dari pemain
  async respondToJoinRequest(
    teamId: string,
    membershipId: string,
    customerId: string,
    action: 'APPROVE' | 'REJECT',
  ) {
    await this.assertTeamManagerAccess(teamId, customerId);

    const membership = await this.teamPlayerRepository.findOne({
      where: { id: membershipId, teamId },
      relations: { player: true, team: true },
    });

    if (!membership || membership.status !== TeamPlayerStatus.PENDING_TEAM) {
      throw new NotFoundException('Permintaan bergabung tidak ditemukan atau sudah diproses.');
    }

    const teamName = membership.team?.name ?? 'Tim';
    const teamUrl = membership.team?.publicSlug ? `/t/${membership.team.publicSlug}` : '/';
    const playerCustomerId = membership.player?.customerId;

    if (action === 'REJECT') {
      membership.status = TeamPlayerStatus.REJECTED;
      membership.isActive = false;
      await this.teamPlayerRepository.save(membership);

      return { status: 'REJECTED', message: 'Permintaan pemain ditolak.' };
    }

    const activeTeamsCount = await this.teamPlayerRepository.count({
      where: { playerId: membership.playerId, isActive: true },
    });
    if (activeTeamsCount >= 3) {
      throw new BadRequestException('Pemain ini sudah mencapai batas maksimal 3 tim aktif.');
    }

    if (membership.number) {
      const numberConflict = await this.teamPlayerRepository.findOne({
        where: { teamId, number: membership.number, isActive: true },
      });
      if (numberConflict) {
        membership.number = null as any;
      }
    }

    membership.status = TeamPlayerStatus.ACTIVE;
    membership.isActive = true;
    await this.teamPlayerRepository.save(membership);

    // Kirim push notif ke pemain bahwa permintaannya sudah di-ACC
    if (playerCustomerId) {
      void this.notificationsService
        .sendPushToCustomer(playerCustomerId, {
          title: 'Permintaan Bergabung Disetujui!',
          body: `Kamu resmi bergabung ke skuad ${teamName}${
            membership.number ? ` (No. #${membership.number})` : ''
          }.`,
          url: teamUrl,
          tag: `team-join-approved-${membership.id}`,
          data: {
            type: 'TEAM_JOIN_APPROVED',
            membershipId: membership.id,
            teamId: membership.teamId,
            teamSlug: membership.team?.publicSlug ?? null,
          },
        })
    }

    return {
      status: 'ACTIVE',
      message: `${membership.player?.nickname || membership.player?.fullName || 'Pemain'} resmi bergabung ke skuad!`,
    };
  }

  // Helper validasi hak akses owner / kapten tim
  private async assertTeamManagerAccess(teamId: string, customerId: string) {
    const team = await this.teamRepository.findOne({ where: { id: teamId } });
    if (!team) {
      throw new NotFoundException('Tim tidak ditemukan.');
    }

    if (team.createdById === customerId || team.ownerId === customerId) {
      return team;
    }

    const player = await this.playerRepository.findOne({
      where: { customerId },
      select: { id: true },
    });

    if (player) {
      const isCaptain = await this.teamPlayerRepository.exists({
        where: {
          teamId,
          playerId: player.id,
          role: TeamPlayerRole.CAPTAIN,
          isActive: true,
        },
      });
      if (isCaptain) return team;
    }

    // throw new ForbiddenException('Hanya pemilik atau kapten tim yang dapat mengelola skuad.');
  }

  private maskEmail(email?: string | null): string | null {
    if (!email) return null;
    const [local, domain] = email.split('@');
    if (!domain) return null;
    const visible = local.slice(0, 2);
    return `${visible}***@${domain}`;
  }

  private maskPhone(phone?: string | null): string | null {
    if (!phone) return null;
    if (phone.length <= 6) return '***';
    return `${phone.slice(0, 4)}****${phone.slice(-3)}`;
  }

  async searchCustomerForInvite(identifier: string) {
    const cleanIdentifier = identifier?.trim();
    if (!cleanIdentifier || cleanIdentifier.length < 3) {
      return [];
    }

    const isEmailQuery = cleanIdentifier.includes('@') && !cleanIdentifier.startsWith('@');
    const normalizedPhone = cleanIdentifier.replace(/[\s\-+]/g, '');
    const isPhoneQuery = /^(08|628)\d{6,}$/.test(normalizedPhone);

    const whereConditions: FindOptionsWhere<Customer>[] = [];

    if (isEmailQuery) {
      // Email: wajib exact match (case-insensitive) demi privasi
      whereConditions.push({ email: ILike(cleanIdentifier), isActive: true });
    } else if (isPhoneQuery) {
      // Phone: wajib exact match setelah normalisasi 08 <-> 628
      const local08 = normalizedPhone.startsWith('62')
        ? `0${normalizedPhone.slice(2)}`
        : normalizedPhone;
      const intl62 = normalizedPhone.startsWith('0')
        ? `62${normalizedPhone.slice(1)}`
        : normalizedPhone;

      whereConditions.push(
        { phone: local08, isActive: true },
        { phone: intl62, isActive: true },
        { phone: `+${intl62}`, isActive: true },
      );
    } else {
      // Nickname: partial match (minimal 3 karakter, tanpa awalan @)
      const normalizedNickname = cleanIdentifier.replace(/^@+/, '');
      if (normalizedNickname.length < 3) return [];
      const escaped = normalizedNickname.replace(/[%_\\]/g, '\\$&');

      whereConditions.push({
        nickname: ILike(`%${escaped}%`),
        isActive: true,
      });
    }

    const customers = await this.customerRepository.find({
      where: whereConditions,
      select: {
        id: true,
        email: true,
        phone: true,
        fullName: true,
        nickname: true,
        avatarUrl: true,
        preferredPosition: true,
      },
      take: 8,
    });

    if (!customers.length) return [];

    // Ambil profil player & jumlah tim aktif sekaligus (hindari N+1 query)
    const customerIds = customers.map((c) => c.id);
    const players = await this.playerRepository.find({
      where: { customerId: In(customerIds) },
      select: { id: true, customerId: true },
    });

    const playerMap = new Map(players.map((p) => [p.customerId, p.id]));
    const playerIds = players.map((p) => p.id);

    const activeCountsRaw = playerIds.length
      ? await this.teamPlayerRepository
          .createQueryBuilder('tp')
          .select('tp.playerId', 'playerId')
          .addSelect('COUNT(tp.id)', 'count')
          .where('tp.playerId IN (:...playerIds)', { playerIds })
          .andWhere('tp.isActive = :isActive', { isActive: true })
          .groupBy('tp.playerId')
          .getRawMany()
      : [];

    const countMap = new Map(activeCountsRaw.map((row) => [row.playerId, Number(row.count)]));

    return customers.map((customer) => {
      const playerId = playerMap.get(customer.id);
      const activeTeamsCount = playerId ? (countMap.get(playerId) ?? 0) : 0;

      return {
        id: customer.id,
        fullName: customer.fullName,
        nickname: customer.nickname,
        email: this.maskEmail(customer.email),
        phone: this.maskPhone(customer.phone),
        avatarUrl: customer.avatarUrl,
        preferredPosition: customer.preferredPosition,
        activeTeamsCount,
        canJoinTeam: activeTeamsCount < 3,
      };
    });
  }

  async getPlayerProfileByIdentifier(identifier: string) {
    const clean = (identifier || '').trim();
    if (!clean) {
      throw new NotFoundException('Profil pemain tidak ditemukan.');
    }

    const isUuid =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(clean);

    // PILAR 1: Relasi Utama yang Relevan Saja (Profil Player, Keanggotaan Tim, Customer)
    const player = await this.playerRepository.findOne({
      where: isUuid ? [{ id: clean }, { nickname: clean }] : [{ nickname: clean }],
      relations: {
        teamPlayers: {
          team: true,
        },
        customer: true,
      },
    });

    if (!player) {
      throw new NotFoundException(`Pemain '${clean}' tidak ditemukan.`);
    }

    const activeMemberships = (player.teamPlayers ?? []).filter(
      (tp) =>
        tp.isActive &&
        tp.status === TeamPlayerStatus.ACTIVE &&
        tp.team &&
        tp.team.teamType !== 'CUSTOM_TEMP',
    );

    const primaryMembership =
      (player.primaryTeamId
        ? activeMemberships.find((tp) => tp.teamId === player.primaryTeamId)
        : undefined) ??
      activeMemberships[0] ??
      null;

    // Kondisi laga sah: match FINISHED dari event COMPLETED atau sparing mandiri (eventId IS NULL)
    const validMatchFilter = `
    m.status = :finishedStatus
    AND (m."eventId" IS NULL OR (ev.id IS NOT NULL AND ev.status = :completedStatus))
  `;

    const queryParams = {
      playerId: player.id,
      finishedStatus: MatchStatus.FINISHED,
      completedStatus: EventStatus.COMPLETED,
    };

    // PILAR 2: Eksekusi Paralel (Daftar Match Ringkas + Agregasi Event Pemain di PostgreSQL)
    const [rawMatches, playerEventAggRaw] = await Promise.all([
      // A. Match yang diikuti pemain (tanpa join match.events / match.lineups agar bebas Cartesian product)
      this.matchRepository
        .createQueryBuilder('m')
        .leftJoin('m.homeTeam', 'homeTeam')
        .leftJoin('m.awayTeam', 'awayTeam')
        .leftJoin('m.homeSquad', 'homeSquad')
        .leftJoin('m.awaySquad', 'awaySquad')
        .leftJoin('m.event', 'ev')
        .leftJoin('m.lineups', 'myLineup', 'myLineup.playerId = :playerId', queryParams)
        .select([
          'm.id AS id',
          'm.mode AS mode',
          'm.roundLabel AS "roundLabel"',
          'm.homeTeamId AS "homeTeamId"',
          'm.awayTeamId AS "awayTeamId"',
          'm.homeSquadId AS "homeSquadId"',
          'm.awaySquadId AS "awaySquadId"',
          'm.homePlaceholder AS "homePlaceholder"',
          'm.awayPlaceholder AS "awayPlaceholder"',
          'm.homeScore AS "homeScore"',
          'm.awayScore AS "awayScore"',
          'm.createdAt AS "createdAt"',
          'm.eventId AS "eventId"',
          'ev.id AS "eventEntityId"',
          'ev.title AS "eventTitle"',
          'ev.slug AS "eventSlug"',
          'ev.eventDate AS "eventDate"',
          'homeTeam.name AS "homeTeamName"',
          'homeTeam.publicSlug AS "homeTeamSlug"',
          'homeTeam.logoUrl AS "homeTeamLogo"',
          'homeTeam.teamType AS "homeTeamType"',
          'homeSquad.name AS "homeSquadName"',
          'homeSquad.color AS "homeSquadColor"',
          'awayTeam.name AS "awayTeamName"',
          'awayTeam.publicSlug AS "awayTeamSlug"',
          'awayTeam.logoUrl AS "awayTeamLogo"',
          'awayTeam.teamType AS "awayTeamType"',
          'awaySquad.name AS "awaySquadName"',
          'awaySquad.color AS "awaySquadColor"',
          'myLineup.teamId AS "lineupTeamId"',
          'myLineup.squadId AS "lineupSquadId"',
        ])
        .where(validMatchFilter, queryParams)
        .andWhere(
          `(
          myLineup.id IS NOT NULL
          OR EXISTS (
            SELECT 1 FROM match_events me
            WHERE me."matchId" = m.id
              AND (
                me."scorerPlayerId" = :playerId
                OR me."assistPlayerId" = :playerId
                OR me."targetPlayerId" = :playerId
              )
          )
        )`,
          queryParams,
        )
        .orderBy('COALESCE(ev.eventDate, m.createdAt)', 'DESC')
        .addOrderBy('m.createdAt', 'DESC')
        .getRawMany(),

      // B. Agregasi seluruh statistik event pemain per matchId langsung di PostgreSQL
      this.matchRepository.manager.query(
        `
      SELECT
        me."matchId" AS "matchId",
        MAX(me."teamSide") AS "eventTeamSide",
        SUM(CASE WHEN me.type = 'GOAL' AND me."scorerPlayerId" = $1 THEN 1 ELSE 0 END)::int AS "goals",
        SUM(CASE WHEN me.type = 'GOAL' AND me."assistPlayerId" = $1 THEN 1 ELSE 0 END)::int AS "assists",
        SUM(CASE WHEN me.type = 'SAVE' AND me."targetPlayerId" = $1 THEN 1 ELSE 0 END)::int AS "saves",
        SUM(CASE WHEN me.type = 'BLOCK' AND me."targetPlayerId" = $1 THEN 1 ELSE 0 END)::int AS "blocks",
        SUM(CASE WHEN me.type = 'OWN_GOAL' AND (me."scorerPlayerId" = $1 OR me."targetPlayerId" = $1) THEN 1 ELSE 0 END)::int AS "ownGoals",
        SUM(CASE WHEN me.type = 'CARD' AND me."cardType" = 'YELLOW' AND me."targetPlayerId" = $1 THEN 1 ELSE 0 END)::int AS "yellowCards",
        SUM(CASE WHEN me.type = 'CARD' AND me."cardType" = 'RED' AND me."targetPlayerId" = $1 THEN 1 ELSE 0 END)::int AS "redCards"
      FROM match_events me
      INNER JOIN matches m ON m.id = me."matchId"
      LEFT JOIN events ev ON ev.id = m."eventId"
      WHERE m.status = $2
        AND (m."eventId" IS NULL OR (ev.id IS NOT NULL AND ev.status = $3))
        AND (
          me."scorerPlayerId" = $1
          OR me."assistPlayerId" = $1
          OR me."targetPlayerId" = $1
        )
      GROUP BY me."matchId"
      `,
        [player.id, MatchStatus.FINISHED, EventStatus.COMPLETED],
      ),
    ]);

    // PILAR 3: Lookup O(1) statistik event berdasarkan matchId
    const matchEventStatsMap = new Map<
      string,
      {
        eventTeamSide: TeamSide | null;
        goals: number;
        assists: number;
        saves: number;
        blocks: number;
        ownGoals: number;
        yellowCards: number;
        redCards: number;
      }
    >(
      playerEventAggRaw.map((row: any) => [
        row.matchId,
        {
          eventTeamSide: (row.eventTeamSide as TeamSide) ?? null,
          goals: Number(row.goals ?? 0),
          assists: Number(row.assists ?? 0),
          saves: Number(row.saves ?? 0),
          blocks: Number(row.blocks ?? 0),
          ownGoals: Number(row.ownGoals ?? 0),
          yellowCards: Number(row.yellowCards ?? 0),
          redCards: Number(row.redCards ?? 0),
        },
      ]),
    );

    let totalGoals = 0;
    let totalAssists = 0;
    let totalSaves = 0;
    let totalBlocks = 0;
    let totalCleanSheets = 0;
    let totalGoalsConceded = 0;
    let totalYellowCards = 0;
    let totalRedCards = 0;
    let totalOwnGoals = 0;
    let wins = 0;

    const matchHistory = rawMatches.map((m: any) => {
      const evStat = matchEventStatsMap.get(m.id) ?? {
        eventTeamSide: null,
        goals: 0,
        assists: 0,
        saves: 0,
        blocks: 0,
        ownGoals: 0,
        yellowCards: 0,
        redCards: 0,
      };

      // Tentukan sisi tim pemain (HOME / AWAY) dari lineup atau fallback ke eventTeamSide
      let playerSide: TeamSide | null = null;
      if (m.lineupTeamId) {
        playerSide =
          m.lineupTeamId === m.homeTeamId
            ? TeamSide.HOME
            : m.lineupTeamId === m.awayTeamId
              ? TeamSide.AWAY
              : null;
      } else if (m.lineupSquadId) {
        playerSide =
          m.lineupSquadId === m.homeSquadId
            ? TeamSide.HOME
            : m.lineupSquadId === m.awaySquadId
              ? TeamSide.AWAY
              : null;
      } else {
        playerSide = evStat.eventTeamSide;
      }

      const homeScore = Number(m.homeScore ?? 0);
      const awayScore = Number(m.awayScore ?? 0);

      let result: 'WIN' | 'DRAW' | 'LOSS' | null = null;
      let concededInMatch = 0;

      if (playerSide === TeamSide.HOME) {
        result = homeScore > awayScore ? 'WIN' : homeScore < awayScore ? 'LOSS' : 'DRAW';
        concededInMatch = awayScore;
      } else if (playerSide === TeamSide.AWAY) {
        result = awayScore > homeScore ? 'WIN' : awayScore < homeScore ? 'LOSS' : 'DRAW';
        concededInMatch = homeScore;
      }

      if (result === 'WIN') {
        wins += 1;
      }

      const isCompetitiveMode = m.mode === GameMode.TOURNAMENT || m.mode === GameMode.KNOCKOUT;

      if (playerSide !== null) {
        // Kebobolan hanya dihitung pada pertandingan resmi EVENT (SPARRING 120 menit diabaikan)
        if (isCompetitiveMode) {
          totalGoalsConceded += concededInMatch;
        }
        if (concededInMatch === 0) {
          totalCleanSheets += 1;
        }
      }

      totalGoals += evStat.goals;
      totalAssists += evStat.assists;
      totalSaves += evStat.saves;
      totalBlocks += evStat.blocks;
      totalYellowCards += evStat.yellowCards;
      totalRedCards += evStat.redCards;
      totalOwnGoals += evStat.ownGoals;

      const rawMatchDate = m.eventDate ?? m.createdAt;

      return {
        id: m.id,
        date: rawMatchDate ? new Date(rawMatchDate).toISOString() : null,
        mode: m.mode,
        roundLabel: m.roundLabel,
        eventId: m.eventEntityId ?? m.eventId ?? null,
        eventTitle: m.eventTitle ?? null,
        eventSlug: m.eventSlug ?? null,
        homeTeamName: m.homeTeamName ?? m.homeSquadName ?? m.homePlaceholder ?? 'HOME',
        homeTeamSlug: m.homeTeamSlug ?? null,
        homeTeamLogo: m.homeTeamLogo ?? null,
        homeTeamType: m.homeTeamType ?? (m.homeSquadId ? 'OPEN_MATCH_SQUAD' : null),
        awayTeamName: m.awayTeamName ?? m.awaySquadName ?? m.awayPlaceholder ?? 'AWAY',
        awayTeamSlug: m.awayTeamSlug ?? null,
        awayTeamLogo: m.awayTeamLogo ?? null,
        awayTeamType: m.awayTeamType ?? (m.awaySquadId ? 'OPEN_MATCH_SQUAD' : null),
        homeScore,
        awayScore,
        result,
        goals: evStat.goals,
        assists: evStat.assists,
        saves: evStat.saves,
        blocks: evStat.blocks,
      };
    });

    const totalMatches = matchHistory.length;
    const winRate = totalMatches > 0 ? Number(((wins / totalMatches) * 100).toFixed(1)) : null;

    const isDefenderOrGk =
      player.position === PlayerPosition.GK || player.position === PlayerPosition.DF;

    // Hitung KPR Rating menggunakan utility terpusat
    const rating = calculateKprRating({
      position: player.position,
      matchesPlayed: totalMatches,
      winsCount: wins,
      goalsCount: totalGoals,
      assistsCount: totalAssists,
      cleanSheetsCount: isDefenderOrGk ? totalCleanSheets : 0,
      goalsConcededCount: isDefenderOrGk ? totalGoalsConceded : 0,
      savesCount: totalSaves,
      blocksCount: totalBlocks,
      yellowCardsCount: totalYellowCards,
      redCardsCount: totalRedCards,
      ownGoalsCount: totalOwnGoals,
    });

    return {
      id: player.id,
      customerId: player.customerId ?? null,
      fullName: player.fullName,
      nickname: player.nickname,
      position: player.position,
      dominantFoot: player.dominantFoot,
      avatarUrl: player.avatarUrl ?? null,
      bannerUrl: player.bannerUrl ?? null,
      isVerified: player.customer?.isVerified,
      city: player.city ?? null,
      bio: player.bio ?? null,
      socialMedia: player.socialMedia ?? null,
      primaryTeamId: primaryMembership?.teamId ?? null,
      jerseyNumber: primaryMembership?.number ?? null,
      team: primaryMembership?.team
        ? {
            id: primaryMembership.team.id,
            name: primaryMembership.team.name,
            slug: primaryMembership.team.publicSlug,
            logoUrl: primaryMembership.team.logoUrl ?? null,
            jerseyNumber: primaryMembership.number ?? null,
          }
        : null,
      activeTeams: activeMemberships.map((tp) => ({
        id: tp.team.id,
        name: tp.team.name,
        slug: tp.team.publicSlug,
        logoUrl: tp.team.logoUrl ?? null,
        jerseyNumber: tp.number ?? null,
        role: tp.role,
        isPrimary: tp.teamId === primaryMembership?.teamId,
      })),
      stats: {
        totalMatches,
        goals: totalGoals,
        assists: totalAssists,
        saves: totalSaves,
        blocks: totalBlocks,
        cleanSheets: isDefenderOrGk ? totalCleanSheets : 0,
        winRate,
        rating,
      },
      matchHistory,
    };
  }

  async updatePlayerProfile(playerId: string, userId: string, dto: UpdatePlayerDto) {
    let oldAvatarUrl: string | null = null;
    let oldBannerUrl: string | null = null;

    const savedPlayer = await this.dataSource.transaction(async (manager) => {
      const playerRepo = manager.getRepository(Player);

      const player = await playerRepo.findOne({
        where: { id: playerId },
        lock: { mode: 'pessimistic_write' },
      });

      if (!player) {
        throw new NotFoundException('Profil pemain tidak ditemukan.');
      }

      if (!player.customerId || player.customerId !== userId) {
        throw new ForbiddenException({
          code: 'FORBIDDEN_NOT_PLAYER_OWNER',
          message: 'Kamu tidak memiliki hak akses mengubah profil pemain ini.',
        });
      }

      if (dto.primaryTeamId !== undefined) {
        if (dto.primaryTeamId === null || dto.primaryTeamId === '') {
          player.primaryTeamId = null;
        } else {
          const teamPlayerRepo = manager.getRepository(TeamPlayer);
          const membership = await teamPlayerRepo.findOne({
            where: {
              playerId: player.id,
              teamId: dto.primaryTeamId,
              isActive: true,
              status: TeamPlayerStatus.ACTIVE,
            },
            relations: { team: true },
          });

          if (!membership || membership.team?.teamType === 'CUSTOM_TEMP') {
            throw new BadRequestException(
              'Tim utama harus dipilih dari daftar tim resmi yang sedang aktif kamu ikuti.',
            );
          }

          player.primaryTeamId = dto.primaryTeamId;
        }
      }

      // Simpan referensi URL lama sebelum diubah untuk cleanup setelah transaksi sukses
      oldAvatarUrl = player.avatarUrl ?? null;
      oldBannerUrl = player.bannerUrl ?? null;

      if (dto.nickname !== undefined) {
        const normalizedNickname = dto.nickname.trim().replace(/^@+/, '');

        if (!normalizedNickname) {
          throw new BadRequestException('Nickname tidak boleh kosong.');
        }

        // Cek format URL-safe agar aman dipakai di /p/:nickname
        if (!/^[a-zA-Z0-9._-]+$/.test(normalizedNickname)) {
          throw new BadRequestException(
            'Nickname hanya boleh berisi huruf, angka, titik (.), garis bawah (_), atau strip (-).',
          );
        }

        // Cek apakah nickname sudah dipakai pemain lain (case-insensitive)
        const existingNickname = await playerRepo
          .createQueryBuilder('p')
          .where('LOWER(p.nickname) = LOWER(:nickname)', {
            nickname: normalizedNickname,
          })
          .andWhere('p.id != :playerId', { playerId: player.id })
          .getOne();

        if (existingNickname) {
          throw new ConflictException({
            code: 'NICKNAME_ALREADY_TAKEN',
            message: `Nickname "${normalizedNickname}" sudah digunakan pemain lain.`,
          });
        }

        player.nickname = normalizedNickname;
      }

      if (dto.fullName !== undefined) player.fullName = dto.fullName.trim();
      if (dto.position !== undefined) player.position = dto.position;
      if (dto.dominantFoot !== undefined) player.dominantFoot = dto.dominantFoot;
      if (dto.avatarUrl !== undefined) player.avatarUrl = dto.avatarUrl ?? null;
      if (dto.bannerUrl !== undefined) player.bannerUrl = dto.bannerUrl ?? null;
      if (dto.city !== undefined) player.city = dto.city ? dto.city.trim() : null;
      if (dto.bio !== undefined) player.bio = dto.bio ? dto.bio.trim() : null;

      if (dto.socialMedia !== undefined) {
        player.socialMedia = dto.socialMedia
          ? {
              instagram: dto.socialMedia.instagram
                ? dto.socialMedia.instagram.replace(/^@+/, '').trim()
                : null,
              tiktok: dto.socialMedia.tiktok
                ? dto.socialMedia.tiktok.replace(/^@+/, '').trim()
                : null,
            }
          : null;
      }

      // Sinkronkan perubahan identitas utama ke tabel customers (single source of truth dari players)
      if (player.customerId) {
        const customerUpdates: Partial<Customer> = {};
        if (dto.nickname !== undefined && player.nickname) {
          customerUpdates.nickname = player.nickname;
        }
        if (dto.fullName !== undefined) {
          customerUpdates.fullName = player.fullName;
        }
        if (dto.avatarUrl !== undefined) {
          customerUpdates.avatarUrl = player.avatarUrl;
        }

        if (Object.keys(customerUpdates).length > 0) {
          await manager.update(Customer, player.customerId, customerUpdates);
        }
      }

      try {
        return await playerRepo.save(player);
      } catch (err: any) {
        // Fallback jika terjadi race condition pada unique index database (Postgres code 23505)
        if (err?.code === '23505') {
          throw new ConflictException({
            code: 'NICKNAME_ALREADY_TAKEN',
            message: `Nickname "${player.nickname}" sudah digunakan pemain lain.`,
          });
        }
        throw err;
      }
    });

    // Hapus file lama dari DO Spaces di luar transaksi setelah commit berhasil
    // (deleteByUrl otomatis mengabaikan URL eksternal seperti foto profil Google)
    if (dto.avatarUrl !== undefined && oldAvatarUrl && oldAvatarUrl !== savedPlayer.avatarUrl) {
      this.storageService.deleteByUrl(oldAvatarUrl).catch(() => {});
    }

    if (dto.bannerUrl !== undefined && oldBannerUrl && oldBannerUrl !== savedPlayer.bannerUrl) {
      this.storageService.deleteByUrl(oldBannerUrl).catch(() => {});
    }

    return savedPlayer;
  }

  async updateTeamMember(
    teamId: string,
    membershipId: string,
    customerId: string,
    dto: {
      jerseyNumber?: number | null;
      isActive?: boolean;
      role?: TeamPlayerRole;
    },
  ) {
    // 1. Validasi hak akses (Owner / Creator / Captain aktif)
    await this.assertTeamManagerAccess(teamId, customerId);

    const membership = await this.teamPlayerRepository.findOne({
      where: { id: membershipId, teamId },
      relations: { player: true },
    });

    if (!membership) {
      throw new NotFoundException('Data anggota tim tidak ditemukan.');
    }

    // Tolak jika status masih pending invite/request (harus di-ACC dulu)
    if (
      membership.status === TeamPlayerStatus.PENDING_PLAYER ||
      membership.status === TeamPlayerStatus.PENDING_TEAM
    ) {
      throw new BadRequestException(
        'Anggota masih berstatus menunggu persetujuan. Selesaikan proses ACC terlebih dahulu.',
      );
    }

    const nextIsActive = dto.isActive !== undefined ? dto.isActive : membership.isActive;

    // 2. Jika akan diaktifkan kembali (dari false -> true), cek batas maksimal 3 tim aktif
    if (!membership.isActive && nextIsActive) {
      const activeTeamsCount = await this.teamPlayerRepository.count({
        where: {
          playerId: membership.playerId,
          isActive: true,
        },
      });

      if (activeTeamsCount >= 3) {
        throw new BadRequestException(
          `${membership.player?.nickname || membership.player?.fullName || 'Pemain'} sudah mencapai batas maksimal 3 tim aktif.`,
        );
      }
    }

    // Sinkronisasi Saat Keluar / Dinonaktifkan dari Tim
    if (!nextIsActive && membership.player?.primaryTeamId === teamId) {
      await this.playerRepository.update(membership.playerId, {
        primaryTeamId: null,
      });
    }

    // 3. Validasi nomor punggung (1 - 99) & anti-bentrok sesama anggota AKTIF
    const nextNumber = dto.jerseyNumber !== undefined ? dto.jerseyNumber : membership.number;

    if (nextNumber !== null && nextNumber !== undefined) {
      if (!Number.isInteger(nextNumber) || nextNumber < 1 || nextNumber > 99) {
        throw new BadRequestException('Nomor punggung harus antara 1 sampai 99.');
      }

      if (nextIsActive) {
        const conflict = await this.teamPlayerRepository.findOne({
          where: {
            teamId,
            number: nextNumber,
            isActive: true,
          },
          relations: { player: true },
        });

        if (conflict && conflict.id !== membership.id) {
          const holderName =
            conflict.player?.nickname || conflict.player?.fullName || 'pemain lain';
          throw new ConflictException(
            `Nomor punggung #${nextNumber} sudah dipakai oleh ${holderName}.`,
          );
        }
      }
    }

    // 4. Update role kapten jika diubah (pastikan hanya 1 kapten aktif)
    if (dto.role !== undefined) {
      if (dto.role === TeamPlayerRole.CAPTAIN && nextIsActive) {
        await this.teamPlayerRepository.update(
          { teamId, role: TeamPlayerRole.CAPTAIN, isActive: true },
          { role: TeamPlayerRole.PLAYER },
        );
      }
      membership.role = dto.role;
    }

    // Jika dinonaktifkan dan sebelumnya kapten, turunkan ke PLAYER agar tidak ada kapten non-aktif
    if (!nextIsActive && membership.role === TeamPlayerRole.CAPTAIN) {
      membership.role = TeamPlayerRole.PLAYER;
    }

    membership.number = nextNumber as any;
    membership.isActive = nextIsActive;
    membership.status = nextIsActive ? TeamPlayerStatus.ACTIVE : TeamPlayerStatus.REJECTED;

    const saved = await this.teamPlayerRepository.save(membership);

    return {
      id: saved.id,
      playerId: saved.playerId,
      jerseyNumber: saved.number,
      isActive: saved.isActive,
      role: saved.role,
      status: saved.status,
    };
  }
}
