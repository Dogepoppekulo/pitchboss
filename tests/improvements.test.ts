import { describe, expect, it } from 'vitest';
import { FREE_AGENT_CLUB_ID } from '../src/core-domain/types';
import { parseImportedCareerJson } from '../src/data-loader/persistence';
import { parseNaturalScoutQuery } from '../src/ui/utils/natural-scout-parser';

describe('Multi-Repo Audit Improvements', () => {
  const nationalities = ['Italy', 'Spain', 'France', 'Germany', 'Brazil', 'Argentina', 'England'];

  it('parses Italian and English natural-language scout queries accurately', () => {
    const res1 = parseNaturalScoutQuery('mediano U23 italiano 75+', nationalities);
    expect(res1.patch.posFilter).toBe('CDM');
    expect(res1.patch.minAge).toBe(15);
    expect(res1.patch.maxAge).toBe(23);
    expect(res1.patch.nationalityFilter).toBe('Italy');
    expect(res1.patch.minOvr).toBe(75);
    expect(res1.summaryTags.length).toBeGreaterThanOrEqual(4);

    const res2 = parseNaturalScoutQuery('attaccante svincolato 18-24 ovr 78', nationalities);
    expect(res2.patch.posFilter).toBe('ST');
    expect(res2.patch.countryFilter).toBe(FREE_AGENT_CLUB_ID);
    expect(res2.patch.minAge).toBe(18);
    expect(res2.patch.maxAge).toBe(24);
    expect(res2.patch.minOvr).toBe(78);

    const res3 = parseNaturalScoutQuery('difensore centrale spagnolo Zubimendi', nationalities);
    expect(res3.patch.posFilter).toBe('CB');
    expect(res3.patch.nationalityFilter).toBe('Spain');
    expect(res3.patch.lastNameQuery).toBe('zubimendi');
  });

  it('validates imported career save JSON and rejects malformed payloads', () => {
    const invalidJson = parseImportedCareerJson('{bad json');
    expect(invalidJson.ok).toBe(false);

    const missingFields = parseImportedCareerJson(JSON.stringify({ userClubId: 'c1', clubs: {} }));
    expect(missingFields.ok).toBe(false);

    const validPayload = parseImportedCareerJson(
      JSON.stringify({
        userClubId: 'club-1',
        clubs: { 'club-1': { id: 'club-1', name: 'Test FC' } },
        leagues: [],
        players: {},
        fixtures: [],
        currentDate: '2026-07-01',
      })
    );
    expect(validPayload.ok).toBe(true);
    expect(validPayload.state?.userClubId).toBe('club-1');
  });
});
