#!/usr/bin/env node
// fetch_flyers_forwards.js
// Fetches Flyers forwards data from 5 NHL API endpoints and writes normalized JSON.

import { writeFile, mkdir } from 'fs/promises';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const OUTPUT_PATH = join(__dirname, '..', 'output', 'flyers_forwards_2025_26.json');

const ROSTER_URL = 'https://api-web.nhle.com/v1/roster/PHI/current';
const CLUB_STATS_URL = 'https://api-web.nhle.com/v1/club-stats/PHI/20252026/2';
const SUMMARY_URL = 'https://api.nhle.com/stats/rest/en/skater/summary?isAggregate=false&isGame=false&start=0&limit=200&sort=points&dir=DESC&cayenneExp=seasonId=20252026%20and%20gameTypeId=2%20and%20teamAbbrevs=%22PHI%22';
const REALTIME_URL = 'https://api.nhle.com/stats/rest/en/skater/realtime?isAggregate=false&isGame=false&start=0&limit=200&sort=hits&dir=DESC&cayenneExp=seasonId=20252026%20and%20gameTypeId=2%20and%20teamAbbrevs=%22PHI%22';
const FACEOFF_URL = 'https://api.nhle.com/stats/rest/en/skater/faceoffwins?isAggregate=false&isGame=false&start=0&limit=200&sort=faceoffWinPct&dir=DESC&cayenneExp=seasonId=20252026%20and%20gameTypeId=2%20and%20teamAbbrevs=%22PHI%22';

async function fetchJson(url) {
  console.log(`Fetching: ${url}`);
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  return res.json();
}

function buildRoleTags(p) {
  const tags = [];
  if (p.ppGoals >= 5 || p.ppGoalShare >= 0.30) tags.push('pp_specialist');
  if (p.evGoals >= 15) tags.push('ev_scorer');
  if (p.shGoals >= 1) tags.push('pk_threat');
  if (p.position === 'C' && p.faceoffWinPct >= 0.52) tags.push('faceoff_center');
  if (p.hits >= 100) tags.push('physical_forward');
  if (p.shots >= 150) tags.push('shot_volume');
  if (p.position === 'C' && p.faceoffWinPct >= 0.50 && p.evPoints >= 20) tags.push('two_way_center');
  if (p.points >= 50 && p.evGoals >= 15) tags.push('top_line_driver');
  if (p.gamesPlayed >= 20 && p.points < 20) tags.push('depth_forward');
  if (p.gamesPlayed < 20) tags.push('small_sample');
  return tags;
}

