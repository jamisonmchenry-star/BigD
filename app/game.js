'use strict';

(() => {
  const SUITS = ['H', 'D', 'C', 'S'];
  const SUIT_MARKS = { H: '♥', D: '♦', C: '♣', S: '♠' };
  const SUIT_NAMES = { H: 'Hearts', D: 'Diamonds', C: 'Clubs', S: 'Spades' };
  const STORAGE_KEY = 'card-room-klondike-draw3-v1';
  const CARDS = Object.fromEntries(SUITS.flatMap(suit =>
    Array.from({ length: 13 }, (_, n) => {
      const rank = n + 1;
      return [`${suit}${rank}`, { id: `${suit}${rank}`, suit, rank,
        name: rank === 1 ? 'Ace' : rank === 11 ? 'Jack' : rank === 12 ? 'Queen' : rank === 13 ? 'King' : String(rank),
        short: rank === 1 ? 'A' : rank === 11 ? 'J' : rank === 12 ? 'Q' : rank === 13 ? 'K' : String(rank),
        color: suit === 'H' || suit === 'D' ? 'red' : 'black' }];
    })
  ));

  const board = document.getElementById('board');
  const topRow = document.getElementById('top-row');
  const tableauRow = document.getElementById('tableau-row');
  const undoButton = document.getElementById('undo-btn');
  const rulesModal = document.getElementById('rules-modal');
  const winModal = document.getElementById('win-modal');
  let game;
  let history = [];
  let selected = null;
  let lastClick = null;
  let statusText = 'Ready to play. Click the deck to draw three cards.';
  let hintMark = null;

  function shuffle(values) {
    const cards = [...values];
    for (let i = cards.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [cards[i], cards[j]] = [cards[j], cards[i]];
    }
    return cards;
  }

  function freshDeal() {
    const deck = shuffle(Object.keys(CARDS));
    const tableau = Array.from({ length: 7 }, () => []);
    const faceUp = {};
    for (let col = 0; col < 7; col++) {
      for (let row = 0; row <= col; row++) {
        const id = deck.pop();
        tableau[col].push(id);
        faceUp[id] = row === col;
      }
    }
    for (const id of deck) faceUp[id] = false;
    return { stock: deck, waste: [], tableau, foundations: { H: [], D: [], C: [], S: [] },
      faceUp, moves: 0, score: 0, elapsed: 0, started: false, redeals: 0, won: false };
  }

  function isValidSave(saved) {
    if (!saved || !Array.isArray(saved.stock) || !Array.isArray(saved.waste) ||
      !Array.isArray(saved.tableau) || saved.tableau.length !== 7 ||
      !saved.tableau.every(Array.isArray) || !saved.foundations || !saved.faceUp) return false;
    if (!SUITS.every(s => Array.isArray(saved.foundations[s]))) return false;
    const allIds = [...saved.stock, ...saved.waste, ...saved.tableau.flat(), ...SUITS.flatMap(s => saved.foundations[s])];
    return allIds.length === 52 && new Set(allIds).size === 52 && allIds.every(id => !!CARDS[id]);
  }

  function load() {
    try {
      const raw = JSON.parse(localStorage.getItem(STORAGE_KEY));
      if (raw && raw.version === 1 && isValidSave(raw.game)) {
        history = Array.isArray(raw.history) ? raw.history.filter(isValidSave).slice(-120) : [];
        return raw.game;
      }
    } catch (_) { /* local storage can be unavailable */ }
    return freshDeal();
  }

  function save() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify({ version: 1, game, history })); }
    catch (_) { /* game still works without storage */ }
  }

  function snapshot() { return JSON.parse(JSON.stringify(game)); }
  function remember() { history.push(snapshot()); if (history.length > 120) history.shift(); }
  function setStatus(text) {
    statusText = text;
    document.getElementById('table-status').textContent = text;
  }
  function startClock() { game.started = true; }
  function formatTime(value) {
    const mins = Math.floor(value / 60);
    const secs = value % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  function renderStats() {
    document.getElementById('time-display').textContent = formatTime(game.elapsed);
    document.getElementById('moves-display').textContent = game.moves;
    document.getElementById('score-display').textContent = game.score;
    undoButton.disabled = history.length === 0;
  }
  function cardName(id) { return `${CARDS[id].name} of ${SUIT_NAMES[CARDS[id].suit]}`; }

  function frontCard(id, zone, pile, index, top = 0, extra = '') {
    const c = CARDS[id];
    const sel = selected && selected.zone === zone && String(selected.pile) === String(pile) &&
      selected.index === index ? ' selected' : '';
    return `<div class="card faceup ${c.color}${sel}${extra}" data-card="${id}" data-zone="${zone}" data-pile="${pile}" data-index="${index}" data-draggable="true" draggable="true" role="button" tabindex="0" aria-label="${cardName(id)}" style="--top:${top}px;">
        <div class="corner"><span>${c.short}</span><span class="small-suit">${SUIT_MARKS[c.suit]}</span></div>
        <span class="center-suit" aria-hidden="true">${SUIT_MARKS[c.suit]}</span>
        <div class="corner lower"><span>${c.short}</span><span class="small-suit">${SUIT_MARKS[c.suit]}</span></div>
      </div>`;
  }
  function backCard(top = 0) {
    return `<div class="card back" style="--top:${top}px;" aria-label="Face-down card"></div>`;
  }

  function render() {
    const hasStock = game.stock.length > 0;
    const stockInner = hasStock ? backCard() : `<div class="placeholder"><span class="recycle-symbol">${game.waste.length ? '↺' : '✓'}</span></div>`;
    const visibleWaste = game.waste.slice(-3);
    const wasteInner = visibleWaste.map((id, i) => {
      const isLast = i === visibleWaste.length - 1;
      return `<div style="position:absolute;left:${i * 19}px;top:0;z-index:${i + 1};width:var(--card-w);height:var(--card-h)">` +
        (isLast ? frontCard(id, 'waste', 'waste', game.waste.length - 1) : staticFrontCard(id)) + '</div>';
    }).join('');
    topRow.innerHTML = `
      <div class="pile stock-pile" data-target-zone="stock" data-target-pile="stock" title="${hasStock ? 'Draw three cards' : 'Recycle the waste pile'}" role="button" tabindex="0" aria-label="${hasStock ? `Stock, ${game.stock.length} cards: draw three` : 'Recycle the waste pile'}">${stockInner}</div>
      <div class="pile waste-stack" data-target-zone="waste" data-target-pile="waste" aria-label="Waste pile">${wasteInner || '<div class="placeholder"></div>'}</div>
      <div class="top-gap" aria-hidden="true"><span>✧</span></div>
      ${SUITS.map(suit => {
        const stack = game.foundations[suit];
        const content = stack.length ? frontCard(stack[stack.length - 1], 'foundation', suit, stack.length - 1) : `<div class="placeholder foundation">${SUIT_MARKS[suit]}</div>`;
        return `<div class="pile foundation-pile" data-target-zone="foundation" data-target-pile="${suit}" aria-label="${SUIT_NAMES[suit]} foundation">${content}</div>`;
      }).join('')}`;

    tableauRow.innerHTML = game.tableau.map((pile, col) => {
      const flattened = pile.map((id, i) => {
        let top = 0;
        for (let prev = 0; prev < i; prev++) top += game.faceUp[pile[prev]] ? 31 : 22;
        return game.faceUp[id] ? frontCard(id, 'tableau', col, i, top) : backCard(top);
      }).join('');
      return `<div class="pile tableau-pile" data-target-zone="tableau" data-target-pile="${col}" aria-label="Tableau column ${col + 1}">${pile.length ? flattened : '<div class="placeholder tableau-empty"></div>'}<span class="tableau-index">${col + 1}</span></div>`;
    }).join('');
    renderStats();
    setStatus(statusText);
    if (hintMark) drawHint();
  }

  function staticFrontCard(id) {
    const c = CARDS[id];
    return `<div class="card faceup ${c.color}" aria-label="${cardName(id)}"><div class="corner"><span>${c.short}</span><span class="small-suit">${SUIT_MARKS[c.suit]}</span></div><span class="center-suit">${SUIT_MARKS[c.suit]}</span><div class="corner lower"><span>${c.short}</span><span class="small-suit">${SUIT_MARKS[c.suit]}</span></div></div>`;
  }

  function getSourceCards(src) {
    if (!src) return null;
    if (src.zone === 'waste') {
      if (!game.waste.length || src.index !== game.waste.length - 1) return null;
      return [game.waste[game.waste.length - 1]];
    }
    if (src.zone === 'foundation') {
      if (!SUITS.includes(src.pile)) return null;
      const cards = game.foundations[src.pile];
      return cards.length && src.index === cards.length - 1 ? [cards[cards.length - 1]] : null;
    }
    if (src.zone === 'tableau') {
      const cards = game.tableau[Number(src.pile)];
      if (!cards || src.index < 0 || src.index >= cards.length || !game.faceUp[cards[src.index]]) return null;
      const run = cards.slice(src.index);
      for (let i = 0; i < run.length - 1; i++) {
        if (!game.faceUp[run[i + 1]] || CARDS[run[i]].color === CARDS[run[i + 1]].color ||
            CARDS[run[i]].rank !== CARDS[run[i + 1]].rank + 1) return null;
      }
      return run;
    }
    return null;
  }

  function canMove(src, destination) {
    const moving = getSourceCards(src);
    if (!moving) return false;
    if (src.zone === destination.zone && String(src.pile) === String(destination.pile)) return false;
    const c = CARDS[moving[0]];
    if (destination.zone === 'foundation') {
      return moving.length === 1 && src.zone !== 'foundation' && c.suit === destination.pile &&
        game.foundations[c.suit].length === c.rank - 1;
    }
    if (destination.zone === 'tableau') {
      const stack = game.tableau[Number(destination.pile)];
      if (!stack) return false;
      if (!stack.length) return c.rank === 13;
      const last = CARDS[stack[stack.length - 1]];
      return c.color !== last.color && c.rank + 1 === last.rank;
    }
    return false;
  }

  function doMove(src, dest) {
    if (!canMove(src, dest)) return false;
    const moving = getSourceCards(src);
    remember();
    startClock();
    if (src.zone === 'waste') game.waste.pop();
    if (src.zone === 'foundation') game.foundations[src.pile].pop();
    if (src.zone === 'tableau') game.tableau[src.pile].splice(src.index);
    if (dest.zone === 'foundation') {
      game.foundations[dest.pile].push(moving[0]);
      game.score += 10;
    } else {
      game.tableau[dest.pile].push(...moving);
      game.score += src.zone === 'waste' ? 5 : src.zone === 'foundation' ? -10 : 0;
    }
    let flipped = false;
    if (src.zone === 'tableau') {
      const remaining = game.tableau[src.pile];
      if (remaining.length && !game.faceUp[remaining[remaining.length - 1]]) {
        game.faceUp[remaining[remaining.length - 1]] = true;
        game.score += 5;
        flipped = true;
      }
    }
    game.moves += 1;
    selected = null;
    hintMark = null;
    lastClick = null;
    setStatus(`${cardName(moving[0])}${moving.length > 1 ? ` and ${moving.length - 1} more` : ''} moved to ${dest.zone === 'foundation' ? SUIT_NAMES[dest.pile] + ' foundation' : 'tableau ' + (Number(dest.pile) + 1)}.${flipped ? ' You uncovered a card!' : ''}`);
    game.won = SUITS.every(s => game.foundations[s].length === 13);
    save();
    render();
    if (game.won) displayWin();
    return true;
  }

  function drawStock() {
    if (game.won) return;
    if (!game.stock.length && !game.waste.length) {
      setStatus('No cards in the stock. Try moving a card from the tableau or foundations.');
      return;
    }
    remember();
    startClock();
    selected = null;
    lastClick = null;
    hintMark = null;
    if (game.stock.length) {
      const count = Math.min(3, game.stock.length);
      for (let i = 0; i < count; i++) {
        const id = game.stock.pop();
        game.waste.push(id);
        game.faceUp[id] = true;
      }
      setStatus(`Drew ${count} card${count > 1 ? 's' : ''}. Play the top waste card or draw again.`);
    } else {
      // Reversing the waste restores the original stock order for unlimited redeals.
      game.stock = game.waste.reverse();
      game.waste = [];
      game.redeals += 1;
      for (const id of game.stock) game.faceUp[id] = false;
      setStatus('Waste recycled. Click the deck to draw three more cards.');
    }
    game.moves += 1;
    save();
    render();
  }

  function sources() {
    const result = [];
    if (game.waste.length) result.push({ zone: 'waste', pile: 'waste', index: game.waste.length - 1 });
    for (let i = 0; i < 7; i++) {
      const cards = game.tableau[i];
      for (let j = 0; j < cards.length; j++) {
        if (game.faceUp[cards[j]]) result.push({ zone: 'tableau', pile: i, index: j });
      }
    }
    for (const suit of SUITS) if (game.foundations[suit].length)
      result.push({ zone: 'foundation', pile: suit, index: game.foundations[suit].length - 1 });
    return result;
  }

  function candidateMoves(src) {
    const moving = getSourceCards(src);
    if (!moving) return [];
    const moves = [];
    if (moving.length === 1 && src.zone !== 'foundation') {
      const toFoundation = { zone: 'foundation', pile: CARDS[moving[0]].suit };
      if (canMove(src, toFoundation)) moves.push({ dest: toFoundation, rating: 100 });
    }
    for (let col = 0; col < 7; col++) {
      const dest = { zone: 'tableau', pile: col };
      if (!canMove(src, dest)) continue;
      let rating = src.zone === 'waste' ? 60 : src.zone === 'foundation' ? 5 : 35;
      if (game.tableau[col].length) rating += 10;
      if (src.zone === 'tableau' && src.index > 0 && !game.faceUp[game.tableau[src.pile][src.index - 1]]) rating += 35;
      if (src.zone === 'tableau' && src.index === 0 && game.tableau[src.pile].length === moving.length && !game.tableau[col].length) rating -= 80;
      moves.push({ dest, rating });
    }
    return moves.sort((a, b) => b.rating - a.rating);
  }

  function autoMove(src) {
    const moves = candidateMoves(src);
    if (!moves.length) {
      selected = null;
      render();
      setStatus('That card has no legal automatic move right now.');
      return false;
    }
    return doMove(src, moves[0].dest);
  }

  function showHint() {
    if (game.won) return;
    const allMoves = sources().flatMap(src => candidateMoves(src).map(item => ({ ...item, src })));
    // Favor advancing foundations and opening facedown cards; ignore cycles between empty columns.
    allMoves.sort((a, b) => b.rating - a.rating);
    const usefulMove = allMoves.find(m => m.rating > 5);
    if (usefulMove) {
      hintMark = { src: usefulMove.src, dest: usefulMove.dest };
      render();
      const id = getSourceCards(usefulMove.src)[0];
      setStatus(`Hint: move ${cardName(id)} to ${usefulMove.dest.zone === 'foundation' ? SUIT_NAMES[usefulMove.dest.pile] + ' foundation' : 'tableau ' + (Number(usefulMove.dest.pile) + 1)}.`);
    } else if (game.stock.length || game.waste.length) {
      hintMark = null;
      render();
      setStatus('Hint: draw from the deck or recycle the waste to see more cards.');
      document.querySelector('.stock-pile')?.classList.add('hint-target');
    } else {
      hintMark = null;
      render();
      setStatus('No available moves found. Use Undo or start a new game.');
    }
  }

  function drawHint() {
    if (!hintMark) return;
    const src = hintMark.src;
    const id = getSourceCards(src)?.[0];
    if (id) {
      const matches = [...board.querySelectorAll('[data-card]')];
      matches.find(el => el.dataset.card === id && el.dataset.zone === src.zone &&
        String(el.dataset.pile) === String(src.pile) && Number(el.dataset.index) === src.index)?.classList.add('hint-source');
    }
    [...board.querySelectorAll('.pile')].find(el => el.dataset.targetZone === hintMark.dest.zone &&
      String(el.dataset.targetPile) === String(hintMark.dest.pile))?.classList.add('hint-target');
  }

  function srcFromCard(el) {
    return { zone: el.dataset.zone, pile: el.dataset.zone === 'tableau' ? Number(el.dataset.pile) : el.dataset.pile,
      index: Number(el.dataset.index) };
  }
  function sameSrc(a, b) {
    return !!a && !!b && a.zone === b.zone && String(a.pile) === String(b.pile) && a.index === b.index;
  }
  function destFromPile(el) {
    if (!el) return null;
    const zone = el.dataset.targetZone;
    if (zone !== 'tableau' && zone !== 'foundation') return null;
    return { zone, pile: zone === 'tableau' ? Number(el.dataset.targetPile) : el.dataset.targetPile };
  }

  board.addEventListener('click', event => {
    if (game.won) return;
    const el = event.target.closest('.card[data-zone]');
    const pile = event.target.closest('.pile');
    if (pile?.dataset.targetZone === 'stock') return drawStock();
    if (el) {
      const src = srcFromCard(el);
      const id = getSourceCards(src)?.[0];
      if (!id) return;
      const key = `${src.zone}:${src.pile}:${src.index}:${id}`;
      const now = Date.now();
      const doubleClick = !!lastClick && lastClick.key === key && now - lastClick.when < 480;
      if (doubleClick) {
        lastClick = null;
        return autoMove(src);
      }
      const target = destFromPile(pile);
      if (selected && !sameSrc(selected, src) && target && doMove(selected, target)) return;
      selected = sameSrc(selected, src) ? null : src;
      lastClick = { key, when: now };
      hintMark = null;
      render();
      setStatus(selected ? `${cardName(id)} selected. Click a destination, drag it, or double-click for automatic placement.` : 'Selection cleared.');
      return;
    }
    const dest = destFromPile(pile);
    if (dest && selected) {
      if (doMove(selected, dest)) return;
      setStatus('That move is not allowed. Tableau alternates colors; foundations build by suit.');
    } else if (dest) setStatus('Select a face-up card, then click where you want to place it.');
    selected = null;
    lastClick = null;
    render();
  });

  board.addEventListener('keydown', event => {
    if (!['Enter', ' '].includes(event.key)) return;
    const el = event.target.closest('.card[data-zone], .stock-pile');
    if (!el) return;
    event.preventDefault();
    el.click();
  });

  board.addEventListener('dragstart', event => {
    const card = event.target.closest('.card[data-draggable="true"]');
    if (!card) return event.preventDefault();
    const src = srcFromCard(card);
    if (!getSourceCards(src)) return event.preventDefault();
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData('text/plain', JSON.stringify(src));
    card.classList.add('dragging');
  });
  board.addEventListener('dragend', event => {
    event.target.closest('.card')?.classList.remove('dragging');
    board.querySelectorAll('.drag-over').forEach(el => el.classList.remove('drag-over'));
  });
  board.addEventListener('dragover', event => {
    const pile = event.target.closest('.pile');
    const dest = destFromPile(pile);
    if (!dest) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
    pile.classList.add('drag-over');
  });
  board.addEventListener('dragleave', event => {
    const pile = event.target.closest('.pile');
    if (pile && !pile.contains(event.relatedTarget)) pile.classList.remove('drag-over');
  });
  board.addEventListener('drop', event => {
    event.preventDefault();
    board.querySelectorAll('.drag-over').forEach(el => el.classList.remove('drag-over'));
    const dest = destFromPile(event.target.closest('.pile'));
    let src;
    try { src = JSON.parse(event.dataTransfer.getData('text/plain')); } catch (_) { return; }
    if (dest && !doMove(src, dest)) setStatus('That move is not allowed. Try a different pile.');
  });

  function undo() {
    if (!history.length) return setStatus('No moves left to undo.');
    const elapsed = game.elapsed;
    game = history.pop();
    game.elapsed = elapsed; // Undo never rewinds the clock.
    selected = null;
    hintMark = null;
    lastClick = null;
    winModal.hidden = true;
    setStatus('Last move undone.');
    save();
    render();
  }
  function newGame(force = false) {
    if (!force && game.started && game.moves > 0 && !game.won && !window.confirm('Start a new game? Your current game will be replaced.')) return;
    game = freshDeal();
    history = [];
    selected = null;
    hintMark = null;
    lastClick = null;
    winModal.hidden = true;
    setStatus('Freshly shuffled! Click the deck to draw three cards.');
    save();
    render();
  }
  function displayWin() {
    document.getElementById('final-time').textContent = `Time ${formatTime(game.elapsed)}`;
    document.getElementById('final-moves').textContent = `${game.moves} moves`;
    document.getElementById('final-score').textContent = `${game.score} points`;
    winModal.hidden = false;
  }

  undoButton.addEventListener('click', undo);
  document.getElementById('hint-btn').addEventListener('click', showHint);
  document.getElementById('new-btn').addEventListener('click', () => newGame());
  document.getElementById('rules-btn').addEventListener('click', () => { rulesModal.hidden = false; });
  document.querySelectorAll('[data-close-modal]').forEach(button => button.addEventListener('click', () => { rulesModal.hidden = true; }));
  rulesModal.addEventListener('click', event => { if (event.target === rulesModal) rulesModal.hidden = true; });
  document.getElementById('play-again-btn').addEventListener('click', () => newGame(true));
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape') { rulesModal.hidden = true; selected = null; hintMark = null; render(); return; }
    if (event.target.closest('button, input, textarea') || event.metaKey || event.ctrlKey || event.altKey) return;
    const key = event.key.toLowerCase();
    if (key === 'u') undo();
    if (key === 'h') showHint();
    if (key === 'n') newGame();
    if (key === 'd') drawStock();
  });

  game = load();
  if (game.won) displayWin();
  else if (game.moves > 0) statusText = 'Game restored. Double-click a card to send it to a legal pile.';
  render();
  setInterval(() => {
    if (!game.started || game.won || document.hidden) return;
    game.elapsed += 1;
    renderStats();
    if (game.elapsed % 5 === 0) save();
  }, 1000);
  window.addEventListener('pagehide', save);

  fetch('/api/environment').then(response => response.json()).then(({ environment }) => {
    if (environment === 'dev' || environment === 'prod') {
      const tag = document.getElementById('env-tag');
      tag.hidden = false;
      tag.textContent = environment.toUpperCase();
    }
  }).catch(() => {});

  // Development-only inspection hook. No hidden-card information is rendered or sent to a server.
  if (location.hostname === 'localhost' || location.hostname === '127.0.0.1') {
    window.__klondikeDebug = Object.freeze({ state: () => snapshot(), sources, canMove, autoMove, undo, newGame });
  }
})();
