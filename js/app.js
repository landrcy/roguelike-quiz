/* Spire & Basement — Binding of Isaac & Slay the Spire 2 Real-Asset Quiz */
(() => {
  'use strict';

  const { matchName, scoreEffect, normalizeName } = window.QuizMatcher;
  const AudioFX = window.QuizAudio;

  /* ---------------- Constants & Mode Definitions ---------------- */
  const BOSS_BUCKETS = [
    { id: 'ch1', label: 'Ch. 1 · Basement / Cellar', matches: ['Chapter 1'] },
    { id: 'ch2', label: 'Ch. 2 · Caves / Catacombs', matches: ['Chapter 2'] },
    { id: 'ch3', label: 'Ch. 3 · Depths / Necropolis', matches: ['Chapter 3'] },
    { id: 'ch4', label: 'Ch. 4 · Womb / Utero', matches: ['Chapter 4'] },
    { id: 'alt', label: 'Alt Path · Downpour–Corpse', matches: ['Chapter 1.5', 'Chapter 2.5', 'Chapter 3.5', 'Corpse'] },
    { id: 'ch56', label: 'Ch. 5–6 · Cathedral / Sheol / Chest / Dark Room', matches: ['Chapter 5', 'Chapter 6'] },
    { id: 'end', label: 'Endgame · Blue Womb / Void / Home / Greed', matches: ['???', 'The Void', 'Home', 'Greed Mode'] }
  ];

  const STS2_RARITIES = ['Starter', 'Common', 'Uncommon', 'Rare', 'Shop', 'Event', 'Ancient'];

  const STS2_COLOR_LABELS = {
    ironclad: 'Ironclad',
    silent: 'Silent',
    defect: 'Defect',
    necrobinder: 'Necrobinder',
    regent: 'Regent',
    colorless: 'Colorless',
    curse: 'Curse',
    status: 'Status',
    event: 'Event',
    quest: 'Quest',
    token: 'Token',
    shared: 'Shared'
  };

  const PLAYABLE_CARD_COLORS = new Set(['ironclad', 'silent', 'defect', 'necrobinder', 'regent', 'colorless']);

  const VALID_FRAME_COLORS = new Set(['ironclad', 'silent', 'defect', 'necrobinder', 'regent', 'colorless', 'curse', 'quest']);
  const VALID_RARITY_FRAMES = new Set(['common', 'uncommon', 'rare', 'ancient', 'curse', 'event', 'quest', 'status']);

  /* ---------------- App State ---------------- */
  const DATA = {
    isaacItems: [],
    isaacBosses: [],
    sts2Relics: [],
    sts2Cards: []
  };

  const state = {
    game: 'isaac',          // 'isaac' | 'sts2'
    mode: 'isaac-items',    // 'isaac-items' | 'isaac-bosses' | 'sts2-relics' | 'sts2-cards'
    filter: 'all',          // mode-specific filter key
    session: 'run10',       // 'run10' | 'endless'
    assist: false,          // live autocomplete dropdown
    hideItemKind: false,    // Isaac Items extra toggle
    showCardCost: true,     // STS2 Cards extra toggle
    includeAncients: true,  // STS2 Relics extra toggle

    // Active run state
    deck: [],
    roundIndex: 0,
    totalRounds: 10,
    score: 0,
    streak: 0,
    correctCount: 0,
    answeredCount: 0,
    bonusHits: 0,
    history: [],

    // Active question state
    current: null,
    subPrompt: null,        // For STS2 Relics: 'picture' | 'effect'
    hintUsed: false,
    revealed: false,
    selectedChip: null,
    acIndex: -1,
    activeAcTarget: null,   // 'primary' | 'bonus'

    // Codex state
    codexTab: 'isaac-items',
    codexQuery: ''
  };

  try {
    state.assist = localStorage.getItem('rq_assist') === '1';
  } catch {}

  /* ---------------- DOM References ---------------- */
  const $ = (id) => document.getElementById(id);
  const dom = {
    html: document.documentElement,
    brandBtn: $('brandBtn'),
    tabIsaac: $('tabIsaac'),
    tabSts2: $('tabSts2'),
    hudScore: $('hudScore'),
    hudStreak: $('hudStreak'),
    btnCompendium: $('btnCompendium'),
    btnSound: $('btnSound'),
    iconSoundOn: $('iconSoundOn'),
    iconSoundOff: $('iconSoundOff'),
    modeButtons: $('modeButtons'),
    filterBar: $('filterBar'),
    sessRun10: $('sessRun10'),
    sessEndless: $('sessEndless'),
    btnAssist: $('btnAssist'),
    loadingCard: $('loadingCard'),
    loadingSub: $('loadingSub'),
    quizStage: $('quizStage'),
    summaryCard: $('summaryCard'),
    roundBadge: $('roundBadge'),
    poolMeta: $('poolMeta'),
    specimenViewport: $('specimenViewport'),
    hintStrip: $('hintStrip'),
    btnHint: $('btnHint'),
    btnHintText: $('btnHintText'),
    btnExtraToggle: $('btnExtraToggle'),
    btnSkip: $('btnSkip'),
    promptKicker: $('promptKicker'),
    promptHeading: $('promptHeading'),
    promptInstructions: $('promptInstructions'),
    answerForm: $('answerForm'),
    primaryFieldBlock: $('primaryFieldBlock'),
    primaryLabel: $('primaryLabel'),
    primaryPts: $('primaryPts'),
    primaryInput: $('primaryInput'),
    primaryAcList: $('primaryAcList'),
    bonusTextBlock: $('bonusTextBlock'),
    bonusLabel: $('bonusLabel'),
    bonusPts: $('bonusPts'),
    bonusInput: $('bonusInput'),
    bonusAcList: $('bonusAcList'),
    bonusChipsBlock: $('bonusChipsBlock'),
    bonusChipsLabel: $('bonusChipsLabel'),
    bonusChipsPts: $('bonusChipsPts'),
    bonusChipsGrid: $('bonusChipsGrid'),
    btnSubmit: $('btnSubmit'),
    revealCard: $('revealCard'),
    revealVerdict: $('revealVerdict'),
    revealBreakdown: $('revealBreakdown'),
    revealFacts: $('revealFacts'),
    btnNext: $('btnNext'),
    btnNextText: $('btnNextText'),
    statAcc: $('statAcc'),
    statBonus: $('statBonus'),
    statBest: $('statBest'),
    summaryGrade: $('summaryGrade'),
    summaryMode: $('summaryMode'),
    summaryTitle: $('summaryTitle'),
    summarySub: $('summarySub'),
    summaryMetrics: $('summaryMetrics'),
    summaryList: $('summaryList'),
    btnPlayAgain: $('btnPlayAgain'),
    btnSwitchEndless: $('btnSwitchEndless'),
    codexModal: $('codexModal'),
    btnCloseCodex: $('btnCloseCodex'),
    codexCount: $('codexCount'),
    codexTabs: $('codexTabs'),
    codexSearch: $('codexSearch'),
    codexGrid: $('codexGrid')
  };

  /* ---------------- Utilities ---------------- */
  function escHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function shuffle(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  function formatStsRich(richText, redactName = null) {
    if (!richText) return '';
    let s = String(richText);
    if (redactName) {
      const esc = redactName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      s = s.replace(new RegExp(esc, 'gi'), '[this relic]');
    }
    s = escHtml(s);
    s = s.replace(/\[energy:(\d+)\]/g, '<span class="sts-gold">$1 Energy</span>');
    s = s.replace(/\[star:(\d+)\]/g, (_, n) => `<span class="sts-gold">${n} Star${n === '1' ? '' : 's'}</span>`);
    s = s.replace(/\[gold\](.*?)\[\/gold\]/gs, '<span class="sts-gold">$1</span>');
    s = s.replace(/\[blue\](.*?)\[\/blue\]/gs, '<span class="sts-blue">$1</span>');
    s = s.replace(/\[green\](.*?)\[\/green\]/gs, '<span class="sts-green">$1</span>');
    s = s.replace(/\[red\](.*?)\[\/red\]/gs, '<span class="sts-red">$1</span>');
    s = s.replace(/\[\/?[a-z_]+(?::[^\]]+)?\]/gi, '');
    s = s.replace(/\n/g, '<br>');
    return s;
  }

  function getBestStreak(modeKey) {
    try {
      return parseInt(localStorage.getItem('rq_best_' + modeKey) || '0', 10) || 0;
    } catch { return 0; }
  }

  function setBestStreak(modeKey, val) {
    try {
      const prev = getBestStreak(modeKey);
      if (val > prev) localStorage.setItem('rq_best_' + modeKey, String(val));
    } catch {}
  }

  function cap(s) {
    if (!s) return '';
    return s.charAt(0).toUpperCase() + s.slice(1);
  }

  /* ---------------- STS2 Real Card Frame Layer Resolver ---------------- */
  function getSts2FrameAssets(card) {
    const rawType = (card.type || 'Skill').toLowerCase();
    const shape = rawType === 'attack' ? 'attack' : rawType === 'power' ? 'power' : 'skill';
    const frameShape = rawType === 'quest' ? 'quest' : shape;

    let color = (card.color || 'colorless').toLowerCase();
    if (!VALID_FRAME_COLORS.has(color)) color = 'colorless';

    let rarity = (card.rarity || 'common').toLowerCase();
    if (rarity === 'basic' || rarity === 'token' || rarity === 'starter') rarity = 'common';
    if (!VALID_RARITY_FRAMES.has(rarity)) rarity = 'common';

    return {
      shape,
      frame: `assets/sts2/frames/frame_${frameShape}_${color}.webp`,
      border: `assets/sts2/frames/border_${shape}_${rarity}.webp`,
      banner: `assets/sts2/frames/banner_${rarity}.webp`,
      plaque: `assets/sts2/frames/plaque_${rarity}.webp`,
      energy: `assets/sts2/frames/energy_${color}.webp`
    };
  }

  function buildSts2CardHTML(card, revealed) {
    const assets = getSts2FrameAssets(card);
    const hasEnergyCost = card.isX || (card.cost !== null && card.cost !== undefined && card.cost >= 0);
    const costText = card.isX ? 'X' : String(card.cost);
    const hasStarCost = card.isXStar || (card.starCost !== null && card.starCost !== undefined && card.starCost > 0);
    const starText = card.isXStar ? 'X' : String(card.starCost);

    const composited = `
      <div class="sts2-card-shell" data-card-id="${escHtml(card.id)}" data-shape="${assets.shape}">
        <img class="card-layer-portrait" src="${escHtml(card.portrait)}" alt="${revealed ? escHtml(card.name) : 'Slay the Spire 2 card artwork'}">
        <img class="card-layer-frame" src="${assets.frame}" alt="">
        <img class="card-layer-border" src="${assets.border}" alt="">
        <img class="card-layer-banner" src="${assets.banner}" alt="">
        <img class="card-layer-plaque" src="${assets.plaque}" alt="">
        ${(revealed || state.showCardCost) && hasEnergyCost ? `
          <div class="card-layer-energy" title="Energy Cost">
            <img src="${assets.energy}" alt="">
            <span class="card-energy-num">${escHtml(costText)}</span>
          </div>
        ` : ''}
        ${(revealed || state.showCardCost) && hasStarCost ? `
          <div class="card-star-badge" title="Star Cost">★${escHtml(starText)}</div>
        ` : ''}
        ${revealed ? `
          <div class="card-revealed-title">${escHtml(card.name)}</div>
          <div class="card-revealed-plaque">${escHtml(card.type)}</div>
          <div class="card-revealed-desc"><div>${formatStsRich(card.desc)}</div></div>
        ` : `
          <div class="card-redacted-banner">? ? ?</div>
          <div class="card-redacted-body" aria-hidden="true">
            <div class="redact-bar w1"></div>
            <div class="redact-bar w2"></div>
            <div class="redact-bar w3"></div>
            <div class="redact-caption">Text Hidden</div>
          </div>
        `}
      </div>
    `;

    // On reveal, show the real full in-game rendered STS2 card from Spire Codex CDN with instant seamless fallback to composited card!
    if (revealed && card.fullCard) {
      return `
        <div class="sts2-card-stage">
          <img
            class="sts2-card-revealed-img"
            src="${escHtml(card.fullCard)}"
            alt="${escHtml(card.name)} — full Slay the Spire 2 card"
            onerror="this.hidden=true;this.nextElementSibling.hidden=false;"
          >
          <div hidden>${composited}</div>
        </div>
      `;
    }

    return `<div class="sts2-card-stage">${composited}</div>`;
  }

  /* ---------------- Filtering & Pool Construction ---------------- */
  function getModeConfigs(game) {
    if (game === 'isaac') {
      return [
        { id: 'isaac-items', label: 'Items', count: DATA.isaacItems.length },
        { id: 'isaac-bosses', label: 'Bosses', count: DATA.isaacBosses.length }
      ];
    }
    return [
      { id: 'sts2-relics', label: 'Relics', count: DATA.sts2Relics.length },
      { id: 'sts2-cards', label: 'Cards', count: DATA.sts2Cards.length }
    ];
  }

  function getFilterConfigs(mode) {
    switch (mode) {
      case 'isaac-items':
        return [
          { id: 'all', label: 'All Items' },
          { id: 'passive', label: 'Passive' },
          { id: 'active', label: 'Active' },
          { id: 'iconic', label: 'Iconic (Q3–Q4)' }
        ];
      case 'isaac-bosses':
        return [
          { id: 'all', label: 'All Bosses' },
          { id: 'early', label: 'Early (Ch. 1–2)' },
          { id: 'late', label: 'Late & Alt Path' },
          { id: 'final', label: 'Final Bosses' }
        ];
      case 'sts2-relics':
        return [
          { id: 'mixed', label: 'Mixed (Pic & Effect)' },
          { id: 'picture', label: 'Picture → Effect' },
          { id: 'effect', label: 'Effect → Name' }
        ];
      case 'sts2-cards':
        return [
          { id: 'playable', label: 'Playable Pool' },
          { id: 'ironclad', label: 'Ironclad' },
          { id: 'silent', label: 'Silent' },
          { id: 'defect', label: 'Defect' },
          { id: 'necrobinder', label: 'Necrobinder' },
          { id: 'regent', label: 'Regent' },
          { id: 'colorless', label: 'Colorless' },
          { id: 'all', label: `All ${DATA.sts2Cards.length}` }
        ];
      default:
        return [];
    }
  }

  function getFilteredPool() {
    switch (state.mode) {
      case 'isaac-items': {
        if (state.filter === 'passive') return DATA.isaacItems.filter((i) => i.kind === 'passive');
        if (state.filter === 'active') return DATA.isaacItems.filter((i) => i.kind === 'active');
        if (state.filter === 'iconic') return DATA.isaacItems.filter((i) => i.quality >= 3);
        return DATA.isaacItems;
      }
      case 'isaac-bosses': {
        if (state.filter === 'early') {
          return DATA.isaacBosses.filter((b) => b.chapters.some((c) => c === 'Chapter 1' || c === 'Chapter 2'));
        }
        if (state.filter === 'late') {
          return DATA.isaacBosses.filter((b) => !b.isFinal && b.chapters.some((c) => !['Chapter 1', 'Chapter 2'].includes(c)));
        }
        if (state.filter === 'final') {
          return DATA.isaacBosses.filter((b) => b.isFinal);
        }
        return DATA.isaacBosses;
      }
      case 'sts2-relics': {
        if (!state.includeAncients) {
          return DATA.sts2Relics.filter((r) => r.rarity !== 'Ancient');
        }
        return DATA.sts2Relics;
      }
      case 'sts2-cards': {
        if (state.filter === 'all') return DATA.sts2Cards;
        if (state.filter === 'playable') return DATA.sts2Cards.filter((c) => PLAYABLE_CARD_COLORS.has(c.color));
        return DATA.sts2Cards.filter((c) => c.color === state.filter);
      }
      default:
        return [];
    }
  }

  function getFullNamePoolForAutocomplete() {
    switch (state.mode) {
      case 'isaac-items': return DATA.isaacItems.map((i) => ({ name: i.name, meta: cap(i.kind) }));
      case 'isaac-bosses': return DATA.isaacBosses.map((b) => ({ name: b.name, meta: b.chapters[0] || 'Boss' }));
      case 'sts2-relics': return DATA.sts2Relics.map((r) => ({ name: r.name, meta: r.rarity }));
      case 'sts2-cards': return DATA.sts2Cards.map((c) => ({ name: c.name, meta: STS2_COLOR_LABELS[c.color] || cap(c.color) }));
      default: return [];
    }
  }

  /* ---------------- UI Chrome Rendering ---------------- */
  function renderChrome() {
    dom.html.dataset.game = state.game;
    dom.tabIsaac.classList.toggle('active', state.game === 'isaac');
    dom.tabSts2.classList.toggle('active', state.game === 'sts2');

    // Mode buttons
    const modes = getModeConfigs(state.game);
    dom.modeButtons.innerHTML = modes.map((m) => `
      <button type="button" class="mode-btn ${state.mode === m.id ? 'active' : ''}" data-mode="${m.id}" role="tab" aria-selected="${state.mode === m.id}">
        <span>${escHtml(m.label)}</span>
        <span class="mode-count">${m.count}</span>
      </button>
    `).join('');

    // Filter pills
    const filters = getFilterConfigs(state.mode);
    dom.filterBar.innerHTML = filters.map((f) => `
      <button type="button" class="filter-pill ${state.filter === f.id ? 'active' : ''}" data-filter="${f.id}">
        ${escHtml(f.label)}
      </button>
    `).join('');

    // Session & Assist controls
    dom.sessRun10.classList.toggle('active', state.session === 'run10');
    dom.sessEndless.classList.toggle('active', state.session === 'endless');
    dom.btnAssist.setAttribute('aria-pressed', state.assist ? 'true' : 'false');

    // Mode-specific extra toggle button in specimen footer
    if (state.mode === 'isaac-items') {
      dom.btnExtraToggle.hidden = false;
      dom.btnExtraToggle.textContent = state.hideItemKind ? 'Type Tag: Hidden' : 'Type Tag: Shown';
    } else if (state.mode === 'sts2-cards') {
      dom.btnExtraToggle.hidden = false;
      dom.btnExtraToggle.textContent = state.showCardCost ? 'Energy Cost: Shown' : 'Energy Cost: Hidden';
    } else if (state.mode === 'sts2-relics') {
      dom.btnExtraToggle.hidden = false;
      dom.btnExtraToggle.textContent = state.includeAncients ? 'Pool: All (+Ancients)' : 'Pool: Standard Only';
    } else {
      dom.btnExtraToggle.hidden = true;
    }

    updateStatsHUD();
  }

  function updateStatsHUD() {
    dom.hudScore.textContent = String(state.score);
    dom.hudStreak.textContent = String(state.streak);
    const acc = state.answeredCount > 0 ? Math.round((state.correctCount / state.answeredCount) * 100) + '%' : '—';
    dom.statAcc.textContent = acc;
    dom.statBonus.textContent = String(state.bonusHits);
    dom.statBest.textContent = String(getBestStreak(state.mode));
  }

  /* ---------------- Run & Question Lifecycle ---------------- */
  function startNewRun() {
    const pool = getFilteredPool();
    state.deck = shuffle(pool);
    state.roundIndex = 0;
    state.totalRounds = Math.min(10, state.deck.length);
    state.score = 0;
    state.streak = 0;
    state.correctCount = 0;
    state.answeredCount = 0;
    state.bonusHits = 0;
    state.history = [];

    dom.summaryCard.hidden = true;
    dom.quizStage.hidden = false;
    updateStatsHUD();
    loadQuestion();
  }

  function pickNextSpecimen() {
    if (state.roundIndex >= state.deck.length) {
      state.deck = shuffle(getFilteredPool());
      state.roundIndex = 0;
    }
    return state.deck[state.roundIndex];
  }

  function loadQuestion() {
    const item = pickNextSpecimen();
    if (!item) return;

    state.current = item;
    state.hintUsed = false;
    state.revealed = false;
    state.selectedChip = null;
    closeAllAutocomplete();

    // Determine sub-prompt for STS2 Relics
    if (state.mode === 'sts2-relics') {
      if (state.filter === 'picture') state.subPrompt = 'picture';
      else if (state.filter === 'effect') state.subPrompt = 'effect';
      else state.subPrompt = Math.random() < 0.5 ? 'picture' : 'effect';
    } else {
      state.subPrompt = null;
    }

    const poolLen = getFilteredPool().length;
    dom.roundBadge.textContent = state.session === 'run10'
      ? `ROUND ${state.roundIndex + 1} / ${state.totalRounds}`
      : `STREAK ROUND #${state.answeredCount + 1}`;
    dom.poolMeta.textContent = `${poolLen} in pool`;

    dom.hintStrip.hidden = true;
    dom.hintStrip.innerHTML = '';
    dom.btnHint.disabled = false;
    dom.btnHintText.textContent = 'Hint (-20 pts)';
    dom.btnSkip.disabled = false;

    dom.answerForm.hidden = false;
    dom.revealCard.hidden = true;
    dom.primaryInput.value = '';
    dom.bonusInput.value = '';

    renderSpecimen(false);
    configureFormForQuestion();

    AudioFX.flip();
    setTimeout(() => dom.primaryInput.focus({ preventScroll: true }), 40);
  }

  function renderSpecimen(revealed) {
    const item = state.current;
    if (!item) return;

    if (state.mode === 'isaac-items') {
      const kindPill = (!state.hideItemKind || revealed)
        ? `<span class="spec-pill ${item.kind === 'active' ? 'active-kind' : 'passive-kind'}">${item.kind === 'active' ? 'Active Item' : 'Passive Item'}</span>`
        : `<span class="spec-pill">Mystery Pedestal</span>`;
      const rcPill = (item.kind === 'active' && item.recharge && (!state.hideItemKind || revealed))
        ? `<span class="spec-pill">${escHtml(item.recharge)}</span>`
        : '';
      dom.specimenViewport.innerHTML = `
        <div class="isaac-pedestal-stage">
          <div class="pedestal-aura" aria-hidden="true"></div>
          <img class="isaac-item-sprite" src="${escHtml(item.img)}" alt="${revealed ? escHtml(item.name) : 'Binding of Isaac item sprite'}">
          <div class="stone-pedestal" aria-hidden="true"></div>
          <div class="specimen-tag-row">${kindPill}${rcPill}</div>
        </div>
      `;
      return;
    }

    if (state.mode === 'isaac-bosses') {
      dom.specimenViewport.innerHTML = `
        <div class="isaac-boss-stage">
          <img class="isaac-boss-sprite" src="${escHtml(item.img)}" alt="${revealed ? escHtml(item.name) : 'Binding of Isaac boss sprite'}">
          <div class="boss-floor-shadow" aria-hidden="true"></div>
          <div class="specimen-tag-row">
            <span class="spec-pill">${revealed ? escHtml(item.chapterLabels.join(' · ')) : 'Boss Encounter'}</span>
          </div>
        </div>
      `;
      return;
    }

    if (state.mode === 'sts2-relics') {
      if (state.subPrompt === 'picture') {
        dom.specimenViewport.innerHTML = `
          <div class="sts2-relic-stage">
            <div class="relic-pedestal-ring">
              <img class="sts2-relic-sprite" src="${escHtml(item.img)}" alt="${revealed ? escHtml(item.name) : 'Slay the Spire 2 relic sprite'}">
            </div>
            <div class="specimen-tag-row">
              <span class="spec-pill">${revealed ? escHtml(item.rarity + ' Relic') : 'Identify Relic Effect & Name'}</span>
              ${revealed && item.pool !== 'shared' ? `<span class="spec-pill">${escHtml(STS2_COLOR_LABELS[item.pool] || cap(item.pool))}</span>` : ''}
            </div>
          </div>
        `;
      } else {
        dom.specimenViewport.innerHTML = `
          <div class="relic-scroll-stage">
            <p class="scroll-eyebrow">Relic Effect</p>
            <p class="scroll-effect-text">${formatStsRich(item.desc, revealed ? null : item.name)}</p>
            ${revealed ? `
              <div class="scroll-reveal-thumb">
                <img src="${escHtml(item.img)}" alt="${escHtml(item.name)}">
                <span class="scroll-reveal-name">${escHtml(item.name)}</span>
              </div>
            ` : ''}
          </div>
        `;
      }
      return;
    }

    if (state.mode === 'sts2-cards') {
      dom.specimenViewport.innerHTML = buildSts2CardHTML(item, revealed);
    }
  }

  function configureFormForQuestion() {
    dom.bonusTextBlock.hidden = false;
    dom.bonusChipsBlock.hidden = true;
    dom.bonusChipsGrid.innerHTML = '';

    if (state.mode === 'isaac-items') {
      dom.promptKicker.textContent = 'THE BINDING OF ISAAC · ITEMS';
      dom.promptHeading.textContent = 'Name this item';
      dom.promptInstructions.textContent = 'Type the item name from the sprite. Describe what it does for bonus points.';
      dom.primaryLabel.textContent = 'Item Name';
      dom.primaryPts.textContent = '+100 PTS';
      dom.primaryInput.placeholder = 'e.g. Brimstone, Sacred Heart, The D6…';
      dom.primaryInput.dataset.acMode = 'name';

      dom.bonusLabel.textContent = 'Bonus: What does it do?';
      dom.bonusPts.textContent = '+50 BONUS';
      dom.bonusInput.placeholder = 'e.g. fires blood laser, homing tears, flight…';
      dom.bonusInput.dataset.acMode = 'none';
      return;
    }

    if (state.mode === 'isaac-bosses') {
      dom.promptKicker.textContent = 'THE BINDING OF ISAAC · BOSSES';
      dom.promptHeading.textContent = 'Identify this boss';
      dom.promptInstructions.textContent = 'Type the boss name, plus pick which floor/chapter you fight them on for a bonus.';
      dom.primaryLabel.textContent = 'Boss Name';
      dom.primaryPts.textContent = '+100 PTS';
      dom.primaryInput.placeholder = 'e.g. Monstro, The Bloat, Mother, Dogma…';
      dom.primaryInput.dataset.acMode = 'name';

      dom.bonusTextBlock.hidden = true;
      dom.bonusChipsBlock.hidden = false;
      dom.bonusChipsLabel.textContent = 'Bonus: Where do you fight this boss?';
      dom.bonusChipsPts.textContent = '+50 BONUS';
      renderChoiceChips(BOSS_BUCKETS.map((b) => ({ id: b.id, label: b.label })));
      return;
    }

    if (state.mode === 'sts2-relics') {
      dom.promptKicker.textContent = 'SLAY THE SPIRE 2 · RELICS';
      if (state.subPrompt === 'picture') {
        dom.promptHeading.textContent = 'What does this relic do?';
        dom.promptInstructions.textContent = 'Picture shown! Fill in what the relic does (and its name if you know it), plus its rarity for bonus points.';
        dom.primaryLabel.textContent = 'What does it do?';
        dom.primaryPts.textContent = '+100 PTS';
        dom.primaryInput.placeholder = 'e.g. start combat with 8 vigor, gain 1 energy…';
        dom.primaryInput.dataset.acMode = 'none';

        dom.bonusLabel.textContent = 'Bonus: Relic Name (optional)';
        dom.bonusPts.textContent = '+50 BONUS';
        dom.bonusInput.placeholder = 'e.g. Akabeko, Burning Blood, Vajra…';
        dom.bonusInput.dataset.acMode = 'name';
      } else {
        dom.promptHeading.textContent = 'Which relic has this effect?';
        dom.promptInstructions.textContent = 'Effect shown! Type the relic name, and pick its rarity for bonus points.';
        dom.primaryLabel.textContent = 'Relic Name';
        dom.primaryPts.textContent = '+100 PTS';
        dom.primaryInput.placeholder = 'Type the relic name…';
        dom.primaryInput.dataset.acMode = 'name';

        dom.bonusTextBlock.hidden = true;
      }

      dom.bonusChipsBlock.hidden = false;
      dom.bonusChipsLabel.textContent = 'Bonus: Relic Rarity';
      dom.bonusChipsPts.textContent = '+50 BONUS';
      renderChoiceChips(STS2_RARITIES.map((r) => ({ id: r, label: r })));
      return;
    }

    if (state.mode === 'sts2-cards') {
      dom.promptKicker.textContent = 'SLAY THE SPIRE 2 · TEXTLESS CARDS';
      dom.promptHeading.textContent = 'Name this card (or what it does)';
      dom.promptInstructions.textContent = 'Real card art with all text stripped. Name the card for +100, and describe what it does for +75 extra!';
      dom.primaryLabel.textContent = 'Card Name';
      dom.primaryPts.textContent = '+100 PTS';
      dom.primaryInput.placeholder = 'e.g. Bash, Abrasive, Fiend Fire, Comet…';
      dom.primaryInput.dataset.acMode = 'name';

      dom.bonusLabel.textContent = 'Extra Bonus: What does this card do?';
      dom.bonusPts.textContent = '+75 EXTRA';
      dom.bonusInput.placeholder = 'e.g. deal 8 damage apply 2 vulnerable, gain thorns…';
      dom.bonusInput.dataset.acMode = 'none';
    }
  }

  function renderChoiceChips(options) {
    dom.bonusChipsGrid.innerHTML = options.map((opt) => `
      <button type="button" class="choice-chip" data-chip="${escHtml(opt.id)}" aria-pressed="false">
        ${escHtml(opt.label)}
      </button>
    `).join('');
  }

  /* ---------------- Hints ---------------- */
  function revealHint() {
    if (state.hintUsed || state.revealed || !state.current) return;
    state.hintUsed = true;
    dom.btnHint.disabled = true;
    dom.btnHintText.textContent = 'Hint Used (-20)';
    AudioFX.click();

    const it = state.current;
    let html = '';
    if (state.mode === 'isaac-items') {
      const first = it.name.charAt(0);
      html = `<strong>Hint:</strong> Starts with <strong>"${escHtml(first)}…"</strong> · Quality <strong>${it.quality}</strong>${it.quote ? ` · Pickup quote: <em>"${escHtml(it.quote)}"</em>` : ''}`;
    } else if (state.mode === 'isaac-bosses') {
      const first = it.name.charAt(0);
      html = `<strong>Hint:</strong> Starts with <strong>"${escHtml(first)}…"</strong> · Found in <strong>${escHtml(it.chapterLabels[0])}</strong>`;
    } else if (state.mode === 'sts2-relics') {
      const poolLbl = STS2_COLOR_LABELS[it.pool] || cap(it.pool);
      if (state.subPrompt === 'picture') {
        const snippet = it.plain.split(' ').slice(0, 5).join(' ');
        html = `<strong>Hint:</strong> Name starts with <strong>"${escHtml(it.name.charAt(0))}…"</strong> · Pool: <strong>${escHtml(poolLbl)}</strong> · Begins: <em>"${escHtml(snippet)}…"</em>`;
      } else {
        html = `<strong>Hint:</strong> Starts with <strong>"${escHtml(it.name.charAt(0))}…"</strong> · ${it.name.length} characters · Pool: <strong>${escHtml(poolLbl)}</strong>`;
      }
    } else if (state.mode === 'sts2-cards') {
      const colLbl = STS2_COLOR_LABELS[it.color] || cap(it.color);
      html = `<strong>Hint:</strong> Starts with <strong>"${escHtml(it.name.charAt(0))}…"</strong> · <strong>${escHtml(colLbl)} ${escHtml(it.rarity)} ${escHtml(it.type)}</strong>`;
    }

    dom.hintStrip.innerHTML = html;
    dom.hintStrip.hidden = false;
  }

  /* ---------------- Answer Grading & Reveal ---------------- */
  function evaluateSubmission(skipped = false) {
    if (state.revealed || !state.current) return;
    state.revealed = true;
    closeAllAutocomplete();
    dom.btnHint.disabled = true;
    dom.btnSkip.disabled = true;

    const it = state.current;
    const pVal = skipped ? '' : dom.primaryInput.value.trim();
    const bVal = skipped ? '' : dom.bonusInput.value.trim();
    const chipVal = skipped ? null : state.selectedChip;
    const hintPenalty = state.hintUsed ? 20 : 0;

    let earned = 0;
    let mainCorrect = false;
    let anyPartial = false;
    let bonusesEarnedThisRound = 0;
    const rows = [];

    if (state.mode === 'isaac-items') {
      const nameRes = matchName(pVal, it.name, it.aliases);
      if (nameRes.hit) {
        const pts = Math.max(20, 100 - hintPenalty);
        earned += pts;
        mainCorrect = true;
        rows.push({
          label: 'Item Name',
          note: nameRes.exact ? `Exact match: "${pVal}"` : `Close spelling accepted: "${pVal}"`,
          badge: `+${pts}`,
          cls: 'hit'
        });
      } else {
        rows.push({
          label: 'Item Name',
          note: pVal ? `You typed "${pVal}"` : 'Skipped',
          badge: '0',
          cls: skipped ? 'skip' : 'miss'
        });
      }

      if (bVal) {
        const eff = scoreEffect(bVal, it.desc, it.quote);
        if (eff.tier === 'full') {
          earned += 50;
          bonusesEarnedThisRound++;
          rows.push({
            label: 'Effect Bonus',
            note: eff.matched.length ? `Matched: ${eff.matched.join(', ')}` : 'Effect nailed!',
            badge: '+50',
            cls: 'hit'
          });
        } else if (eff.tier === 'partial') {
          earned += 25;
          bonusesEarnedThisRound++;
          anyPartial = true;
          rows.push({
            label: 'Effect Bonus',
            note: `Partial match (${eff.matched.join(', ')})`,
            badge: '+25',
            cls: 'part'
          });
        } else {
          rows.push({
            label: 'Effect Bonus',
            note: `"${bVal}" didn't match the core effect`,
            badge: '0',
            cls: 'miss'
          });
        }
      } else {
        rows.push({ label: 'Effect Bonus', note: 'No effect typed', badge: '—', cls: 'skip' });
      }
    } else if (state.mode === 'isaac-bosses') {
      const nameRes = matchName(pVal, it.name, it.aliases);
      if (nameRes.hit) {
        const pts = Math.max(20, 100 - hintPenalty);
        earned += pts;
        mainCorrect = true;
        rows.push({
          label: 'Boss Name',
          note: nameRes.exact ? `Exact match: "${pVal}"` : `Close spelling accepted: "${pVal}"`,
          badge: `+${pts}`,
          cls: 'hit'
        });
      } else {
        rows.push({
          label: 'Boss Name',
          note: pVal ? `You typed "${pVal}"` : 'Skipped',
          badge: '0',
          cls: skipped ? 'skip' : 'miss'
        });
      }

      const validBucketIds = BOSS_BUCKETS
        .filter((bk) => bk.matches.some((m) => it.chapters.includes(m)))
        .map((bk) => bk.id);
      if (chipVal) {
        const chosen = BOSS_BUCKETS.find((bk) => bk.id === chipVal);
        if (validBucketIds.includes(chipVal)) {
          earned += 50;
          bonusesEarnedThisRound++;
          rows.push({
            label: 'Floor / Chapter Bonus',
            note: `Correct: ${chosen ? chosen.label : chipVal}`,
            badge: '+50',
            cls: 'hit'
          });
        } else {
          rows.push({
            label: 'Floor / Chapter Bonus',
            note: `Picked ${chosen ? chosen.label : chipVal} · Actual: ${it.chapterLabels.join(', ')}`,
            badge: '0',
            cls: 'miss'
          });
        }
      } else {
        rows.push({ label: 'Floor / Chapter Bonus', note: 'No floor selected', badge: '—', cls: 'skip' });
      }
    } else if (state.mode === 'sts2-relics') {
      if (state.subPrompt === 'picture') {
        // Smart swap detection: if player accidentally typed the relic name in box 1 and effect in box 2
        let effGuess = pVal;
        let nameGuess = bVal;
        if (pVal && matchName(pVal, it.name).hit && !matchName(bVal, it.name).hit) {
          nameGuess = pVal;
          effGuess = bVal;
        }

        const eff = effGuess ? scoreEffect(effGuess, it.plain) : { tier: 'miss', matched: [] };
        const nameRes = nameGuess ? matchName(nameGuess, it.name) : { hit: false, exact: false };

        if (eff.tier === 'full') {
          const pts = Math.max(20, 100 - hintPenalty);
          earned += pts;
          mainCorrect = true;
          rows.push({
            label: 'Relic Effect',
            note: eff.matched.length ? `Matched: ${eff.matched.join(', ')}` : 'Effect nailed!',
            badge: `+${pts}`,
            cls: 'hit'
          });
        } else if (eff.tier === 'partial') {
          const pts = Math.max(10, 50 - Math.round(hintPenalty / 2));
          earned += pts;
          anyPartial = true;
          rows.push({
            label: 'Relic Effect',
            note: `Partial match (${eff.matched.join(', ')})`,
            badge: `+${pts}`,
            cls: 'part'
          });
        } else {
          rows.push({
            label: 'Relic Effect',
            note: effGuess ? `"${effGuess}" didn't match the effect` : 'Not answered',
            badge: '0',
            cls: skipped ? 'skip' : 'miss'
          });
        }

        if (nameRes.hit) {
          earned += 50;
          bonusesEarnedThisRound++;
          if (!mainCorrect) mainCorrect = true; // Identifying relic by name from picture still saves streak!
          rows.push({
            label: 'Relic Name Bonus',
            note: nameRes.exact ? `Exact match: "${nameGuess}"` : `Close spelling accepted: "${nameGuess}"`,
            badge: '+50',
            cls: 'hit'
          });
        } else if (nameGuess) {
          rows.push({ label: 'Relic Name Bonus', note: `You typed "${nameGuess}"`, badge: '0', cls: 'miss' });
        } else {
          rows.push({ label: 'Relic Name Bonus', note: 'Not entered', badge: '—', cls: 'skip' });
        }
      } else {
        // Effect shown -> guess Name
        const nameRes = matchName(pVal, it.name);
        if (nameRes.hit) {
          const pts = Math.max(20, 100 - hintPenalty);
          earned += pts;
          mainCorrect = true;
          rows.push({
            label: 'Relic Name',
            note: nameRes.exact ? `Exact match: "${pVal}"` : `Close spelling accepted: "${pVal}"`,
            badge: `+${pts}`,
            cls: 'hit'
          });
        } else {
          rows.push({
            label: 'Relic Name',
            note: pVal ? `You typed "${pVal}"` : 'Skipped',
            badge: '0',
            cls: skipped ? 'skip' : 'miss'
          });
        }
      }

      // Bonus Rarity chip
      if (chipVal) {
        if (chipVal.toLowerCase() === it.rarity.toLowerCase()) {
          earned += 50;
          bonusesEarnedThisRound++;
          rows.push({
            label: 'Rarity Bonus',
            note: `Correct: ${it.rarity}`,
            badge: '+50',
            cls: 'hit'
          });
        } else {
          rows.push({
            label: 'Rarity Bonus',
            note: `Picked ${chipVal} · Actual: ${it.rarity}`,
            badge: '0',
            cls: 'miss'
          });
        }
      } else {
        rows.push({ label: 'Rarity Bonus', note: 'No rarity selected', badge: '—', cls: 'skip' });
      }
    } else if (state.mode === 'sts2-cards') {
      // Allow filling in Name (+100), Effect (+75 extra), or both (+175)!
      let nameGuess = pVal;
      let effGuess = bVal;
      // If user typed effect directly into box 1 when box 2 is empty and it's not the card name
      const nameRes = matchName(nameGuess, it.name);
      if (!nameRes.hit && pVal && !bVal && pVal.split(/\s+/).length >= 3) {
        const probe = scoreEffect(pVal, it.plain, (it.keywords || []).join(' '));
        if (probe.tier !== 'miss') {
          effGuess = pVal;
          nameGuess = '';
        }
      }

      if (nameRes.hit) {
        const pts = Math.max(20, 100 - hintPenalty);
        earned += pts;
        mainCorrect = true;
        rows.push({
          label: 'Card Name',
          note: nameRes.exact ? `Exact match: "${pVal}"` : `Close spelling accepted: "${pVal}"`,
          badge: `+${pts}`,
          cls: 'hit'
        });
      } else {
        rows.push({
          label: 'Card Name',
          note: nameGuess ? `You typed "${nameGuess}"` : 'Not named',
          badge: '0',
          cls: skipped ? 'skip' : 'miss'
        });
      }

      if (effGuess) {
        const eff = scoreEffect(effGuess, it.plain, (it.keywords || []).join(' '));
        if (eff.tier === 'full') {
          const pts = nameRes.hit ? 75 : Math.max(25, 75 - hintPenalty);
          earned += pts;
          bonusesEarnedThisRound++;
          if (!mainCorrect) mainCorrect = true; // Nailing what the card does counts as a valid answer!
          rows.push({
            label: 'Card Effect Extra',
            note: eff.matched.length ? `Matched: ${eff.matched.join(', ')}` : 'Effect nailed!',
            badge: `+${pts}`,
            cls: 'hit'
          });
        } else if (eff.tier === 'partial') {
          earned += 40;
          bonusesEarnedThisRound++;
          anyPartial = true;
          rows.push({
            label: 'Card Effect Extra',
            note: `Partial match (${eff.matched.join(', ')})`,
            badge: '+40',
            cls: 'part'
          });
        } else {
          rows.push({
            label: 'Card Effect Extra',
            note: `"${effGuess}" didn't match card text`,
            badge: '0',
            cls: 'miss'
          });
        }
      } else {
        rows.push({ label: 'Card Effect Extra', note: 'No effect typed', badge: '—', cls: 'skip' });
      }
    }

    // Update totals & streak
    state.answeredCount++;
    state.score += earned;
    state.bonusHits += bonusesEarnedThisRound;

    let verdictCls = 'miss';
    let verdictTitle = 'Missed';
    let verdictSub = 'Check the official entry below and keep going.';

    if (mainCorrect && bonusesEarnedThisRound > 0) {
      state.correctCount++;
      state.streak++;
      setBestStreak(state.mode, state.streak);
      verdictCls = 'good';
      verdictTitle = 'Bullseye + Bonus!';
      verdictSub = state.streak >= 3 ? `${state.streak} in a row — unstoppable!` : 'Clean read with bonus points.';
      AudioFX.perfect();
    } else if (mainCorrect) {
      state.correctCount++;
      state.streak++;
      setBestStreak(state.mode, state.streak);
      verdictCls = 'good';
      verdictTitle = 'Correct!';
      verdictSub = state.streak >= 3 ? `Streak: ${state.streak} in a row!` : 'Solid identification.';
      AudioFX.correct();
    } else if (anyPartial || bonusesEarnedThisRound > 0) {
      state.streak = 0;
      verdictCls = 'partial';
      verdictTitle = 'Partial Credit';
      verdictSub = 'You scored bonus points, though the main target slipped away.';
      AudioFX.partial();
    } else {
      state.streak = 0;
      AudioFX.miss();
    }

    // Record history
    const thumb = state.mode === 'sts2-cards' ? it.portrait : it.img;
    state.history.push({
      name: it.name,
      thumb,
      isPixel: state.game === 'isaac',
      earned,
      verdictCls,
      sub: state.mode === 'isaac-items' ? it.quote || it.desc
        : state.mode === 'isaac-bosses' ? it.chapterLabels.join(', ')
        : state.mode === 'sts2-relics' ? `${it.rarity} · ${it.plain}`
        : `${STS2_COLOR_LABELS[it.color] || it.color} ${it.type} · ${it.plain}`
    });

    // Re-render specimen in revealed state (e.g. flips STS2 card to full real card or shows relic picture!)
    renderSpecimen(true);

    // Populate reveal panel
    dom.revealVerdict.className = `reveal-verdict ${verdictCls}`;
    dom.revealVerdict.innerHTML = `
      <div>
        <div class="verdict-title">${escHtml(verdictTitle)}</div>
        <div class="verdict-sub">${escHtml(verdictSub)}</div>
      </div>
      <div class="verdict-pts">+${earned} PTS</div>
    `;

    dom.revealBreakdown.innerHTML = rows.map((r) => `
      <div class="brk-row">
        <div class="brk-left">
          <span class="brk-label">${escHtml(r.label)}</span>
          <span class="brk-note">${escHtml(r.note)}</span>
        </div>
        <span class="brk-badge ${r.cls}">${escHtml(r.badge)}</span>
      </div>
    `).join('');

    dom.revealFacts.innerHTML = buildRevealFactsHTML(it);

    const isLastRunRound = state.session === 'run10' && state.roundIndex + 1 >= state.totalRounds;
    dom.btnNextText.textContent = isLastRunRound ? 'View Run Summary' : 'Next Question';

    dom.answerForm.hidden = true;
    dom.revealCard.hidden = false;
    updateStatsHUD();
    setTimeout(() => dom.btnNext.focus(), 40);
  }

  function buildRevealFactsHTML(it) {
    if (state.mode === 'isaac-items') {
      const badges = [
        `<span class="fact-badge">${it.kind === 'active' ? 'Active' : 'Passive'}</span>`,
        `<span class="fact-badge">Quality ${it.quality}</span>`,
        it.recharge ? `<span class="fact-badge">${escHtml(it.recharge)}</span>` : ''
      ].join('');
      return `
        <div class="fact-name-row">
          <h3 class="fact-name">${escHtml(it.name)}</h3>
          <div class="fact-badges">${badges}</div>
        </div>
        ${it.quote ? `<p class="fact-quote">"${escHtml(it.quote)}"</p>` : ''}
        <p class="fact-desc">${escHtml(it.desc)}</p>
      `;
    }

    if (state.mode === 'isaac-bosses') {
      const badges = it.chapters.map((c) => `<span class="fact-badge">${escHtml(c)}</span>`).join('');
      return `
        <div class="fact-name-row">
          <h3 class="fact-name">${escHtml(it.name)}</h3>
          <div class="fact-badges">${badges}</div>
        </div>
        <p class="fact-desc">${escHtml(it.desc)}</p>
      `;
    }

    if (state.mode === 'sts2-relics') {
      const poolLbl = STS2_COLOR_LABELS[it.pool] || cap(it.pool);
      return `
        <div class="fact-name-row">
          <h3 class="fact-name">${escHtml(it.name)}</h3>
          <div class="fact-badges">
            <span class="fact-badge">${escHtml(it.rarity)}</span>
            <span class="fact-badge">${escHtml(poolLbl)}</span>
          </div>
        </div>
        <p class="fact-desc">${formatStsRich(it.desc)}</p>
        ${it.flavor ? `<p class="fact-quote" style="margin-top:8px;margin-bottom:0">${escHtml(it.flavor)}</p>` : ''}
      `;
    }

    // STS2 Cards
    const colLbl = STS2_COLOR_LABELS[it.color] || cap(it.color);
    const costStr = it.isX ? 'X Energy' : (it.cost !== null && it.cost !== undefined && it.cost >= 0 ? `${it.cost} Energy` : 'Unplayable');
    return `
      <div class="fact-name-row">
        <h3 class="fact-name">${escHtml(it.name)}</h3>
        <div class="fact-badges">
          <span class="fact-badge">${escHtml(colLbl)}</span>
          <span class="fact-badge">${escHtml(it.rarity)} ${escHtml(it.type)}</span>
          <span class="fact-badge">${escHtml(costStr)}</span>
        </div>
      </div>
      <p class="fact-desc">${formatStsRich(it.desc)}</p>
      ${it.upgDesc && it.upgDesc !== it.desc ? `<p class="fact-upgrade"><strong>Upgraded (+):</strong> ${formatStsRich(it.upgDesc)}</p>` : ''}
    `;
  }

  function advanceNext() {
    if (!state.revealed) return;
    if (state.session === 'run10' && state.roundIndex + 1 >= state.totalRounds) {
      showRunSummary();
      return;
    }
    state.roundIndex++;
    loadQuestion();
  }

  function showRunSummary() {
    dom.quizStage.hidden = true;
    dom.summaryCard.hidden = false;
    AudioFX.finish();

    const pct = state.totalRounds > 0 ? Math.round((state.correctCount / state.totalRounds) * 100) : 0;
    let grade = 'D';
    let title = 'Fresh Run';
    if (pct >= 95 && state.bonusHits >= 7) { grade = 'S+'; title = 'Dead God & Heartbreaker'; }
    else if (pct >= 90) { grade = 'S'; title = 'Master of the Run'; }
    else if (pct >= 80) { grade = 'A'; title = 'Seasoned Delver'; }
    else if (pct >= 65) { grade = 'B'; title = 'Ascension Climber'; }
    else if (pct >= 50) { grade = 'C'; title = 'Depths Explorer'; }

    const modeName = {
      'isaac-items': 'Binding of Isaac · Items',
      'isaac-bosses': 'Binding of Isaac · Bosses',
      'sts2-relics': 'Slay the Spire 2 · Relics',
      'sts2-cards': 'Slay the Spire 2 · Cards'
    }[state.mode];

    dom.summaryGrade.textContent = grade;
    dom.summaryMode.textContent = `${modeName.toUpperCase()} · 10-ROUND RUN`;
    dom.summaryTitle.textContent = title;
    dom.summarySub.textContent = `You identified ${state.correctCount} of ${state.totalRounds} specimens and landed ${state.bonusHits} bonus hits.`;

    dom.summaryMetrics.innerHTML = `
      <div class="metric-box"><span class="mk">Final Score</span><span class="mv">${state.score}</span></div>
      <div class="metric-box"><span class="mk">Accuracy</span><span class="mv">${pct}%</span></div>
      <div class="metric-box"><span class="mk">Bonuses Hit</span><span class="mv">${state.bonusHits}</span></div>
      <div class="metric-box"><span class="mk">Best Streak</span><span class="mv">${getBestStreak(state.mode)}</span></div>
    `;

    dom.summaryList.innerHTML = state.history.map((h, idx) => `
      <div class="hist-row">
        <img class="hist-thumb ${h.isPixel ? 'px' : ''}" src="${escHtml(h.thumb)}" alt="${escHtml(h.name)}">
        <div class="hist-info">
          <div class="hist-name">#${idx + 1} · ${escHtml(h.name)}</div>
          <div class="hist-meta">${escHtml(h.sub)}</div>
        </div>
        <span class="hist-pts ${h.verdictCls}">+${h.earned}</span>
      </div>
    `).join('');
  }

  /* ---------------- Autocomplete Dropdown (Name Assist) ---------------- */
  function closeAllAutocomplete() {
    dom.primaryAcList.hidden = true;
    dom.bonusAcList.hidden = true;
    dom.primaryAcList.innerHTML = '';
    dom.bonusAcList.innerHTML = '';
    state.acIndex = -1;
    state.activeAcTarget = null;
  }

  function updateAutocomplete(inputEl, listEl, targetKey) {
    if (!state.assist || inputEl.dataset.acMode !== 'name') {
      listEl.hidden = true;
      return;
    }
    const q = normalizeName(inputEl.value);
    if (q.length < 1) {
      listEl.hidden = true;
      return;
    }
    const pool = getFullNamePoolForAutocomplete();
    const starts = [];
    const contains = [];
    for (const entry of pool) {
      const n = normalizeName(entry.name);
      if (n.startsWith(q) || n.replace(/^the /, '').startsWith(q)) starts.push(entry);
      else if (n.includes(q)) contains.push(entry);
      if (starts.length + contains.length >= 40) break;
    }
    const results = [...starts, ...contains].slice(0, 8);
    if (!results.length) {
      listEl.hidden = true;
      return;
    }

    state.acIndex = -1;
    state.activeAcTarget = targetKey;
    listEl.innerHTML = results.map((r, i) => `
      <li class="ac-item" role="option" data-val="${escHtml(r.name)}" data-idx="${i}">
        <span>${escHtml(r.name)}</span>
        <span class="ac-meta">${escHtml(r.meta)}</span>
      </li>
    `).join('');
    listEl.hidden = false;
  }

  function handleAutocompleteKeydown(e, inputEl, listEl) {
    if (listEl.hidden) return false;
    const items = listEl.querySelectorAll('.ac-item');
    if (!items.length) return false;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      state.acIndex = (state.acIndex + 1) % items.length;
      items.forEach((el, i) => el.classList.toggle('selected', i === state.acIndex));
      return true;
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      state.acIndex = (state.acIndex - 1 + items.length) % items.length;
      items.forEach((el, i) => el.classList.toggle('selected', i === state.acIndex));
      return true;
    }
    if ((e.key === 'Enter' || e.key === 'Tab') && state.acIndex >= 0) {
      e.preventDefault();
      inputEl.value = items[state.acIndex].dataset.val;
      closeAllAutocomplete();
      return true;
    }
    if (e.key === 'Escape') {
      closeAllAutocomplete();
      return true;
    }
    return false;
  }

  /* ---------------- Real Asset Codex Browser ---------------- */
  function openCodex() {
    state.codexTab = state.mode;
    dom.codexSearch.value = '';
    state.codexQuery = '';
    dom.codexModal.hidden = false;
    renderCodex();
    setTimeout(() => dom.codexSearch.focus(), 40);
  }

  function closeCodex() {
    dom.codexModal.hidden = true;
  }

  function renderCodex() {
    dom.codexTabs.querySelectorAll('.codex-tab').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.codex === state.codexTab);
    });

    const q = state.codexQuery.trim().toLowerCase();
    let list = [];
    if (state.codexTab === 'isaac-items') {
      list = DATA.isaacItems.filter((i) => !q || i.name.toLowerCase().includes(q) || i.desc.toLowerCase().includes(q) || i.kind.includes(q));
    } else if (state.codexTab === 'isaac-bosses') {
      list = DATA.isaacBosses.filter((b) => !q || b.name.toLowerCase().includes(q) || b.desc.toLowerCase().includes(q) || b.chapterLabels.join(' ').toLowerCase().includes(q));
    } else if (state.codexTab === 'sts2-relics') {
      list = DATA.sts2Relics.filter((r) => !q || r.name.toLowerCase().includes(q) || r.plain.toLowerCase().includes(q) || r.rarity.toLowerCase().includes(q));
    } else {
      list = DATA.sts2Cards.filter((c) => !q || c.name.toLowerCase().includes(q) || c.plain.toLowerCase().includes(q) || c.color.includes(q) || c.rarity.toLowerCase().includes(q));
    }

    const shown = list.slice(0, 120);
    dom.codexCount.textContent = `Showing ${shown.length} of ${list.length} real game entries${list.length > 120 ? ' — search to narrow' : ''}`;

    dom.codexGrid.innerHTML = shown.map((entry) => {
      if (state.codexTab === 'isaac-items') {
        return `
          <article class="codex-item">
            <div class="codex-item-head">
              <img class="codex-thumb px" src="${escHtml(entry.img)}" alt="${escHtml(entry.name)}" loading="lazy">
              <div>
                <div class="codex-name">${escHtml(entry.name)}</div>
                <div class="codex-tag">${cap(entry.kind)} · Q${entry.quality}${entry.recharge ? ' · ' + escHtml(entry.recharge) : ''}</div>
              </div>
            </div>
            <p class="codex-desc">${escHtml(entry.desc)}</p>
          </article>
        `;
      }
      if (state.codexTab === 'isaac-bosses') {
        return `
          <article class="codex-item">
            <div class="codex-item-head">
              <img class="codex-thumb px" src="${escHtml(entry.img)}" alt="${escHtml(entry.name)}" loading="lazy">
              <div>
                <div class="codex-name">${escHtml(entry.name)}</div>
                <div class="codex-tag">${escHtml(entry.chapters.join(' · '))}</div>
              </div>
            </div>
            <p class="codex-desc">${escHtml(entry.desc)}</p>
          </article>
        `;
      }
      if (state.codexTab === 'sts2-relics') {
        return `
          <article class="codex-item">
            <div class="codex-item-head">
              <img class="codex-thumb" src="${escHtml(entry.img)}" alt="${escHtml(entry.name)}" loading="lazy">
              <div>
                <div class="codex-name">${escHtml(entry.name)}</div>
                <div class="codex-tag">${escHtml(entry.rarity)} · ${escHtml(STS2_COLOR_LABELS[entry.pool] || cap(entry.pool))}</div>
              </div>
            </div>
            <p class="codex-desc">${formatStsRich(entry.desc)}</p>
          </article>
        `;
      }
      const costStr = entry.isX ? 'X' : (entry.cost !== null && entry.cost !== undefined && entry.cost >= 0 ? `${entry.cost}E` : '—');
      return `
        <article class="codex-item">
          <div class="codex-item-head">
            <img class="codex-thumb card-thumb" src="${escHtml(entry.portrait)}" alt="${escHtml(entry.name)}" loading="lazy">
            <div>
              <div class="codex-name">${escHtml(entry.name)}</div>
              <div class="codex-tag">${escHtml(STS2_COLOR_LABELS[entry.color] || cap(entry.color))} · ${escHtml(entry.rarity)} ${escHtml(entry.type)} · ${escHtml(costStr)}</div>
            </div>
          </div>
          <p class="codex-desc">${formatStsRich(entry.desc)}</p>
        </article>
      `;
    }).join('');
  }

  /* ---------------- Mode Switching ---------------- */
  function selectGame(game) {
    if (state.game === game) return;
    AudioFX.click();
    state.game = game;
    if (game === 'isaac') {
      state.mode = 'isaac-items';
      state.filter = 'all';
    } else {
      state.mode = 'sts2-relics';
      state.filter = 'mixed';
    }
    renderChrome();
    startNewRun();
  }

  function selectMode(mode) {
    if (state.mode === mode) return;
    AudioFX.click();
    state.mode = mode;
    if (mode === 'sts2-relics') state.filter = 'mixed';
    else if (mode === 'sts2-cards') state.filter = 'playable';
    else state.filter = 'all';
    renderChrome();
    startNewRun();
  }

  function selectFilter(filterId) {
    if (state.filter === filterId) return;
    AudioFX.click();
    state.filter = filterId;
    renderChrome();
    startNewRun();
  }

  /* ---------------- Event Wiring ---------------- */
  function wireEvents() {
    dom.tabIsaac.addEventListener('click', () => selectGame('isaac'));
    dom.tabSts2.addEventListener('click', () => selectGame('sts2'));
    dom.brandBtn.addEventListener('click', () => {
      if (!dom.codexModal.hidden) closeCodex();
      if (!dom.summaryCard.hidden) startNewRun();
    });

    dom.modeButtons.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-mode]');
      if (btn) selectMode(btn.dataset.mode);
    });

    dom.filterBar.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-filter]');
      if (btn) selectFilter(btn.dataset.filter);
    });

    dom.sessRun10.addEventListener('click', () => {
      if (state.session === 'run10') return;
      AudioFX.click();
      state.session = 'run10';
      renderChrome();
      startNewRun();
    });

    dom.sessEndless.addEventListener('click', () => {
      if (state.session === 'endless') return;
      AudioFX.click();
      state.session = 'endless';
      renderChrome();
      startNewRun();
    });

    dom.btnAssist.addEventListener('click', () => {
      AudioFX.click();
      state.assist = !state.assist;
      try { localStorage.setItem('rq_assist', state.assist ? '1' : '0'); } catch {}
      dom.btnAssist.setAttribute('aria-pressed', state.assist ? 'true' : 'false');
      if (!state.assist) closeAllAutocomplete();
    });

    dom.btnExtraToggle.addEventListener('click', () => {
      AudioFX.click();
      if (state.mode === 'isaac-items') {
        state.hideItemKind = !state.hideItemKind;
        renderChrome();
        renderSpecimen(state.revealed);
      } else if (state.mode === 'sts2-cards') {
        state.showCardCost = !state.showCardCost;
        renderChrome();
        renderSpecimen(state.revealed);
      } else if (state.mode === 'sts2-relics') {
        state.includeAncients = !state.includeAncients;
        renderChrome();
        startNewRun();
      }
    });

    dom.btnHint.addEventListener('click', revealHint);
    dom.btnSkip.addEventListener('click', () => evaluateSubmission(true));

    dom.bonusChipsGrid.addEventListener('click', (e) => {
      const chip = e.target.closest('[data-chip]');
      if (!chip || state.revealed) return;
      AudioFX.click();
      const id = chip.dataset.chip;
      state.selectedChip = state.selectedChip === id ? null : id;
      dom.bonusChipsGrid.querySelectorAll('.choice-chip').forEach((c) => {
        const on = c.dataset.chip === state.selectedChip;
        c.classList.toggle('selected', on);
        c.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
    });

    dom.answerForm.addEventListener('submit', (e) => {
      e.preventDefault();
      evaluateSubmission(false);
    });

    dom.btnNext.addEventListener('click', advanceNext);

    // Autocomplete interactions
    dom.primaryInput.addEventListener('input', () => updateAutocomplete(dom.primaryInput, dom.primaryAcList, 'primary'));
    dom.bonusInput.addEventListener('input', () => updateAutocomplete(dom.bonusInput, dom.bonusAcList, 'bonus'));

    dom.primaryInput.addEventListener('keydown', (e) => handleAutocompleteKeydown(e, dom.primaryInput, dom.primaryAcList));
    dom.bonusInput.addEventListener('keydown', (e) => handleAutocompleteKeydown(e, dom.bonusInput, dom.bonusAcList));

    dom.primaryAcList.addEventListener('mousedown', (e) => {
      const item = e.target.closest('.ac-item');
      if (!item) return;
      e.preventDefault();
      dom.primaryInput.value = item.dataset.val;
      closeAllAutocomplete();
      dom.primaryInput.focus();
    });

    dom.bonusAcList.addEventListener('mousedown', (e) => {
      const item = e.target.closest('.ac-item');
      if (!item) return;
      e.preventDefault();
      dom.bonusInput.value = item.dataset.val;
      closeAllAutocomplete();
      dom.bonusInput.focus();
    });

    document.addEventListener('click', (e) => {
      if (!e.target.closest('.input-wrap')) closeAllAutocomplete();
    });

    // Global Enter to advance when revealed, Escape to close codex
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !dom.codexModal.hidden) {
        closeCodex();
        return;
      }
      if (e.key === 'Enter' && state.revealed && dom.codexModal.hidden && dom.summaryCard.hidden) {
        if (document.activeElement !== dom.btnNext) {
          e.preventDefault();
          advanceNext();
        }
      }
    });

    // Summary screen actions
    dom.btnPlayAgain.addEventListener('click', () => {
      AudioFX.click();
      startNewRun();
    });
    dom.btnSwitchEndless.addEventListener('click', () => {
      AudioFX.click();
      state.session = 'endless';
      renderChrome();
      startNewRun();
    });

    // Sound toggle
    const syncSoundUI = () => {
      const on = AudioFX.isEnabled();
      dom.btnSound.setAttribute('aria-pressed', on ? 'true' : 'false');
      dom.iconSoundOn.hidden = !on;
      dom.iconSoundOff.hidden = on;
    };
    syncSoundUI();
    dom.btnSound.addEventListener('click', () => {
      AudioFX.toggle();
      syncSoundUI();
    });

    // Codex Modal
    dom.btnCompendium.addEventListener('click', () => {
      AudioFX.click();
      openCodex();
    });
    dom.btnCloseCodex.addEventListener('click', closeCodex);
    dom.codexModal.addEventListener('click', (e) => {
      if (e.target === dom.codexModal) closeCodex();
    });
    dom.codexTabs.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-codex]');
      if (!btn) return;
      AudioFX.click();
      state.codexTab = btn.dataset.codex;
      renderCodex();
    });
    dom.codexSearch.addEventListener('input', () => {
      state.codexQuery = dom.codexSearch.value;
      renderCodex();
    });
  }

  /* ---------------- Boot & Data Loading ---------------- */
  async function init() {
    wireEvents();
    try {
      const [items, bosses, relics, cards] = await Promise.all([
        fetch('data/isaac_items.json').then((r) => { if (!r.ok) throw new Error('isaac_items'); return r.json(); }),
        fetch('data/isaac_bosses.json').then((r) => { if (!r.ok) throw new Error('isaac_bosses'); return r.json(); }),
        fetch('data/sts2_relics.json').then((r) => { if (!r.ok) throw new Error('sts2_relics'); return r.json(); }),
        fetch('data/sts2_cards.json').then((r) => { if (!r.ok) throw new Error('sts2_cards'); return r.json(); })
      ]);

      DATA.isaacItems = items;
      DATA.isaacBosses = bosses;
      DATA.sts2Relics = relics;
      DATA.sts2Cards = cards;

      dom.loadingCard.hidden = true;
      renderChrome();
      startNewRun();

      // Expose lightweight testing/inspection handle
      window.__quiz = {
        state,
        DATA,
        selectGame,
        selectMode,
        selectFilter,
        loadSpecific(id) {
          const pool = getFilteredPool();
          const idx = pool.findIndex((x) => x.id === id || x.name.toLowerCase() === String(id).toLowerCase());
          if (idx >= 0) {
            state.deck = [pool[idx], ...pool.filter((_, i) => i !== idx)];
            state.roundIndex = 0;
            loadQuestion();
          }
        }
      };
    } catch (err) {
      dom.loadingSub.textContent = 'Failed to load quiz data. Please reload the page.';
      console.error('Quiz data load failed:', err);
    }
  }

  init();
})();
