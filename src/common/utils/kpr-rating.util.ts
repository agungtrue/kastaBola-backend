import { PlayerPosition } from '../enums/identity.enum.js';

export const KPR_CONFIG = {
  BASE_RATING: 6.0,
  MIN_RATING: 1.0,
  MAX_RATING: 10.0,
  CONCEDED_TOLERANCE_PER_GAME: 2.5, // Toleransi kebobolan standar mini soccer/futsal
  MAX_CONCEDED_PENALTY: 1.5, // Batas maksimal pengurangan poin akibat kebobolan (khusus GK)
} as const;

export const KPR_WEIGHTS = {
  [PlayerPosition.GK]: {
    cleanSheet: 1.5,
    save: 0.45,
    goal: 1.5,
    assist: 1.5,
    win: 0.4,
    excessConcededPenalty: 0.2,
  },
  [PlayerPosition.DF]: {
    cleanSheet: 1.2,
    block: 0.5,
    goal: 1.5,
    assist: 1.0,
    win: 0.4,
    excessConcededPenalty: 0, // Bebas penalti kebobolan (tanggung jawab tim/GK)
  },
  [PlayerPosition.MF]: {
    goal: 1.4,
    assist: 1.1,
    block: 0.35,
    win: 0.35,
  },
  [PlayerPosition.FW]: {
    goal: 1.6,
    assist: 0.9,
    win: 0.35,
  },
  DISCIPLINE: {
    yellowCard: 0.3,
    redCard: 1.1,
    ownGoal: 0.9,
  },
} as const;

export interface KprStatsInput {
  position: PlayerPosition;
  matchesPlayed: number;
  winsCount?: number;
  goalsCount: number;
  assistsCount: number;
  cleanSheetsCount: number;
  goalsConcededCount: number;
  savesCount?: number;
  blocksCount?: number;
  yellowCardsCount?: number;
  redCardsCount?: number;
  ownGoalsCount?: number;
  ignoreConcededPenalty?: boolean; // Set true untuk sparing (rotasi skuad / durasi panjang)
}

export function calculateKprRating(stats: KprStatsInput): number {
  const {
    position,
    matchesPlayed,
    winsCount = 0,
    goalsCount,
    assistsCount,
    cleanSheetsCount,
    goalsConcededCount,
    savesCount = 0,
    blocksCount = 0,
    yellowCardsCount = 0,
    redCardsCount = 0,
    ownGoalsCount = 0,
  } = stats;

  const { BASE_RATING, MIN_RATING, MAX_RATING, CONCEDED_TOLERANCE_PER_GAME, MAX_CONCEDED_PENALTY } =
    KPR_CONFIG;

  if (matchesPlayed <= 0) {
    return BASE_RATING;
  }

  // Hitung rata-rata kontribusi per pertandingan
  const gpg = goalsCount / matchesPlayed;
  const apg = assistsCount / matchesPlayed;
  const wpg = winsCount / matchesPlayed;
  const cspg = cleanSheetsCount / matchesPlayed;
  const spg = savesCount / matchesPlayed;
  const bpg = blocksCount / matchesPlayed;
  const ycpg = yellowCardsCount / matchesPlayed;
  const rcpg = redCardsCount / matchesPlayed;
  const ogpg = ownGoalsCount / matchesPlayed;

  // Rata-rata kebobolan berlebih di atas toleransi standar mini soccer/futsal
  const excessConcededPerGame = Math.max(
    0,
    goalsConcededCount / matchesPlayed - CONCEDED_TOLERANCE_PER_GAME,
  );

  let rawDelta = 0;

  switch (position) {
    case PlayerPosition.GK: {
      const w = KPR_WEIGHTS[PlayerPosition.GK];
      const concededPenalty = stats.ignoreConcededPenalty
        ? 0
        : Math.min(MAX_CONCEDED_PENALTY, excessConcededPerGame * w.excessConcededPenalty);
      rawDelta =
        cspg * w.cleanSheet +
        spg * w.save +
        gpg * w.goal +
        apg * w.assist +
        wpg * w.win -
        concededPenalty;
      break;
    }

    case PlayerPosition.DF: {
      const w = KPR_WEIGHTS[PlayerPosition.DF];
      const concededPenalty = Math.min(
        MAX_CONCEDED_PENALTY,
        excessConcededPerGame * w.excessConcededPenalty,
      );
      rawDelta =
        cspg * w.cleanSheet +
        bpg * w.block +
        gpg * w.goal +
        apg * w.assist +
        wpg * w.win -
        concededPenalty;
      break;
    }

    case PlayerPosition.MF: {
      const w = KPR_WEIGHTS[PlayerPosition.MF];
      rawDelta = gpg * w.goal + apg * w.assist + bpg * w.block + wpg * w.win;
      break;
    }

    case PlayerPosition.FW:
    default: {
      const w = KPR_WEIGHTS[PlayerPosition.FW];
      rawDelta = gpg * w.goal + apg * w.assist + wpg * w.win;
      break;
    }
  }

  // Penalti disiplin & blunder
  const d = KPR_WEIGHTS.DISCIPLINE;
  const disciplinePenalty = ycpg * d.yellowCard + rcpg * d.redCard + ogpg * d.ownGoal;

  const rawScore = BASE_RATING + rawDelta - disciplinePenalty;

  // Kunci rentang akhir di [1.0, 10.0] dengan 1 angka desimal
  const clamped = Math.max(MIN_RATING, Math.min(MAX_RATING, rawScore));
  return Number(clamped.toFixed(1));
}
