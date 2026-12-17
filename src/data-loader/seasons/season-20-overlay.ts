import { SeasonOverlayAdapter } from '../world-integrity-pipeline';
import { HistoricalEraConfig, applyHistoricalEraOverlay } from './historical-era-helpers';

const CONFIG_2020_21: HistoricalEraConfig = {
  id: '20',
  startYear: 2020,
  referenceAgeDelta: -6,
  managerOverrides: {
    'real-club-44': { name: 'Antonio Conte', nationality: 'Italy' }, // Inter
    'real-club-45': { name: 'Andrea Pirlo', nationality: 'Italy' }, // Juventus
    'real-club-47': { name: 'Stefano Pioli', nationality: 'Italy' }, // AC Milan
    'real-club-48': { name: 'Gennaro Gattuso', nationality: 'Italy' }, // Napoli
    'real-club-52': { name: 'Paulo Fonseca', nationality: 'Portugal' }, // Roma
    'real-club-115845': { name: 'Gian Piero Gasperini', nationality: 'Italy' }, // Atalanta
    'real-club-115841': { name: 'Simone Inzaghi', nationality: 'Italy' }, // Lazio
    'real-club-21': { name: 'Hansi Flick', nationality: 'Germany' }, // Bayern
    'real-club-22': { name: 'Edin Terzić', nationality: 'Germany' }, // Dortmund
    'real-club-243': { name: 'Zinedine Zidane', nationality: 'France' }, // Real Madrid
    'real-club-241': { name: 'Ronald Koeman', nationality: 'Netherlands' }, // Barcelona
    'real-club-240': { name: 'Diego Simeone', nationality: 'Argentina' }, // Atlético
    'real-club-10': { name: 'Pep Guardiola', nationality: 'Spain' }, // Man City
    'real-club-9': { name: 'Jürgen Klopp', nationality: 'Germany' }, // Liverpool
    'real-club-5': { name: 'Thomas Tuchel', nationality: 'Germany' }, // Chelsea
    'real-club-11': { name: 'Ole Gunnar Solskjær', nationality: 'Norway' }, // Man Utd
    'real-club-1': { name: 'Mikel Arteta', nationality: 'Spain' }, // Arsenal
    'real-club-18': { name: 'José Mourinho', nationality: 'Portugal' }, // Tottenham
    'real-club-73': { name: 'Mauricio Pochettino', nationality: 'Argentina' }, // PSG
  },
  relocations: [
    { playerId: 'real-p-231747', toClubId: 'real-club-73', ovrOverride: 90, potentialOverride: 95 }, // Mbappé @ PSG
    { playerId: 'real-p-239085', toClubId: 'real-club-22', ovrOverride: 86, potentialOverride: 93 }, // Haaland @ Dortmund
    { playerId: 'real-p-252371', toClubId: 'real-club-22', ovrOverride: 76, potentialOverride: 89 }, // Bellingham @ Dortmund
    { playerId: 'real-p-188545', toClubId: 'real-club-21', ovrOverride: 91, potentialOverride: 91 }, // Lewandowski @ Bayern
    { playerId: 'real-p-222492', toClubId: 'real-club-21', ovrOverride: 85, potentialOverride: 88 }, // Sané @ Bayern
    { playerId: 'real-p-192985', toClubId: 'real-club-10', ovrOverride: 91, potentialOverride: 91 }, // De Bruyne @ Man City
    { playerId: 'real-p-186942', toClubId: 'real-club-10', ovrOverride: 85, potentialOverride: 85 }, // Gündoğan @ Man City
    { playerId: 'real-p-202652', toClubId: 'real-club-10', ovrOverride: 88, potentialOverride: 89 }, // Sterling @ Man City
    { playerId: 'real-p-188377', toClubId: 'real-club-10', ovrOverride: 85, potentialOverride: 85 }, // Walker @ Man City
    { playerId: 'real-p-210257', toClubId: 'real-club-10', ovrOverride: 88, potentialOverride: 90 }, // Ederson @ Man City
    { playerId: 'real-p-177003', toClubId: 'real-club-243', ovrOverride: 87, potentialOverride: 87 }, // Modrić @ Real Madrid
    { playerId: 'real-p-200145', toClubId: 'real-club-243', ovrOverride: 89, potentialOverride: 89 }, // Casemiro @ Real Madrid
    { playerId: 'real-p-231443', toClubId: 'real-club-241', ovrOverride: 83, potentialOverride: 89 }, // Dembélé @ Barcelona
    { playerId: 'real-p-194765', toClubId: 'real-club-241', ovrOverride: 87, potentialOverride: 87 }, // Griezmann @ Barcelona
    { playerId: 'real-p-202126', toClubId: 'real-club-18', ovrOverride: 89, potentialOverride: 90 }, // Kane @ Tottenham
    { playerId: 'real-p-192505', toClubId: 'real-club-44', ovrOverride: 87, potentialOverride: 87 }, // Lukaku @ Inter
    { playerId: 'real-p-235212', toClubId: 'real-club-44', ovrOverride: 84, potentialOverride: 89 }, // Hakimi @ Inter
    { playerId: 'real-p-230621', toClubId: 'real-club-47', ovrOverride: 85, potentialOverride: 91 }, // Donnarumma @ AC Milan
    { playerId: 'real-p-211110', toClubId: 'real-club-45', ovrOverride: 88, potentialOverride: 89 }, // Dybala @ Juventus
    { playerId: 'real-p-235805', toClubId: 'real-club-45', ovrOverride: 80, potentialOverride: 87 }, // Chiesa @ Juventus
    { playerId: 'real-p-195864', toClubId: 'real-club-11', ovrOverride: 86, potentialOverride: 87 }, // Pogba @ Man Utd
    { playerId: 'real-p-192387', toClubId: 'real-club-115841', ovrOverride: 87, potentialOverride: 87 }, // Immobile @ Lazio
    { playerId: 'real-p-215698', toClubId: 'real-club-65', ovrOverride: 82, potentialOverride: 86 }, // Maignan @ Lille
    { playerId: 'real-p-178509', toClubId: 'real-club-5', ovrOverride: 79, potentialOverride: 79 }, // Giroud @ Chelsea
  ],
  legends: [
    {
      slug: 'messi',
      firstName: 'Lionel',
      lastName: 'Messi',
      age: 33,
      nationality: 'Argentina',
      heightCm: 170,
      weightKg: 72,
      preferredFoot: 'Left',
      weakFoot: 4,
      skillMoves: 4,
      baselineOvr: 93,
      potential: 93,
      primaryPosition: 'RW',
      secondaryPositions: ['CAM', 'ST'],
      attributes: { pace: 85, shooting: 92, passing: 91, dribbling: 95, defending: 38, physical: 65 },
      playStyles: [
        { id: 'finesse-shot', level: 'Plus' },
        { id: 'technical', level: 'Plus' },
        { id: 'incisive-pass', level: 'Base' },
      ],
      clubId: 'real-club-241',
      wageWeekly: 450_000,
      contractYearsLeft: 1,
    },
    {
      slug: 'cristiano-ronaldo',
      firstName: 'Cristiano',
      lastName: 'Ronaldo',
      age: 35,
      nationality: 'Portugal',
      heightCm: 187,
      weightKg: 83,
      preferredFoot: 'Right',
      weakFoot: 4,
      skillMoves: 5,
      baselineOvr: 92,
      potential: 92,
      primaryPosition: 'ST',
      secondaryPositions: ['LW'],
      attributes: { pace: 89, shooting: 93, passing: 81, dribbling: 89, defending: 35, physical: 77 },
      playStyles: [
        { id: 'power-shot', level: 'Plus' },
        { id: 'power-header', level: 'Plus' },
        { id: 'flair', level: 'Base' },
      ],
      clubId: 'real-club-45',
      wageWeekly: 420_000,
      contractYearsLeft: 2,
    },
    {
      slug: 'neymar',
      firstName: '',
      lastName: 'Neymar Jr',
      age: 28,
      nationality: 'Brazil',
      heightCm: 175,
      weightKg: 68,
      preferredFoot: 'Right',
      weakFoot: 5,
      skillMoves: 5,
      baselineOvr: 91,
      potential: 91,
      primaryPosition: 'LW',
      secondaryPositions: ['CAM', 'LM'],
      attributes: { pace: 91, shooting: 85, passing: 86, dribbling: 94, defending: 36, physical: 59 },
      playStyles: [
        { id: 'flair', level: 'Plus' },
        { id: 'technical', level: 'Plus' },
        { id: 'quick-step', level: 'Base' },
      ],
      clubId: 'real-club-73',
      wageWeekly: 380_000,
      contractYearsLeft: 2,
    },
    {
      slug: 'benzema',
      firstName: 'Karim',
      lastName: 'Benzema',
      age: 32,
      nationality: 'France',
      heightCm: 185,
      weightKg: 81,
      preferredFoot: 'Right',
      weakFoot: 4,
      skillMoves: 4,
      baselineOvr: 90,
      potential: 90,
      primaryPosition: 'ST',
      secondaryPositions: ['CAM'],
      attributes: { pace: 76, shooting: 87, passing: 83, dribbling: 88, defending: 39, physical: 78 },
      playStyles: [
        { id: 'finesse-shot', level: 'Plus' },
        { id: 'first-touch', level: 'Base' },
      ],
      clubId: 'real-club-243',
      wageWeekly: 280_000,
      contractYearsLeft: 2,
    },
    {
      slug: 'sergio-ramos',
      firstName: 'Sergio',
      lastName: 'Ramos',
      age: 34,
      nationality: 'Spain',
      heightCm: 184,
      weightKg: 82,
      preferredFoot: 'Right',
      weakFoot: 3,
      skillMoves: 3,
      baselineOvr: 89,
      potential: 89,
      primaryPosition: 'CB',
      secondaryPositions: ['RB'],
      attributes: { pace: 71, shooting: 70, passing: 76, dribbling: 74, defending: 88, physical: 85 },
      playStyles: [
        { id: 'power-header', level: 'Plus' },
        { id: 'anticipate', level: 'Base' },
      ],
      clubId: 'real-club-243',
      wageWeekly: 240_000,
      contractYearsLeft: 1,
    },
    {
      slug: 'kroos',
      firstName: 'Toni',
      lastName: 'Kroos',
      age: 30,
      nationality: 'Germany',
      heightCm: 183,
      weightKg: 76,
      preferredFoot: 'Right',
      weakFoot: 5,
      skillMoves: 3,
      baselineOvr: 88,
      potential: 88,
      primaryPosition: 'CM',
      secondaryPositions: ['CDM'],
      attributes: { pace: 54, shooting: 81, passing: 91, dribbling: 81, defending: 71, physical: 68 },
      playStyles: [
        { id: 'long-ball-pass', level: 'Plus' },
        { id: 'incisive-pass', level: 'Base' },
      ],
      clubId: 'real-club-243',
      wageWeekly: 230_000,
      contractYearsLeft: 3,
    },
    {
      slug: 'suarez',
      firstName: 'Luis',
      lastName: 'Suárez',
      age: 33,
      nationality: 'Uruguay',
      heightCm: 182,
      weightKg: 86,
      preferredFoot: 'Right',
      weakFoot: 4,
      skillMoves: 3,
      baselineOvr: 87,
      potential: 87,
      primaryPosition: 'ST',
      secondaryPositions: [],
      attributes: { pace: 70, shooting: 90, passing: 82, dribbling: 83, defending: 47, physical: 83 },
      playStyles: [
        { id: 'finesse-shot', level: 'Plus' },
        { id: 'first-touch', level: 'Base' },
      ],
      clubId: 'real-club-240',
      wageWeekly: 210_000,
      contractYearsLeft: 2,
    },
    {
      slug: 'mane',
      firstName: 'Sadio',
      lastName: 'Mané',
      age: 28,
      nationality: 'Senegal',
      heightCm: 175,
      weightKg: 69,
      preferredFoot: 'Right',
      weakFoot: 4,
      skillMoves: 4,
      baselineOvr: 90,
      potential: 90,
      primaryPosition: 'LW',
      secondaryPositions: ['LM', 'ST'],
      attributes: { pace: 94, shooting: 85, passing: 80, dribbling: 90, defending: 44, physical: 76 },
      playStyles: [
        { id: 'rapid', level: 'Plus' },
        { id: 'quick-step', level: 'Base' },
      ],
      clubId: 'real-club-9',
      wageWeekly: 210_000,
      contractYearsLeft: 3,
    },
    {
      slug: 'kante',
      firstName: "N'Golo",
      lastName: 'Kanté',
      age: 29,
      nationality: 'France',
      heightCm: 168,
      weightKg: 70,
      preferredFoot: 'Right',
      weakFoot: 3,
      skillMoves: 2,
      baselineOvr: 89,
      potential: 89,
      primaryPosition: 'CDM',
      secondaryPositions: ['CM'],
      attributes: { pace: 77, shooting: 66, passing: 76, dribbling: 81, defending: 87, physical: 83 },
      playStyles: [
        { id: 'intercept', level: 'Plus' },
        { id: 'relentless', level: 'Plus' },
      ],
      clubId: 'real-club-5',
      wageWeekly: 240_000,
      contractYearsLeft: 3,
    },
    {
      slug: 'ibrahimovic',
      firstName: 'Zlatan',
      lastName: 'Ibrahimović',
      age: 38,
      nationality: 'Sweden',
      heightCm: 195,
      weightKg: 95,
      preferredFoot: 'Right',
      weakFoot: 4,
      skillMoves: 5,
      baselineOvr: 85,
      potential: 85,
      primaryPosition: 'ST',
      secondaryPositions: [],
      attributes: { pace: 55, shooting: 89, passing: 78, dribbling: 81, defending: 34, physical: 80 },
      playStyles: [
        { id: 'power-shot', level: 'Plus' },
        { id: 'power-header', level: 'Base' },
      ],
      clubId: 'real-club-47',
      wageWeekly: 135_000,
      contractYearsLeft: 1,
    },
    {
      slug: 'muller',
      firstName: 'Thomas',
      lastName: 'Müller',
      age: 30,
      nationality: 'Germany',
      heightCm: 185,
      weightKg: 76,
      preferredFoot: 'Right',
      weakFoot: 4,
      skillMoves: 3,
      baselineOvr: 87,
      potential: 87,
      primaryPosition: 'CAM',
      secondaryPositions: ['ST', 'RM'],
      attributes: { pace: 68, shooting: 84, passing: 83, dribbling: 80, defending: 56, physical: 71 },
      playStyles: [
        { id: 'first-touch', level: 'Plus' },
        { id: 'incisive-pass', level: 'Base' },
      ],
      clubId: 'real-club-21',
      wageWeekly: 210_000,
      contractYearsLeft: 3,
    },
    {
      slug: 'son',
      firstName: 'Heung-Min',
      lastName: 'Son',
      age: 28,
      nationality: 'South Korea',
      heightCm: 183,
      weightKg: 78,
      preferredFoot: 'Right',
      weakFoot: 5,
      skillMoves: 4,
      baselineOvr: 88,
      potential: 88,
      primaryPosition: 'LW',
      secondaryPositions: ['LM', 'ST'],
      attributes: { pace: 88, shooting: 87, passing: 80, dribbling: 86, defending: 43, physical: 69 },
      playStyles: [
        { id: 'finesse-shot', level: 'Plus' },
        { id: 'rapid', level: 'Base' },
      ],
      clubId: 'real-club-18',
      wageWeekly: 195_000,
      contractYearsLeft: 3,
    },
    {
      slug: 'chiellini',
      firstName: 'Giorgio',
      lastName: 'Chiellini',
      age: 35,
      nationality: 'Italy',
      heightCm: 187,
      weightKg: 85,
      preferredFoot: 'Left',
      weakFoot: 3,
      skillMoves: 2,
      baselineOvr: 87,
      potential: 87,
      primaryPosition: 'CB',
      secondaryPositions: [],
      attributes: { pace: 65, shooting: 46, passing: 58, dribbling: 60, defending: 90, physical: 80 },
      playStyles: [
        { id: 'bruiser', level: 'Plus' },
        { id: 'anticipate', level: 'Base' },
      ],
      clubId: 'real-club-45',
      wageWeekly: 130_000,
      contractYearsLeft: 1,
    },
    {
      slug: 'aguero',
      firstName: 'Sergio',
      lastName: 'Agüero',
      age: 32,
      nationality: 'Argentina',
      heightCm: 173,
      weightKg: 70,
      preferredFoot: 'Right',
      weakFoot: 4,
      skillMoves: 4,
      baselineOvr: 88,
      potential: 88,
      primaryPosition: 'ST',
      secondaryPositions: [],
      attributes: { pace: 78, shooting: 90, passing: 77, dribbling: 88, defending: 33, physical: 73 },
      playStyles: [
        { id: 'finesse-shot', level: 'Plus' },
        { id: 'first-touch', level: 'Base' },
      ],
      clubId: 'real-club-10',
      wageWeekly: 240_000,
      contractYearsLeft: 1,
    },
  ],
};

export const SEASON_20_OVERLAY: SeasonOverlayAdapter = {
  id: '20',
  reconciledPlayerIds: new Set<string>(),
  apply(clubs, players, leagues, rng) {
    applyHistoricalEraOverlay(CONFIG_2020_21, clubs, players, leagues, rng);
  },
};
