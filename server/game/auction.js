/**
 * IPL Mega Auction — ₹100 Cr purse, 11-player XI, max 4 overseas,
 * AI rival bidding, bid ladder, and Right-to-Match (RTM) cards.
 * Supports two variants: 'sixes' (chase 1111+ hidden sixes) and 'season' (16-0 simulation).
 */
import crypto from 'node:crypto';
import { PLAYERS } from '../data/index.js';

export const PURSE_LAKHS = 10000;
export const SQUAD_SIZE = 11;
export const MAX_OVERSEAS = 4;
export const MIN_BASE_LAKHS = 20;
export const TARGET_SIXES = 1111;
export const FRANCHISES = ['CSK', 'MI', 'RCB', 'KKR', 'DC', 'PBKS', 'RR', 'SRH', 'GT', 'LSG'];

export function nextPrice(price) {
  const step = price < 200 ? 20 : price < 500 ? 50 : price < 1000 ? 100 : 200;
  return Math.floor(price / step) * step + step;
}

export function bidLadder(startPrice, maxBid) {
  const ladder = [];
  for (let p = startPrice; p <= maxBid && ladder.length < 40; p = nextPrice(p)) {
    ladder.push(p);
  }
  return ladder;
}

function playerOvr(player) {
  const runScore = Math.min(10, (player.runs || 0) / 650);
  const wktScore = Math.min(10, (player.wickets || 0) / 18);
  const expScore = Math.min(4, (player.matches || 0) / 60);
  const titleScore = Math.min(3, (player.titles || 0) * 0.6);
  const capScore = player.captain ? 1 : 0;
  return Math.min(98, Math.max(70, Math.round(72 + runScore + wktScore + expScore + titleScore + capScore)));
}

function basePriceFor(ovr) {
  if (ovr >= 91) return 200;
  if (ovr >= 85) return 100;
  if (ovr >= 78) return 50;
  return 20;
}

