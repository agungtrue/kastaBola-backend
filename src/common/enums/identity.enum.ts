export enum UserRole {
  SUPER_ADMIN = 'SUPER_ADMIN',
  ADMIN = 'ADMIN',
  MODERATOR = 'MODERATOR',
  CS = 'CS',
}

export enum CustomerRole {
  PLAYER = 'PLAYER',
  CAPTAIN = 'CAPTAIN',
  MANAGER = 'MANAGER',
  OFFICIAL = 'OFFICIAL',
  REFEREE = 'REFEREE',
  VENUE_OWNER = 'VENUE_OWNER',
  ORGANIZER = 'ORGANIZER',
}

export enum TeamPlayerRole {
  OWNER = 'OWNER',
  MANAGER = 'MANAGER',
  CAPTAIN = 'CAPTAIN',
  PLAYER = 'PLAYER',
  GUEST = 'GUEST',
}

export enum AccountType {
  STAFF = 'STAFF',
  CUSTOMER = 'CUSTOMER',
}

export enum Gender {
  MALE = 'MALE',
  FEMALE = 'FEMALE',
}

export enum DominantFoot {
  LEFT = 'LEFT',
  RIGHT = 'RIGHT',
  BOTH = 'BOTH',
}

export enum PlayerPosition {
  GK = 'GK',
  DF = 'DF',
  MF = 'MF',
  FW = 'FW',
}

export enum GameMode {
  SPARING = 'SPARING',
  FUNGAME = 'FUNGAME',
  TOURNAMENT = 'TOURNAMENT',
  KNOCKOUT = 'KNOCKOUT',
}

export enum MatchStatus {
  DRAFT = 'DRAFT',
  SCHEDULED = 'SCHEDULED',
  LIVE = 'LIVE',
  FINISHED = 'FINISHED',
  CANCELLED = 'CANCELLED',
}

export enum MatchEventType {
  GOAL = 'GOAL',
  OWN_GOAL = 'OWN_GOAL',
  CARD = 'CARD',
  SAVE = 'SAVE',
  BLOCK = 'BLOCK',
}

export enum CardType {
  YELLOW = 'YELLOW',
  RED = 'RED',
}

export enum TeamSide {
  HOME = 'HOME',
  AWAY = 'AWAY',
}

export enum PassType {
  SAAS_MONTHLY = 'SAAS_MONTHLY',
  OTS_12H = 'OTS_12H',
  OTS_24H = 'OTS_24H',
}
export class ActivePass {
  type: PassType;
  activatedAt: Date;
  expiresAt: Date;
  isActive: boolean;
}

export enum EventType {
  OPEN_MATCH = 'OPEN_MATCH',
  FEO_MATCH = 'FEO_MATCH',
  MINI_LEAGUE = 'MINI_LEAGUE',
  FUN_GAME = 'FUN_GAME',
  TROFEO = 'TROFEO',
  SPARING = 'SPARING',
}

export enum SportType {
  FUTSAL = 'FUTSAL',
  MINI_SOCCER = 'MINI_SOCCER',
  FOOTBALL = 'FOOTBALL',
}

export enum ScheduleStatus {
  LIVE = 'LIVE',
  NONE = 'NONE',
  DRAFT = 'DRAFT',
  PUBLISHED = 'PUBLISHED',
}

export enum EventStatus {
  DRAFT = 'DRAFT',
  PUBLISHED = 'PUBLISHED',
  ONGOING = 'ONGOING',
  COMPLETED = 'COMPLETED',
  LIVE = 'LIVE',
  CANCELLED = 'CANCELLED',
}

export enum TeamPlayerStatus {
  PENDING_PLAYER = 'PENDING_PLAYER', // Tim mengundang pemain -> menunggu ACC pemain
  PENDING_TEAM = 'PENDING_TEAM',     // Pemain request join tim -> menunggu ACC kapten/owner tim
  ACTIVE = 'ACTIVE',                 // Resmi aktif di roster
  REJECTED = 'REJECTED',             // Ditolak oleh pemain atau kapten
}
