export interface KnockoutMatchNodeDto {
  id: string;
  matchNumber: number;
  round: string;
  stageLabel: string; // Contoh: "SF 1", "SF 2", "3RD PLACE", "GRAND FINAL"
  time: string | null;
  pitch: string | null;
  status: string; // SCHEDULED | LIVE | FINISHED | CANCELLED
  isVerifiedStats: boolean;
  homeTeamId: string | null;
  homeTeamName: string;
  homeTeamLogo: string | null;
  homeSeedRank: number | null; // Peringkat klasemen grup (1, 2, 3, 4)
  homeScore: number | null;
  awayTeamId: string | null;
  awayTeamName: string;
  awayTeamLogo: string | null;
  awaySeedRank: number | null;
  awayScore: number | null;
  winnerTeamId: string | null;
}

export interface KnockoutChampionDto {
  teamId: string;
  teamName: string;
  teamLogo: string | null;
  finalScore: string;
}

export interface EventKnockoutBracketResponse {
  eventId: string;
  eventName: string;
  hasGroupStage: boolean;
  hasKnockoutStage: boolean;
  isKnockoutReady: boolean;
  hasLiveKnockoutMatch: boolean;
  roundOf16: KnockoutMatchNodeDto[];
  quarterfinals: KnockoutMatchNodeDto[];
  semifinals: KnockoutMatchNodeDto[];
  thirdPlace: KnockoutMatchNodeDto | null;
  grandFinal: KnockoutMatchNodeDto | null;
  champion: KnockoutChampionDto | null;
}