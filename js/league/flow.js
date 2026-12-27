// 整季流程控制（供 UI 與自動模擬使用）
import { newLeague, advanceTo, news, standings, passDays, rngOf, simGame, nextAny } from './league.js';
import { startDraft, autoDraft, finishDraft } from './draft.js';
import { startPost, simPost } from './post.js';
import { computeAwards } from './awards.js';
import { archive, retirePhase, contractPhase, finishContracts, aiCamps, newSeason } from './offseason.js';
import { TEAMS } from '../data.js';

export function closeFirstHalf(L) {
  const c = standings(L, 0)[0]; L.champH = [c.t];
  news(L, `${TEAMS[c.t].full}以 ${c.w} 勝 ${c.l} 敗拿下上半季冠軍！`, { big: 1, t: c.t });
  L.phase = 'draft'; passDays(L, Math.max(L.day + 1, 94)); startDraft(L);
}
export function toSecondHalf(L) { const u = finishDraft(L); L.phase = 'h2'; return u; }
export function closeSecondHalf(L) {
  const c = standings(L, 1)[0];
  news(L, `${TEAMS[c.t].full}以 ${c.w} 勝 ${c.l} 敗拿下下半季冠軍！`, { big: 1, t: c.t });
  L.phase = 'post'; startPost(L);
}
export function toAwards(L) { computeAwards(L); archive(L); L.phase = 'awards'; }
export function toRetire(L) { retirePhase(L); L.phase = 'retire'; }
export function toContract(L) { contractPhase(L); L.phase = 'contract'; }
export function toCamp(L) { finishContracts(L); L.phase = 'camp'; }
export function toNewSeason(L) { aiCamps(L); newSeason(L); }

// 全自動跑完一季（建立聯盟歷史用）
export function autoSeason(L) {
  L.quiet = 1;
  if (L.phase === 'h1') { advanceTo(L, { untilHalf: true }); closeFirstHalf(L); }
  if (L.phase === 'draft') { autoDraft(L); toSecondHalf(L); }
  if (L.phase === 'h2') { advanceTo(L); closeSecondHalf(L); }
  if (L.phase === 'post') { simPost(L); toAwards(L); }
  if (L.phase === 'awards') toRetire(L);
  if (L.phase === 'retire') toContract(L);
  if (L.phase === 'contract') toCamp(L);
  if (L.phase === 'camp') toNewSeason(L);
  L.quiet = 0;
}
export { newLeague, rngOf, simGame, nextAny };