function shuffle(list) {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = crypto.randomInt(0, i + 1);
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function buildLotPool() {
  const eligible = PLAYERS.filter((p) => (p.matches || 0) >= 15);
  const scored = eligible.map((p) => {
    const ovr = playerOvr(p);
    return {
      id: p.id,
      name: p.name,
      role: p.role,
      country: p.country,
      flag: p.flag,
      overseas: p.country !== 'India',
      team: p.currentTeam,
      teams: p.teams,
      matches: p.matches,
      runs: p.runs,
      wickets: p.wickets,
      sixes: p.sixes ?? 0,
      ovr,
      base: basePriceFor(ovr),
    };
  });

  const marquee = shuffle(scored.filter((p) => p.ovr >= 88)).slice(0, 14);
  const used = new Set(marquee.map((p) => p.id));
  const rest = shuffle(scored.filter((p) => !used.has(p.id))).slice(0, 42);
  return [...marquee, ...rest];
}

function buildRivals(userFranchise) {
  return FRANCHISES.filter((f) => f !== userFranchise).map((code) => ({
    code,
    purse: PURSE_LAKHS,
    count: 0,
    overseas: 0,
  }));
}

function lotCeiling(lot) {
  const starFactor = Math.max(1, lot.ovr - 70);
  const jitter = crypto.randomInt(85, 130) / 100;
  return Math.min(2600, Math.round(lot.base * (1.6 + starFactor * 0.25) * jitter));
}

function pickRivalBidder(run, minBid, excludeCode = null) {
  const lot = run.lot;
  if (!lot) return null;
  const eligible = run.rivals.filter((r) => {
    if (r.code === excludeCode) return false;
    if (r.count >= SQUAD_SIZE) return false;
    if (lot.overseas && r.overseas >= MAX_OVERSEAS) return false;
    const reserve = Math.max(0, SQUAD_SIZE - r.count - 1) * MIN_BASE_LAKHS;
    return r.purse - reserve >= minBid && lot.aiCeiling >= minBid;
  });
  if (!eligible.length) return null;
  return eligible[crypto.randomInt(0, eligible.length)];
}

function openNextLot(run) {
  if (run.squad.length >= SQUAD_SIZE || run.lotIndex >= run.pool.length) {
    return finalizeAuction(run);
  }
  const next = run.pool[run.lotIndex];
  run.lotIndex += 1;
  run.lot = {
    ...next,
    price: next.base,
    holder: null, // null | 'you' | rivalCode
    aiCeiling: lotCeiling(next),
  };
  return run.lot;
}

export function maxBidFor(run) {
  const remainingAfterThis = Math.max(0, SQUAD_SIZE - run.squad.length - 1);
  return Math.max(0, run.purse - remainingAfterThis * MIN_BASE_LAKHS);
}

export function isLotBlocked(run) {
  if (!run.lot) return null;
  const overseasCount = run.squad.filter((p) => p.overseas).length;
  if (run.lot.overseas && overseasCount >= MAX_OVERSEAS) return 'Overseas limit (4/4) reached';
  const minRequired = run.lot.holder === null ? run.lot.base : nextPrice(run.lot.price);
  if (minRequired > maxBidFor(run)) return 'Reserve purse needed for remaining slots';
  return null;
}

function awardLot(run, winner, price) {
  const lot = run.lot;
  run.last = {
    playerId: lot.id,
    name: lot.name,
    winner,
    price,
    sixes: lot.sixes,
    ovr: lot.ovr,
  };
  if (winner === 'you') {
    run.purse -= price;
    run.squad.push({ ...lot, paid: price });
    run.totalSixes = run.squad.reduce((sum, p) => sum + p.sixes, 0);
  } else if (winner) {
    const rival = run.rivals.find((r) => r.code === winner);
    if (rival) {
      rival.purse -= price;
      rival.count += 1;
      if (lot.overseas) rival.overseas += 1;
    }
  }
  run.lot = null;
  openNextLot(run);
}

function finalizeAuction(run) {
  run.lot = null;
  run.finished = true;
  run.totalSixes = run.squad.reduce((sum, p) => sum + p.sixes, 0);
  if (run.variant === 'season') {
    const avgOvr = run.squad.length
      ? Math.round(run.squad.reduce((sum, p) => sum + p.ovr + (p.teams.includes(run.franchise) ? 2 : 0), 0) / run.squad.length)
      : 70;
    const winProb = Math.min(0.88, Math.max(0.42, (avgOvr - 73) / 25));
    let wins = 0;
    for (let i = 0; i < 14; i += 1) {
      if (crypto.randomInt(0, 1000) / 1000 < winProb) wins += 1;
    }
    const qualified = wins >= 8;
    const wonFinal = qualified && crypto.randomInt(0, 1000) / 1000 < winProb && crypto.randomInt(0, 1000) / 1000 < winProb;
    run.season = { avgOvr, wins, losses: 14 - wins, qualified, wonFinal };
    run.won = wonFinal;
  } else {
    run.won = run.totalSixes >= TARGET_SIXES;
  }
  return run;
}

export function newAuctionRun({ variant = 'sixes', franchise = 'CSK' } = {}) {
  const chosenFranchise = FRANCHISES.includes(franchise) ? franchise : 'CSK';
  const chosenVariant = variant === 'season' ? 'season' : 'sixes';
  const run = {
    variant: chosenVariant,
    franchise: chosenFranchise,
    purse: PURSE_LAKHS,
    rtmLeft: 1,
    squad: [],
    rivals: buildRivals(chosenFranchise),
    pool: buildLotPool(),
    lotIndex: 0,
    lot: null,
    last: null,
    rtm: null,
    totalSixes: 0,
    season: null,
    finished: false,
    won: false,
  };
  openNextLot(run);
  return run;
}

export function bidAuction(run, maxAmount = null) {
  if (run.finished) return { error: 'Auction is already finished.' };
  if (run.rtm) return { error: 'Resolve the pending RTM decision first.' };
  if (!run.lot) return { error: 'No active player on the block.' };

  const blocked = isLotBlocked(run);
  if (blocked) return { error: blocked };

  const minBid = run.lot.holder === null ? run.lot.base : nextPrice(run.lot.price);
  const cap = Math.min(maxBidFor(run), maxAmount && maxAmount >= minBid ? maxAmount : minBid);

  let currentBid = minBid;
  run.lot.price = currentBid;
  run.lot.holder = 'you';

  // Simulate rival counter-bidding up to AI ceiling or user's maxAmount
  while (true) {
    const rivalNext = nextPrice(currentBid);
    const rival = pickRivalBidder(run, rivalNext, null);
    if (!rival) {
      // No rival wants to outbid -> user wins immediately if using bidUpTo or keep active
      if (maxAmount !== null) {
        awardLot(run, 'you', currentBid);
        return { soldTo: 'you', price: currentBid };
      }
      return { holder: 'you', price: currentBid };
    }

    // Rival counter-bids
    currentBid = rivalNext;
    run.lot.price = currentBid;
    run.lot.holder = rival.code;

    const userNext = nextPrice(currentBid);
    if (maxAmount !== null && userNext <= cap) {
      currentBid = userNext;
      run.lot.price = currentBid;
      run.lot.holder = 'you';
      continue;
    }
    return { holder: rival.code, price: currentBid };
  }
}

export function passAuction(run) {
  if (run.finished) return { error: 'Auction is already finished.' };
  if (run.rtm) return { error: 'Resolve the pending RTM decision first.' };
  if (!run.lot) return { error: 'No active lot.' };

  if (run.lot.holder === 'you') {
    awardLot(run, 'you', run.lot.price);
    return { soldTo: 'you' };
  }

  let winner = run.lot.holder;
  let finalPrice = run.lot.price;
  if (!winner) {
    const rival = pickRivalBidder(run, run.lot.base, null);
    if (rival) {
      winner = rival.code;
      finalPrice = run.lot.base;
    }
  }

  // Offer RTM if a rival won a player who played for user's franchise
  const overseasCount = run.squad.filter((p) => p.overseas).length;
  const canRtm =
    winner &&
    run.rtmLeft > 0 &&
    run.lot.teams.includes(run.franchise) &&
    (!run.lot.overseas || overseasCount < MAX_OVERSEAS) &&
    finalPrice <= maxBidFor(run);

  if (canRtm) {
    run.rtm = { winner, price: finalPrice, playerName: run.lot.name };
    return { rtm: run.rtm };
  }

  awardLot(run, winner, finalPrice);
  return { soldTo: winner };
}

export function resolveRtm(run, accept = true) {
  if (!run.rtm) return { error: 'No RTM offer pending.' };
  const { winner, price } = run.rtm;
  run.rtm = null;
  if (accept) {
    run.rtmLeft -= 1;
    awardLot(run, 'you', price);
    return { soldTo: 'you', rtm: true };
  }
  awardLot(run, winner, price);
  return { soldTo: winner, rtm: false };
}

export function auctionPayload(run) {
  const hideSixes = run.variant === 'sixes' && !run.finished;
  const sanitize = (p) => {
    if (!p) return null;
    const { aiCeiling: _c, sixes, ...rest } = p;
    return hideSixes ? rest : { ...rest, sixes };
  };
  const nextBid = run.lot ? (run.lot.holder === null ? run.lot.base : nextPrice(run.lot.price)) : 0;
  const maxBid = maxBidFor(run);
  return {
    variant: run.variant,
    franchise: run.franchise,
    purse: run.purse,
    maxBid,
    rtmLeft: run.rtmLeft,
    overseasCount: run.squad.filter((p) => p.overseas).length,
    maxOverseas: MAX_OVERSEAS,
    squadSize: SQUAD_SIZE,
    targetSixes: TARGET_SIXES,
    lotNumber: run.lotIndex,
    totalLots: run.pool.length,
    squad: run.squad.map((p) => ({
      ...p,
      sixes: p.sixes, // bought players always reveal their sixes
    })),
    lot: sanitize(run.lot),
    nextBid,
    bidLadder: run.lot ? bidLadder(nextBid, maxBid) : [],
    blocked: isLotBlocked(run),
    rivals: run.rivals,
    last: run.last,
    rtm: run.rtm,
    totalSixes: run.totalSixes,
    season: run.season,
    finished: run.finished,
    won: run.won,
  };
}
