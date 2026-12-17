import {
  RECONCILED_2026_27_PLAYER_IDS,
  reconcileSeason202627Squads,
} from '../season-2026-27-reconciler';
import { SeasonOverlayAdapter } from '../world-integrity-pipeline';

export const SEASON_26_27_OVERLAY: SeasonOverlayAdapter = {
  id: '26-27',
  reconciledPlayerIds: RECONCILED_2026_27_PLAYER_IDS,
  apply(clubs, players, leagues, rng) {
    reconcileSeason202627Squads(clubs, players, leagues, rng);
  },
};