async function main() {
  const [roster, , summary, realtime, faceoffs] = await Promise.all([
    fetchJson(ROSTER_URL),
    fetchJson(CLUB_STATS_URL),
    fetchJson(SUMMARY_URL),
    fetchJson(REALTIME_URL),
    fetchJson(FACEOFF_URL),
  ]);

  const forwards = roster.forwards.map(p => ({
    playerId: p.id,
    firstName: p.firstName.default,
    lastName: p.lastName.default,
    name: `${p.firstName.default} ${p.lastName.default}`,
    position: p.positionCode,
    shoots: p.shootsCatches,
    sweaterNumber: p.sweaterNumber ?? null,
    // defaults — overwritten by stat endpoints
    gamesPlayed: 0, goals: 0, assists: 0, points: 0,
    evGoals: 0, evPoints: 0, ppGoals: 0, ppPoints: 0,
    shGoals: 0, shPoints: 0, shots: 0, shootingPct: 0,
    timeOnIcePerGame: 0, faceoffWinPct: 0,
    hits: 0, blockedShots: 0, takeaways: 0, giveaways: 0, totalShotAttempts: 0,
    offensiveZoneFaceoffWins: 0, offensiveZoneFaceoffLosses: 0, offensiveZoneFaceoffs: 0,
    defensiveZoneFaceoffWins: 0, defensiveZoneFaceoffLosses: 0, defensiveZoneFaceoffs: 0,
    neutralZoneFaceoffWins: 0, neutralZoneFaceoffLosses: 0, neutralZoneFaceoffs: 0,
    evFaceoffsWon: 0, evFaceoffsLost: 0,
    ppFaceoffsWon: 0, ppFaceoffsLost: 0,
    shFaceoffsWon: 0, shFaceoffsLost: 0,
  }));

  const byId = new Map(forwards.map(p => [p.playerId, p]));

  for (const row of summary.data) {
    const p = byId.get(row.playerId);
    if (!p) continue;
    Object.assign(p, {
      gamesPlayed: row.gamesPlayed ?? 0,
      goals: row.goals ?? 0,
      assists: row.assists ?? 0,
      points: row.points ?? 0,
      evGoals: row.evGoals ?? 0,
      evPoints: row.evPoints ?? 0,
      ppGoals: row.ppGoals ?? 0,
      ppPoints: row.ppPoints ?? 0,
      shGoals: row.shGoals ?? 0,
      shPoints: row.shPoints ?? 0,
      shots: row.shots ?? 0,
      shootingPct: row.shootingPct ?? 0,
      timeOnIcePerGame: row.timeOnIcePerGame ?? 0,
      faceoffWinPct: row.faceoffWinPct ?? 0,
    });
  }

  for (const row of realtime.data) {
    const p = byId.get(row.playerId);
    if (!p) continue;
    Object.assign(p, {
      hits: row.hits ?? 0,
      blockedShots: row.blockedShots ?? 0,
      takeaways: row.takeaways ?? 0,
      giveaways: row.giveaways ?? 0,
      totalShotAttempts: row.totalShotAttempts ?? 0,
    });
  }

  for (const row of faceoffs.data) {
    const p = byId.get(row.playerId);
    if (!p) continue;
    Object.assign(p, {
      offensiveZoneFaceoffWins: row.offensiveZoneFaceoffWins ?? 0,
      offensiveZoneFaceoffLosses: row.offensiveZoneFaceoffLosses ?? 0,
      offensiveZoneFaceoffs: row.offensiveZoneFaceoffs ?? 0,
      defensiveZoneFaceoffWins: row.defensiveZoneFaceoffWins ?? 0,
      defensiveZoneFaceoffLosses: row.defensiveZoneFaceoffLosses ?? 0,
      defensiveZoneFaceoffs: row.defensiveZoneFaceoffs ?? 0,
      neutralZoneFaceoffWins: row.neutralZoneFaceoffWins ?? 0,
      neutralZoneFaceoffLosses: row.neutralZoneFaceoffLosses ?? 0,
      neutralZoneFaceoffs: row.neutralZoneFaceoffs ?? 0,
      evFaceoffsWon: row.evFaceoffsWon ?? 0,
      evFaceoffsLost: row.evFaceoffsLost ?? 0,
      ppFaceoffsWon: row.ppFaceoffsWon ?? 0,
      ppFaceoffsLost: row.ppFaceoffsLost ?? 0,
      shFaceoffsWon: row.shFaceoffsWon ?? 0,
      shFaceoffsLost: row.shFaceoffsLost ?? 0,
    });
  }

  // Derived fields + role tags
  for (const p of byId.values()) {
    p.toiPerGameMinutes = p.timeOnIcePerGame ? +(p.timeOnIcePerGame / 60).toFixed(2) : 0;
    p.shotsPerGame = p.gamesPlayed ? +(p.shots / p.gamesPlayed).toFixed(2) : 0;
    p.ppGoalShare = p.goals ? +(p.ppGoals / p.goals).toFixed(3) : 0;
    p.evGoalShare = p.goals ? +(p.evGoals / p.goals).toFixed(3) : 0;
    p.shGoalShare = p.goals ? +(p.shGoals / p.goals).toFixed(3) : 0;
    p.ozFaceoffWinPct = p.offensiveZoneFaceoffs ? +(p.offensiveZoneFaceoffWins / p.offensiveZoneFaceoffs).toFixed(3) : 0;
    p.dzFaceoffWinPct = p.defensiveZoneFaceoffs ? +(p.defensiveZoneFaceoffWins / p.defensiveZoneFaceoffs).toFixed(3) : 0;
    p.nzFaceoffWinPct = p.neutralZoneFaceoffs ? +(p.neutralZoneFaceoffWins / p.neutralZoneFaceoffs).toFixed(3) : 0;
    p.roleTags = buildRoleTags(p);
  }

  // Sort by points DESC, then goals DESC
  const result = [...byId.values()].sort((a, b) =>
    b.points - a.points || b.goals - a.goals
  );

  await mkdir(dirname(OUTPUT_PATH), { recursive: true });
  await writeFile(OUTPUT_PATH, JSON.stringify(result, null, 2));
  console.log(`\nWrote ${result.length} forwards to: ${OUTPUT_PATH}`);
  console.log('Top 5 by points:');
  result.slice(0, 5).forEach(p =>
    console.log(`  ${p.sweaterNumber} ${p.name} (${p.position}) — ${p.points} pts, tags: [${p.roleTags.join(', ')}]`)
  );
}

main().catch(err => { console.error(err); process.exit(1); });
