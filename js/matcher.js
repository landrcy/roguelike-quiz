/* Smart forgiving Name Matcher & Natural-Language Effect Evaluator for TBOI + STS2 */
window.QuizMatcher = (() => {
  const ROMAN_MAP = [
    [/\bviii\b/g, '8'], [/\bvii\b/g, '7'], [/\bvi\b/g, '6'], [/\biv\b/g, '4'],
    [/\biii\b/g, '3'], [/\bii\b/g, '2'], [/\bv\b/g, '5']
  ];

  function normalizeName(str) {
    if (!str) return '';
    let s = String(str)
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .trim();
    s = s.replace(/<3/g, 'less than three');
    s = s.replace(/\?\?\?/g, 'blue baby');
    s = s.replace(/&/g, ' and ');
    s = s.replace(/['’`]/g, '');
    s = s.replace(/[^a-z0-9]+/g, ' ').trim();
    for (const [rx, rep] of ROMAN_MAP) s = s.replace(rx, rep);
    s = s.replace(/\s+/g, ' ').trim();
    return s;
  }

  function stripArticle(s) {
    return s.replace(/^(the|a|an)\s+/, '').trim();
  }

  function levenshtein(a, b) {
    if (a === b) return 0;
    const m = a.length, n = b.length;
    if (!m) return n;
    if (!n) return m;
    if (Math.abs(m - n) > 4) return Math.abs(m - n);
    let prev = new Array(n + 1);
    let curr = new Array(n + 1);
    for (let j = 0; j <= n; j++) prev[j] = j;
    for (let i = 1; i <= m; i++) {
      curr[0] = i;
      const ca = a.charCodeAt(i - 1);
      for (let j = 1; j <= n; j++) {
        const cost = ca === b.charCodeAt(j - 1) ? 0 : 1;
        curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
      }
      [prev, curr] = [curr, prev];
    }
    return prev[n];
  }

  function matchName(guess, target, aliases = []) {
    const gRaw = normalizeName(guess);
    if (!gRaw) return { hit: false, exact: false };
    const gNoArt = stripArticle(gRaw);
    const gCompact = gNoArt.replace(/\s+/g, '');

    const candidates = [target, ...(aliases || [])].filter(Boolean);
    for (const cand of candidates) {
      const tRaw = normalizeName(cand);
      if (!tRaw) continue;
      const tNoArt = stripArticle(tRaw);
      const tCompact = tNoArt.replace(/\s+/g, '');

      // Exact normalized match (ignoring punctuation / leading "the")
      if (gRaw === tRaw || gNoArt === tNoArt || gCompact === tCompact) {
        return { hit: true, exact: true };
      }

      // Tolerate minor spelling mistakes proportional to word length
      const maxLen = Math.max(gCompact.length, tCompact.length);
      const dist = levenshtein(gCompact, tCompact);
      const allowed = maxLen >= 11 ? 2 : maxLen >= 5 ? 1 : 0;
      if (allowed > 0 && dist <= allowed) {
        return { hit: true, exact: false };
      }

      // Multi-word slight typo tolerance (same token count, each word within 1 edit)
      const gToks = gNoArt.split(' ');
      const tToks = tNoArt.split(' ');
      if (gToks.length > 1 && gToks.length === tToks.length) {
        let totalDist = 0;
        let allOk = true;
        for (let i = 0; i < gToks.length; i++) {
          const d = levenshtein(gToks[i], tToks[i]);
          const wMax = Math.max(gToks[i].length, tToks[i].length);
          if (d > (wMax >= 5 ? 1 : 0)) { allOk = false; break; }
          totalDist += d;
        }
        if (allOk && totalDist <= 2) {
          return { hit: true, exact: false };
        }
      }
    }
    return { hit: false, exact: false };
  }

  /* ---- Domain Concept Groups for Natural-English Effect Scoring ---- */
  const CONCEPT_GROUPS = [
    // Shared stats & combat
    ['damage', ['damage', 'dmg', 'attack', 'attacks', 'stronger', 'multiplier', 'harder', 'hit', 'hits', 'hurt', 'hurts', 'strike', 'strikes', 'kill', 'kills', 'slay', 'slays', 'destroy']],
    ['aoe', ['all enemies', 'every enemy', 'entire room', 'whole room', 'room wide', 'aoe', 'area', 'everyone', 'each enemy', 'all foes']],
    ['tears', ['tears', 'tear', 'fire rate', 'firerate', 'shoot faster', 'rate of fire', 'shooting speed', 'tears up', 'tears down', 'delay']],
    ['speed', ['speed', 'faster', 'slower', 'movement', 'move faster', 'spd', 'swift']],
    ['range', ['range', 'farther', 'further', 'distance']],
    ['shot_speed', ['shot speed', 'shotspeed', 'projectile speed', 'tear speed']],
    ['luck', ['luck', 'lucky', 'fortune']],
    ['all_stats', ['all stats', 'every stat', 'stats up', 'all up']],

    // Health & Defense
    ['hp_heal', ['hp', 'health', 'heal', 'heals', 'healing', 'restore', 'restores', 'full health', 'regen', 'regenerate', 'regain', 'max hp', 'heart', 'hearts', 'container', 'containers', 'red heart', 'soul heart', 'black heart', 'bone heart', 'eternal heart', 'rotten heart', 'lose hp', 'self damage']],
    ['block', ['block', 'armor', 'armour', 'defend', 'defense', 'metallicize', 'plated']],
    ['shield', ['shield', 'invincible', 'invincibility', 'invulnerable', 'mantle', 'immune', 'immunity', 'protect', 'protects', 'negate', 'negates', 'absorb', 'absorbs', 'intangible', 'buffer']],
    ['revive', ['revive', 'revives', 'extra life', 'respawn', 'respawns', 'resurrect', 'resurrects', 'comes back', 'upon death', 'when you die']],

    // Isaac Tear Modifiers & Abilities
    ['flight', ['flight', 'fly', 'flying', 'wings', 'hover', 'float', 'over pits', 'over rocks']],
    ['homing', ['homing', 'home', 'homes', 'chase', 'chases', 'seek', 'seeking', 'track', 'tracking', 'lock on']],
    ['piercing', ['piercing', 'pierce', 'pierces', 'through enemies', 'penetrate', 'penetrates']],
    ['spectral', ['spectral', 'through rocks', 'through walls', 'through obstacles', 'ghost tears']],
    ['laser', ['laser', 'lasers', 'beam', 'beams', 'brimstone', 'blood laser', 'technology', 'tech']],
    ['bomb', ['bomb', 'bombs', 'explode', 'explodes', 'explosion', 'explosions', 'explosive', 'blast', 'troll bomb', 'ipecac', 'detonate', 'kamikaze']],
    ['multi_shot', ['double', 'triple', 'quad', 'twice', 'two tears', 'three tears', 'four tears', 'extra tear', 'multiple', 'split', 'splits', 'burst', 'volley', 'spread', 'shotgun', 'barrage', 'cone']],
    ['bounce', ['boomerang', 'bounce', 'bounces', 'bouncing', 'ricochet', 'rubber', 'return', 'returns']],
    ['melee', ['knife', 'sword', 'melee', 'slash', 'swipe', 'throw', 'whip', 'bone', 'club', 'spear', 'scythe']],
    ['size', ['size', 'bigger', 'smaller', 'giant', 'tiny', 'shrink', 'shrinks', 'grow', 'grows', 'huge', 'massive', 'hitbox', 'stomp', 'crush']],
    ['familiar', ['familiar', 'follower', 'orbital', 'orbits', 'orbiting', 'companion', 'buddy', 'baby', 'follows', 'friend', 'turret', 'charmed', 'minion', 'minions', 'decoy']],
    ['insects', ['blue fly', 'blue flies', 'flies', 'spider', 'spiders', 'blue spider', 'locust', 'locusts', 'dip', 'dips', 'maggot', 'wisp', 'wisps', 'creep', 'poop']],
    ['reroll', ['reroll', 'rerolls', 're-roll', 'pedestal', 'dice', 'randomize', 'randomizes', 'random', 'swap', 'swaps']],
    ['teleport', ['teleport', 'teleports', 'warp', 'warps', 'exit', 'leave room', 'angel room', 'devil room', 'secret room', 'error room', 'boss room']],
    ['map', ['map', 'minimap', 'reveal', 'reveals', 'shows', 'secret', 'special rooms', 'compass', 'floor', 'location']],
    ['charge', ['charge', 'charges', 'battery', 'batteries', 'recharge', 'recharges', 'active item', 'active']],

    // Status Effects (Shared & Both Games)
    ['poison', ['poison', 'poisons', 'poisoned', 'toxic', 'venom']],
    ['burn', ['burn', 'burns', 'burning', 'fire', 'flame', 'flames', 'ignite', 'ignites']],
    ['freeze', ['freeze', 'freezes', 'frozen', 'ice', 'petrify', 'petrifies', 'slow', 'slows', 'slowdown', 'chill']],
    ['charm', ['charm', 'charms', 'charmed', 'friendly', 'ally', 'allies']],
    ['fear', ['fear', 'fears', 'feared', 'scare', 'scares', 'flee', 'terrify']],
    ['confuse', ['confuse', 'confuses', 'confused', 'confusion', 'dizzy']],
    ['bleed', ['bleed', 'bleeds', 'bleeding']],

    // Economy & Pickups
    ['money', ['coin', 'coins', 'penny', 'pennies', 'nickel', 'dime', 'money', 'cent', 'cents', 'dollar', 'gold', 'shop', 'merchant', 'buy', 'price', 'discount', 'cheap', 'cheaper', 'greed']],
    ['keys', ['key', 'keys', 'unlock', 'unlocks', 'door', 'doors', 'chest', 'chests', 'locked']],
    ['consumables', ['card', 'cards', 'pill', 'pills', 'rune', 'runes', 'tarot', 'trinket', 'trinkets', 'pickup', 'pickups', 'drop', 'drops', 'spawn', 'spawns', 'chest', 'chests', 'sack', 'potion', 'potions', 'relic', 'relics']],
    ['devil_angel', ['devil', 'angel', 'deal', 'deals', 'evil', 'faith', 'sacred', 'sin', 'curse', 'curses', 'cursed']],

    // Slay the Spire 2 Core Mechanics
    ['strength', ['strength', 'str']],
    ['dexterity', ['dexterity', 'dex']],
    ['vulnerable', ['vulnerable', 'vuln']],
    ['weak', ['weak', 'weaken', 'weakens', 'weakened']],
    ['frail', ['frail']],
    ['thorns', ['thorns', 'thorn']],
    ['vigor', ['vigor']],
    ['draw', ['draw', 'draws', 'drawing', 'hand', 'scry', 'search', 'put into hand', 'top of draw']],
    ['discard', ['discard', 'discards', 'discarded', 'sly']],
    ['exhaust', ['exhaust', 'exhausts', 'exhausted']],
    ['ethereal', ['ethereal']],
    ['innate', ['innate']],
    ['retain', ['retain', 'retains', 'retained']],
    ['unplayable', ['unplayable', 'cant be played', 'cannot be played']],
    ['energy', ['energy', 'mana', 'cost', 'costs', 'free', 'zero cost', '0 cost', 'less energy', 'cheaper']],
    ['shiv', ['shiv', 'shivs', 'inky shiv', 'blade']],
    ['orb', ['orb', 'orbs', 'channel', 'channels', 'evoke', 'evokes', 'lightning', 'frost', 'dark', 'plasma', 'focus', 'orb slot', 'slots']],
    ['doom_summon', ['doom', 'osty', 'summon', 'summons', 'reanimate', 'soul', 'souls', 'necro', 'minion']],
    ['forge_stars', ['forge', 'forges', 'sovereign', 'sovereign blade', 'star', 'stars']],
    ['upgrade', ['upgrade', 'upgrades', 'upgraded', 'smith', 'campfire', 'rest', 'rest site']],
    ['transform_copy', ['transform', 'transforms', 'remove', 'removes', 'duplicate', 'copy', 'copies', 'create', 'creates', 'add', 'adds', 'generate', 'generates', 'play twice', 'double play']],
    ['fatal', ['fatal', 'kill', 'kills', 'when an enemy dies', 'on kill']],
    ['timing', ['start of combat', 'end of combat', 'start of turn', 'end of turn', 'first turn', 'every turn', 'each turn', 'next turn', 'upon pickup', 'when picked up', 'on pickup', 'climb', 'boss', 'elite', 'event', 'room', 'floor', 'clear']]
  ];

  const STOPWORDS = new Set([
    'the', 'and', 'for', 'with', 'that', 'this', 'from', 'into', 'onto', 'your', 'you',
    'isaac', 'isaacs', 'gives', 'give', 'grants', 'grant', 'gain', 'gains', 'makes', 'make',
    'when', 'while', 'after', 'before', 'then', 'than', 'also', 'more', 'most', 'some',
    'have', 'has', 'had', 'are', 'was', 'were', 'will', 'can', 'may', 'but', 'not', 'its',
    'his', 'her', 'their', 'them', 'they', 'each', 'every', 'any', 'one', 'per', 'which',
    'about', 'upon', 'does', 'gets', 'get', 'let', 'lets', 'used', 'using', 'use', 'uses',
    'item', 'relic', 'card', 'effect', 'player', 'character', 'enemy', 'enemies', 'turn',
    'combat', 'room', 'current', 'instead', 'additional', 'extra', 'much', 'many', 'based',
    'percent', 'chance', 'time', 'times', 'until', 'during', 'through', 'over', 'under'
  ]);

  function stemWord(w) {
    if (w.length <= 3) return w;
    return w
      .replace(/ies$/, 'y')
      .replace(/ves$/, 'f')
      .replace(/(ing|ers|est|ies|ied|ed|es|s)$/, (m) => (w.length - m.length >= 3 ? '' : m));
  }

  function extractConcepts(text) {
    const norm = ' ' + normalizeName(text) + ' ';
    const found = new Set();
    for (const [concept, phrases] of CONCEPT_GROUPS) {
      for (const ph of phrases) {
        const cleanPh = normalizeName(ph);
        if (!cleanPh) continue;
        if (norm.includes(' ' + cleanPh + ' ')) {
          found.add(concept);
          break;
        }
      }
    }
    return found;
  }

  function extractStems(text) {
    const norm = normalizeName(text);
    const out = new Set();
    for (const tok of norm.split(' ')) {
      if (tok.length < 3 || STOPWORDS.has(tok)) continue;
      if (/^\d+$/.test(tok)) continue;
      out.add(stemWord(tok));
    }
    return out;
  }

  function extractNumbers(text) {
    const nums = String(text || '').match(/\b\d+(?:\.\d+)?\b/g) || [];
    return new Set(nums);
  }

  function scoreEffect(guess, referenceText, extraRef = '') {
    const cleanGuess = (guess || '').trim();
    if (cleanGuess.length < 2) {
      return { tier: 'miss', matched: [], score: 0 };
    }

    const fullRef = [referenceText || '', extraRef || ''].join(' ');
    const refConcepts = extractConcepts(fullRef);
    const guessConcepts = extractConcepts(cleanGuess);

    const refStems = extractStems(fullRef);
    const guessStems = extractStems(cleanGuess);

    const refNums = extractNumbers(fullRef);
    const guessNums = extractNumbers(cleanGuess);

    // Concept hits
    const matchedConcepts = [];
    for (const c of guessConcepts) {
      if (refConcepts.has(c)) matchedConcepts.push(c.replace(/_/g, ' '));
    }

    // Stem hits (allowing 1-char typo on longer words >= 5 chars)
    const matchedStems = [];
    for (const gs of guessStems) {
      if (refStems.has(gs)) {
        matchedStems.push(gs);
      } else if (gs.length >= 5) {
        for (const rs of refStems) {
          if (rs.length >= 5 && levenshtein(gs, rs) <= 1) {
            matchedStems.push(rs);
            break;
          }
        }
      }
    }

    // Numeric hits (e.g. "+1.5x", "99 keys", "8 vigor", "30 block")
    const matchedNums = [];
    for (const n of guessNums) {
      if (refNums.has(n)) matchedNums.push(n);
    }

    // Anti-spam precision guard: penalize massive keyword-salad dumps
    const guessWordsCount = normalizeName(cleanGuess).split(' ').filter(Boolean).length;
    const totalMatches = matchedConcepts.length + matchedStems.length + (matchedNums.length > 0 ? 0.5 : 0);
    if (guessWordsCount > 28 && totalMatches / guessWordsCount < 0.08) {
      return { tier: 'miss', matched: [], score: 0 };
    }

    const displayMatched = [...new Set([...matchedConcepts, ...matchedStems])].slice(0, 5);

    // Concept coverage ratio
    const conceptTotal = Math.max(1, refConcepts.size);
    const conceptRatio = matchedConcepts.length / conceptTotal;
    const stemTotal = Math.max(1, Math.min(refStems.size, 6));
    const stemRatio = matchedStems.length / stemTotal;

    // Determine fair tier:
    // Full credit if:
    //  - Matched >= 2 distinct concepts, OR
    //  - Matched >= 1 concept AND (>= 45% concept coverage OR >= 2 stem hits OR >= 1 stem + matching number), OR
    //  - Matched >= 2 meaningful stems directly from description (for niche flavor effects not in concept groups), OR
    //  - Short concise description (<= 2 concepts or <= 3 stems) and nailed >= 1 core concept/stem!
    const isShortRef = refConcepts.size <= 2 || refStems.size <= 3;

    if (
      matchedConcepts.length >= 2 ||
      (matchedConcepts.length >= 1 && (conceptRatio >= 0.45 || matchedStems.length >= 2 || (matchedStems.length >= 1 && matchedNums.length >= 1) || isShortRef)) ||
      (matchedStems.length >= 2 && stemRatio >= 0.35) ||
      (isShortRef && matchedStems.length >= 1)
    ) {
      return { tier: 'full', matched: displayMatched, score: 1 };
    }

    if (matchedConcepts.length >= 1 || matchedStems.length >= 1) {
      return { tier: 'partial', matched: displayMatched, score: 0.5 };
    }

    return { tier: 'miss', matched: [], score: 0 };
  }

  return { normalizeName, matchName, scoreEffect };
})();
