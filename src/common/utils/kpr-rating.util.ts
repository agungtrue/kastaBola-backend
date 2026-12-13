import { PlayerPosition } from '../enums/identity.enum.js';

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

  const BASE_RATING = 6.0;
  const CONFIDENCE_THRESHOLD = 5; // Minimal 5 laga untuk membuka skala penuh 1.0 - 10.0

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

  // Rata-rata kebobolan berlebih di atas toleransi 2 gol/match (standar mini soccer/futsal)
  const excessConcededPerGame = Math.max(0, goalsConcededCount / matchesPlayed - 2);

  let rawDelta = 0;

  switch (position) {
    case PlayerPosition.GK:
      rawDelta =
        cspg * 1.5 +
        spg * 0.45 +
        (gpg + apg) * 1.5 +
        wpg * 0.4 -
        excessConcededPerGame * 0.25;
      break;

    case PlayerPosition.DF:
      rawDelta =
        cspg * 1.2 +
        bpg * 0.5 +
        gpg * 1.5 +
        apg * 1.0 +
        wpg * 0.4 -
        excessConcededPerGame * 0.25;
      break;

    case PlayerPosition.MF:
      rawDelta =
        gpg * 1.4 +
        apg * 1.1 +
        bpg * 0.35 +
        wpg * 0.35;
      break;

    case PlayerPosition.FW:
    default:
      rawDelta =
        gpg * 1.6 +
        apg * 0.9 +
        wpg * 0.35;
      break;
  }

  // Penalti disiplin & blunder
  const disciplinePenalty = ycpg * 0.3 + rcpg * 1.1 + ogpg * 0.9;
  const rawScore = BASE_RATING + rawDelta - disciplinePenalty;

  // Terapkan confidence factor agar 1 pertandingan tidak langsung 10.0 atau 1.0
  const confidence = Math.min(1, matchesPlayed / CONFIDENCE_THRESHOLD);
  const smoothedScore = BASE_RATING + (rawScore - BASE_RATING) * confidence;

  // Kunci rentang akhir di [1.0, 10.0] dengan 1 angka desimal
  const clamped = Math.max(1.0, Math.min(10.0, smoothedScore));
  return Number(clamped.toFixed(1));
}