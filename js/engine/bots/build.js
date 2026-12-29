// Боты: владычество
function botBuild(pi) {
  const lv = botLv(pi),
    st = botStyle(),
    p = P(pi);
  let guard = 0;
  if (askSavesCoins(pi)) return; // союзник попросил копить монеты
  while (decUsed(pi) < decreeLimit(pi) && p.coins > 0 && guard++ < 20) {
    const c = [];
    const own = [];
    for (let t = 0; t < N; t++) if (G.owner[t] === pi) own.push(t);
    const foc = teamFocus(pi),
      fk = foc == null ? 0 : Math.min(2.5, 0.8 + stall() * 0.35 + (enemiesOf(pi).length <= 1 ? 0.6 : 0));
    for (const t of own) {
      const u = G.units[t],
        th0 = threat(t, pi),
        w = hasWalls(t),
        front = [...ADJ[t]].some(n => G.owner[n] >= 0 && !allied(pi, G.owner[n]));
      const nf = foc != null && (t === foc || [...ADJ[t]].includes(foc)),
        th = th0 + (nf ? fk * 0.6 : 0);
      if (nf && !canRecruitAt(t) && !G.bld[t].barracks && bldCount(pi, 'barracks') < BLD_LIM.barracks)
        c.push([t, 'barracks', 1.2 + fk]);
      if (
        nf &&
        hasWalls(foc) &&
        u.length < CAP &&
        canRecruitAt(t) &&
        count(pi, 'о') < UNIT['о'].lim &&
        !u.includes('о')
      )
        c.push([t, 'о', 1.0 + fk]);
      if (canRecruitAt(t)) {
        if (u.length < CAP)
          c.push([
            t,
            'п',
            1.1 + th * 1.5 + (front ? 0.4 : 0) - (lv.v2 && count(pi, 'п') >= UNIT['п'].lim - 2 ? 0.6 : 0)
          ]);
        const eW = [...ADJ[t]].some(n => G.owner[n] >= 0 && G.owner[n] !== pi && hasWalls(n));
        if (u.length < CAP && eW && (lv.learn || stall() > 1) && count(pi, 'о') < (stall() > 1 ? 3 : 2))
          c.push([t, 'о', 1.3 * st.aggr + Math.min(1, stall() * 0.2)]);
        if (u.includes('п'))
          c.push([t, 'up_к', 1.2 + th + (front ? 0.3 : 0) + (lv.v2 && p.coins >= 4 ? 0.4 : 0)]);
        if (u.includes('к') && count(pi, 'э') < 1) c.push([t, 'up_э', 1.25 + th]);
      }
      if (!w && !G.bld[t].mine && bldCount(pi, 'mine') < BLD_LIM.mine)
        c.push([t, 'mine', (G.round <= 8 ? 1.6 : 0.9) - th * 0.8]);
      if (
        !w &&
        !G.bld[t].barracks &&
        bldCount(pi, 'barracks') < BLD_LIM.barracks &&
        u.length &&
        (front || lv.learn === 0)
      )
        c.push([t, 'barracks', 0.8 + (front ? 0.3 : 0)]);
      if (!CASTLE.has(t) && !hasFort(pi) && p.coins >= 3 && u.length && (front || th > 0.3))
        c.push([t, 'fort', 1.5 + th]);
    }
    const sc = c.map(([t, w, v]) => ({ t, w, v: v + botNoise(pi) * 0.6 })).sort((a, b) => b.v - a.v);
    let done = false;
    for (const x of sc) {
      if (x.v < 0.4) break;
      if (COST[x.w === 'up_к' || x.w === 'up_э' ? 'up' : x.w] > p.coins) continue;
      if (!botCmd('buyAt', x.t, x.w, pi)) {
        done = true;
        break;
      }
    }
    if (!done) break;
  }
  botCmd('buildDone', pi);
}

// ---------- один шаг бота ----------
