import {
  Injectable,
  BadRequestException,
  UnauthorizedException,
  NotFoundException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import * as bcrypt from 'bcrypt';
import { OAuth2Client } from 'google-auth-library';
import { User } from '../users/entities/user.entity.js';
import { Customer } from '../customers/entities/customer.entity.js';
import { RegisterCustomerDto } from './dto/register-customer.dto.js';
import { LoginCustomerDto, RefreshTokenDto, ResetPasswordDto } from './dto/login-customer.dto.js';
import { AccountType, CustomerRole, UserRole } from '../../common/enums/identity.enum.js';
import { PlanType, SubsStatus } from '../../common/enums/subscription.enum.js';
import { Subscription } from '../subscriptions/entities/subscription.entity.js';
import { CompleteProfileDto } from './dto/complete-profile.dto.js';
import { Player } from '../players/entities/player.entity.js';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class AuthService {
  // private readonly googleClient = new OAuth2Client(process.env.GOOGLE_CLIENT_ID);
  private readonly googleClient: OAuth2Client;

  constructor(
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    @InjectRepository(Customer)
    private readonly customerRepository: Repository<Customer>,
    @InjectRepository(Player)
    private readonly playerRepository: Repository<Player>,
    @InjectRepository(Subscription)
    private readonly subscriptionRepository: Repository<Subscription>,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
  ) {
    const clientId =
      this.configService.get<string>('GOOGLE_CLIENT_ID') ?? process.env.GOOGLE_CLIENT_ID;
    this.googleClient = new OAuth2Client(clientId);
  }

  // 0. Login / Register via Google (Customer / Player / Team / EO)
  async loginWithGoogle(idToken: string) {
    if (!idToken) {
      throw new BadRequestException('Google ID token wajib dikirim.');
    }

    const ticket = await this.googleClient.verifyIdToken({
      idToken,
      audience: this.configService.get<string>('GOOGLE_CLIENT_ID') ?? process.env.GOOGLE_CLIENT_ID,
    });

    const payload = ticket.getPayload();
    if (!payload || !payload.sub || !payload.email) {
      throw new UnauthorizedException('Token Google tidak valid.');
    }

    const googleId = payload.sub;
    const email = payload.email.toLowerCase();
    const fullName =
      payload.name ||
      [payload.given_name, payload.family_name].filter(Boolean).join(' ') ||
      email.split('@')[0];
    const baseNickname = (payload.given_name || fullName.split(' ')[0])
      .replace(/[^a-zA-Z0-9._-]/g, '')
      .toLowerCase();
    const googleAvatarUrl = payload.picture || null;

    let customer = await this.customerRepository.findOne({
      where: [{ googleId }, { email }],
    });

    if (!customer) {
      const randomSecret = await bcrypt.hash(`${googleId}_${Date.now()}_${Math.random()}`, 10);

      customer = this.customerRepository.create({
        email,
        phone: null,
        passwordHash: randomSecret,
        fullName,
        nickname: baseNickname || null,
        avatarUrl: googleAvatarUrl,
        googleId,
        authProvider: 'GOOGLE',
        role: CustomerRole.PLAYER,
        isActive: true,
        isVerified: Boolean(payload.email_verified),
      });
      customer = await this.customerRepository.save(customer);
    } else {
      if (!customer.isActive) {
        throw new UnauthorizedException('Akun tidak aktif.');
      }
      if (!customer.googleId) {
        customer.googleId = googleId;
      }
      // Hanya isi avatar Google jika customer belum punya avatar (termasuk avatar DO Spaces)
      if (!customer.avatarUrl && googleAvatarUrl) {
        customer.avatarUrl = googleAvatarUrl;
      }
      if (!customer.authProvider) {
        customer.authProvider = 'GOOGLE';
      }
      customer = await this.customerRepository.save(customer);
    }

    // Pastikan profil Player selalu ada & tersinkron (nickname unik + avatarUrl + fullName)
    const primaryPlayer = await this.ensureCustomerPlayerProfile(customer);

    await this.customerRepository.update(customer.id, {
      lastLoginAt: new Date(),
    });

    const syncedFullName = primaryPlayer.fullName || customer.fullName;
    const syncedNickname = primaryPlayer.nickname || customer.nickname;
    const syncedAvatarUrl = primaryPlayer.avatarUrl ?? customer.avatarUrl;

    return this.generateToken(customer.id, customer.email, customer.role, AccountType.CUSTOMER, {
      fullName: syncedFullName,
      nickname: syncedNickname,
      avatarUrl: syncedAvatarUrl,
      needsPhone: !customer.phone,
    });
  }

  // 1. Registrasi Customer (App Users)
  async registerCustomer(dto: RegisterCustomerDto) {
    const existingEmail = await this.customerRepository.findOne({
      where: [{ email: dto.email }, ...(dto.phone ? [{ phone: dto.phone }] : [])],
    });

    if (existingEmail) {
      throw new BadRequestException('Email atau nomor telepon sudah terdaftar');
    }

    const passwordHash = await bcrypt.hash(dto.password, 10);

    const customer = this.customerRepository.create({
      ...dto,
      passwordHash,
      authProvider: 'LOCAL',
      lastLoginAt: new Date(),
    });

    const saved = await this.customerRepository.save(customer);

    return this.generateToken(saved.id, saved.email, saved.role, AccountType.CUSTOMER, {
      fullName: saved.fullName,
      nickname: saved.nickname,
      avatarUrl: saved.avatarUrl,
      needsPhone: !saved.phone,
    });
  }

  // 2. Login Customer
  async loginCustomer(dto: LoginCustomerDto) {
    const customer = await this.customerRepository.findOne({
      where: [{ email: dto.emailOrPhone }, { phone: dto.emailOrPhone }],
      select: {
        id: true,
        email: true,
        passwordHash: true,
        role: true,
        isActive: true,
        fullName: true,
        nickname: true,
        avatarUrl: true,
        phone: true,
      },
    });

    if (!customer || !customer.isActive || !customer.passwordHash) {
      throw new UnauthorizedException('Kredensial tidak valid');
    }

    const isMatch = await bcrypt.compare(dto.password, customer.passwordHash);
    if (!isMatch) {
      throw new UnauthorizedException('Kredensial tidak valid');
    }

    await this.customerRepository.update(customer.id, {
      lastLoginAt: new Date(),
    });

    return this.generateToken(customer.id, customer.email, customer.role, AccountType.CUSTOMER, {
      fullName: customer.fullName,
      nickname: customer.nickname,
      avatarUrl: customer.avatarUrl,
      needsPhone: !customer.phone,
    });
  }

  // 3. Login Staff (Backoffice)
  async loginStaff(dto: LoginCustomerDto) {
    const user = await this.userRepository.findOne({
      where: { email: dto.emailOrPhone, role: UserRole.SUPER_ADMIN },
      select: {
        id: true,
        email: true,
        passwordHash: true,
        role: true,
        isActive: true,
        fullName: true,
      },
    });

    if (!user || !user.isActive || !user.passwordHash) {
      throw new UnauthorizedException('Kredensial staff tidak valid');
    }

    const isMatch = await bcrypt.compare(dto.password, user.passwordHash);
    if (!isMatch) {
      throw new UnauthorizedException('Kredensial staff tidak valid');
    }

    return this.generateToken(user.id, user.email, user.role, AccountType.STAFF, {
      fullName: user.fullName,
    });
  }

  // 4. Profil Aktif (/auth/me) untuk sinkronisasi Global State di Frontend
  async getMe(jwtUser: any) {
    const sub = jwtUser?.sub ?? jwtUser?.id;
    if (!sub) {
      throw new UnauthorizedException('Sesi tidak valid.');
    }

    if (jwtUser?.accountType === AccountType.STAFF) {
      const staff = await this.userRepository.findOne({ where: { id: sub } });
      if (!staff || !staff.isActive) {
        throw new UnauthorizedException('Akun staff tidak aktif.');
      }
      return {
        id: staff.id,
        email: staff.email,
        fullName: staff.fullName,
        role: staff.role,
        accountType: AccountType.STAFF,
        avatarUrl: staff.avatarUrl ?? null,
        needsPhone: false,
      };
    }

    const customer = await this.customerRepository.findOne({
      where: { id: sub },
      relations: {
        team: true,
        players: true,
      },
    });

    if (!customer || !customer.isActive) {
      throw new UnauthorizedException('Akun tidak aktif.');
    }

    // 1. Ambil player utama; jika belum ada (akun baru / legacy), buat otomatis (lazy provision)
    let primaryPlayer = customer.players?.[0] ?? null;

    if (!primaryPlayer) {
      primaryPlayer = await this.ensureCustomerPlayerProfile(customer);
    }

    const entitlement = await this.buildCustomerEntitlement(customer.id, customer.teamId);

    return {
      id: customer.id,
      email: customer.email,
      phone: customer.phone,
      fullName: primaryPlayer.fullName || customer.fullName,
      nickname: primaryPlayer.nickname || customer.nickname,
      avatarUrl: primaryPlayer.avatarUrl ?? customer.avatarUrl,
      role: customer.role,
      accountType: AccountType.CUSTOMER,
      teamId: customer.teamId,
      mmr: customer.mmr,
      needsPhone: !customer.phone,
      entitlement,
      player: primaryPlayer,
    };
  }

  async refreshToken(dto: RefreshTokenDto) {
    try {
      const payload = this.jwtService.verify(dto.refreshToken, {
        secret: process.env.JWT_REFRESH_SECRET || 'kastabola_refresh_secret',
      });

      const customer = await this.customerRepository.findOne({
        where: { id: payload.sub },
      });
      if (!customer || !customer.isActive) {
        throw new UnauthorizedException('Sesi tidak valid.');
      }

      await this.customerRepository.update(customer.id, {
        lastLoginAt: new Date(),
      });

      return this.generateToken(customer.id, customer.email, customer.role, AccountType.CUSTOMER, {
        fullName: customer.fullName,
        nickname: customer.nickname,
        avatarUrl: customer.avatarUrl,
        needsPhone: !customer.phone,
      });
    } catch {
      throw new UnauthorizedException('Refresh token kadaluarsa atau tidak valid.');
    }
  }

  async forgotPassword(email: string) {
    const customer = await this.customerRepository.findOne({ where: { email } });
    if (!customer) {
      return {
        message: 'Jika email terdaftar, instruksi reset password telah dikirim.',
      };
    }

    const resetToken = this.jwtService.sign(
      { sub: customer.id, purpose: 'RESET_PASSWORD' },
      {
        secret: process.env.JWT_RESET_SECRET || 'kastabola_reset_secret',
        expiresIn: '15m',
      },
    );

    return {
      message: 'Instruksi reset password telah dikirim.',
      resetToken,
    };
  }

  async resetPassword(dto: ResetPasswordDto) {
    try {
      const payload = this.jwtService.verify(dto.resetToken, {
        secret: process.env.JWT_RESET_SECRET || 'kastabola_reset_secret',
      });

      if (payload.purpose !== 'RESET_PASSWORD') {
        throw new BadRequestException('Token tidak valid untuk reset password.');
      }

      const customer = await this.customerRepository.findOne({
        where: { id: payload.sub },
      });
      if (!customer) throw new NotFoundException('Customer tidak ditemukan.');

      customer.passwordHash = await bcrypt.hash(dto.newPassword, 10);
      await this.customerRepository.save(customer);

      return {
        message: 'Password berhasil diperbarui. Silakan login kembali.',
      };
    } catch {
      throw new BadRequestException('Token reset password kadaluarsa atau tidak sah.');
    }
  }

  private generateToken(
    sub: string,
    email: string,
    role: string,
    accountType: AccountType,
    extraUser?: Record<string, unknown>,
  ) {
    const payload = { sub, email, role, accountType };
    return {
      accessToken: this.jwtService.sign(payload),
      user: { sub, email, role, accountType, ...extraUser },
    };
  }

  private async buildCustomerEntitlement(customerId: string, _teamId?: string | null) {
    const now = new Date();

    const latestSub = await this.subscriptionRepository.findOne({
      where: {
        createdById: customerId,
      },
      relations: {
        plan: true,
      },
      order: {
        endDate: 'DESC',
      },
    });

    const isStatusActive =
      (latestSub?.status === SubsStatus.ACTIVE || latestSub?.status === SubsStatus.TRIAL) &&
      Boolean(latestSub.endDate) &&
      new Date(latestSub.endDate).getTime() > now.getTime();

    if (!latestSub || !isStatusActive) {
      return {
        hasActiveSubscription: false,
        isTrial: false,
        status: latestSub?.status ?? null,
        planType: null,
        expiresAt: latestSub?.endDate ? new Date(latestSub.endDate).toISOString() : null,
        remainingPremiumQuota: 0,
        maxPremiumQuota: 0,
      };
    }

    const maxQuota =
      latestSub.plan?.maxPremiumQuota ?? (latestSub.plan?.type === PlanType.PAY_PER_EVENT ? 2 : 6);

    return {
      hasActiveSubscription: true,
      isTrial: latestSub.status === SubsStatus.TRIAL,
      status: latestSub.status,
      planType: latestSub.plan?.type ?? latestSub.plan?.code ?? null,
      expiresAt: new Date(latestSub.endDate).toISOString(),
      remainingPremiumQuota: Number(latestSub.remainingPremiumQuota ?? 0),
      maxPremiumQuota: Number(maxQuota),
    };
  }

  private async ensureCustomerPlayerProfile(customer: Customer): Promise<Player> {
    // 1. Cek apakah customer ini SUDAH punya profil Player
    const existingPlayer = await this.playerRepository.findOne({
      where: { customerId: customer.id },
    });

    if (existingPlayer) {
      let needsSync = false;

      if (!existingPlayer.avatarUrl && customer.avatarUrl) {
        existingPlayer.avatarUrl = customer.avatarUrl;
        needsSync = true;
      }
      if (!existingPlayer.fullName && customer.fullName) {
        existingPlayer.fullName = customer.fullName;
        needsSync = true;
      }

      if (needsSync) {
        return await this.playerRepository.save(existingPlayer);
      }
      return existingPlayer;
    }

    // 2. Hanya buat Player baru jika benar-benar belum ada untuk customer.id ini
    const rawBase =
      (customer.nickname || customer.fullName || customer.email.split('@')[0])
        .toLowerCase()
        .trim()
        .replace(/\s+/g, '_')
        .replace(/[^a-z0-9._-]/g, '')
        .slice(0, 24) || 'player';

    // Escape wildcard LIKE (% dan _) agar query tidak melebar
    const escapedBase = rawBase.replace(/[\\%_]/g, '\\$&');

    const similarPlayers = await this.playerRepository
      .createQueryBuilder('p')
      .select('p.nickname')
      .where("LOWER(p.nickname) LIKE :pattern ESCAPE '\\'", {
        pattern: `${escapedBase}%`,
      })
      .getMany();

    const takenSet = new Set(
      similarPlayers
        .map((p) => p.nickname?.toLowerCase())
        .filter((nick): nick is string => Boolean(nick)),
    );

    let uniqueNickname = rawBase;
    if (takenSet.has(uniqueNickname)) {
      let suffix = 1;
      while (takenSet.has(`${rawBase}_${suffix}`)) {
        suffix++;
      }
      uniqueNickname = `${rawBase}_${suffix}`;
    }

    let savedPlayer: Player;
    try {
      const newPlayer = this.playerRepository.create({
        customerId: customer.id,
        fullName: customer.fullName,
        nickname: uniqueNickname,
        avatarUrl: customer.avatarUrl ?? null,
      });
      savedPlayer = await this.playerRepository.save(newPlayer);
    } catch (err: any) {
      // Pengaman race condition jika 2 request bersamaan menyentuh nickname/customerId yang sama
      if (err?.code === '23505') {
        const alreadyCreated = await this.playerRepository.findOne({
          where: { customerId: customer.id },
        });
        if (alreadyCreated) return alreadyCreated;

        uniqueNickname = `${rawBase}_${Date.now().toString(36).slice(-4)}`;
        const retryPlayer = this.playerRepository.create({
          customerId: customer.id,
          fullName: customer.fullName,
          nickname: uniqueNickname,
          avatarUrl: customer.avatarUrl ?? null,
        });
        savedPlayer = await this.playerRepository.save(retryPlayer);
      } else {
        throw err;
      }
    }

    // 3. Sinkronkan ke customer hanya jika nickname tersebut juga belum dipakai customer lain
    if (customer.nickname !== uniqueNickname) {
      const nickTakenInCustomers = await this.customerRepository
        .createQueryBuilder('c')
        .where('LOWER(c.nickname) = LOWER(:nick)', { nick: uniqueNickname })
        .andWhere('c.id != :id', { id: customer.id })
        .getExists();

      if (!nickTakenInCustomers) {
        await this.customerRepository.update(customer.id, {
          nickname: uniqueNickname,
        });
      }
    }

    return savedPlayer;
  }

  async completeProfile(customerId: string, dto: CompleteProfileDto) {
    const customer = await this.customerRepository.findOne({
      where: { id: customerId, isActive: true },
    });

    if (!customer) {
      throw new NotFoundException('Customer tidak ditemukan.');
    }

    if (dto.phone !== undefined) {
      const normalizedPhone = dto.phone.trim() || null;
      if (normalizedPhone) {
        const existingPhone = await this.customerRepository.findOne({
          where: { phone: normalizedPhone },
        });
        if (existingPhone && existingPhone.id !== customer.id) {
          throw new BadRequestException('Nomor WhatsApp/HP sudah digunakan akun lain.');
        }
      }
      customer.phone = normalizedPhone;
    }

    if (dto.nickname !== undefined && dto.nickname.trim()) {
      customer.nickname = dto.nickname.trim();
    }
    if (dto.preferredPosition !== undefined) {
      customer.preferredPosition = dto.preferredPosition;
    }
    if (dto.dominantFoot !== undefined) {
      customer.dominantFoot = dto.dominantFoot;
    }
    if (dto.gender !== undefined) {
      customer.gender = dto.gender;
    }

    const saved = await this.customerRepository.save(customer);

    return {
      id: saved.id,
      email: saved.email,
      phone: saved.phone,
      fullName: saved.fullName,
      nickname: saved.nickname,
      preferredPosition: saved.preferredPosition,
      dominantFoot: saved.dominantFoot,
      gender: saved.gender,
      needsPhone: !saved.phone,
    };
  }
}
