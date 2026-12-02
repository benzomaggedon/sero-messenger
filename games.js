function openGame(type) {
  document.getElementById('gameOverlay').style.display = 'flex';
  document.getElementById('chessArea').style.display = type === 'chess' ? 'block' : 'none';
  document.getElementById('durakArea').style.display = type === 'durak' ? 'block' : 'none';
  document.getElementById('gwTitle').textContent = type === 'chess' ? '♟️ Шахматы' : '🃏 Дурак';
  if (type === 'chess') initChess(); else initDurak();
}
function closeGame() { document.getElementById('gameOverlay').style.display = 'none'; }

// === АВТОНОМНЫЕ ШАХМАТЫ (БЕЗ ВНЕШНИХ БИБЛИОТЕК) ===
let chessBoard = [], chessTurn = 'w', selSq = null, validMoves = [];
const whitePieces = ['♙','♖','♘','♗','♕','♔'];
const isWhite = (p) => whitePieces.includes(p);

function initChess() {
  chessBoard = [
    ['♜','♞','♝','♛','♚','♝','♞','♜'],
    ['♟','♟','♟','♟','♟','♟','♟','♟'],
    ['','','','','','','',''],
    ['','','','','','','',''],
    ['','','','','','','',''],
    ['','','','','','','',''],
    ['♙','♙','♙','♙','♙','♙','♙','♙'],
    ['♖','♘','♗','♕','♔','♗','♘','♖']
  ];
  chessTurn = 'w'; selSq = null; validMoves = [];
  renderChess();
}

function getMoves(r, c) {
  const p = chessBoard[r][c];
  if (!p) return [];
  const w = isWhite(p), moves = [];
  const add = (nr, nc) => {
    if (nr < 0 || nr > 7 || nc < 0 || nc > 7) return false;
    const target = chessBoard[nr][nc];
    if (!target) { moves.push({ r: nr, c: nc }); return true; }
    if (isWhite(target) !== w) moves.push({ r: nr, c: nc });
    return false;
  };
  const slide = (dirs) => dirs.forEach(([dr, dc]) => { for (let i = 1; i < 8; i++) if (!add(r + dr * i, c + dc * i)) break; });

  if (p === '♙' || p === '♟') {
    const dir = w ? -1 : 1, start = w ? 6 : 1;
    if (r + dir >= 0 && r + dir < 8 && !chessBoard[r + dir][c]) {
      moves.push({ r: r + dir, c });
      if (r === start && !chessBoard[r + dir * 2][c]) moves.push({ r: r + dir * 2, c });
    }
    [-1, 1].forEach(dc => {
      if (r + dir >= 0 && r + dir < 8 && c + dc >= 0 && c + dc < 8) {
        const t = chessBoard[r + dir][c + dc];
        if (t && isWhite(t) !== w) moves.push({ r: r + dir, c: c + dc });
      }
    });
  } else if (p === '♖' || p === '♜') slide([[1,0],[-1,0],[0,1],[0,-1]]);
  else if (p === '♗' || p === '♝') slide([[1,1],[1,-1],[-1,1],[-1,-1]]);
  else if (p === '♕' || p === '♛') slide([[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]]);
  else if (p === '♘' || p === '♞') [[2,1],[2,-1],[-2,1],[-2,-1],[1,2],[1,-2],[-1,2],[-1,-2]].forEach(([dr, dc]) => add(r + dr, c + dc));
  else if (p === '♔' || p === '♚') [[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]].forEach(([dr, dc]) => add(r + dr, c + dc));
  return moves;
}

function renderChess() {
  const b = document.getElementById('chessBoard');
  b.innerHTML = '';
  document.getElementById('chessStatus').textContent = chessTurn === 'w' ? 'Ход белых' : 'Ход чёрных';
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const sq = document.createElement('div');
      const isSel = selSq && selSq.r === r && selSq.c === c;
      const isHint = validMoves.some(m => m.r === r && m.c === c);
      sq.className = `sq ${(r + c) % 2 === 0 ? 'light' : 'dark'} ${isSel ? 'sel' : ''} ${isHint ? 'hint' : ''}`;
      sq.textContent = chessBoard[r][c];
      sq.onclick = () => {
        if (selSq && validMoves.some(m => m.r === r && m.c === c)) {
          let piece = chessBoard[selSq.r][selSq.c];
          if (piece === '♙' && r === 0) piece = '♕';
          if (piece === '♟' && r === 7) piece = '♛';
          chessBoard[r][c] = piece;
          chessBoard[selSq.r][selSq.c] = '';
          chessTurn = chessTurn === 'w' ? 'b' : 'w';
          selSq = null; validMoves = [];
          channel.postMessage({ type: 'chess_sync', board: chessBoard, turn: chessTurn });
          renderChess(); return;
        }
        const clicked = chessBoard[r][c];
        if (clicked && ((chessTurn === 'w' && isWhite(clicked)) || (chessTurn === 'b' && !isWhite(clicked)))) {
          selSq = { r, c }; validMoves = getMoves(r, c);
        } else { selSq = null; validMoves = []; }
        renderChess();
      };
      b.appendChild(sq);
    }
  }
}

// === ПОЛНОЦЕННЫЙ ДУРАК ===
let deck = [], pHand = [], bHand = [], table = [], trumpSuit = '', isPlayerAttack = true;
const vals = ['6','7','8','9','10','В','Д','К','Т'];

function initDurak() {
  const suits = ['♠','♣','♥','♦'];
  deck = [];
  suits.forEach(s => vals.forEach((v, idx) => deck.push({ s, v, rank: idx, red: s === '♥' || s === '♦' })));
  deck.sort(() => Math.random() - 0.5);
  const trump = deck[deck.length - 1];
  trumpSuit = trump.s;
  document.getElementById('trumpCard').textContent = trump.s + trump.v;
  document.getElementById('trumpCard').style.color = trump.red ? '#f87171' : '#fff';
  pHand = []; bHand = []; table = []; isPlayerAttack = true;
  refillHands();
  renderDurak('Твой ход — выбери карту!');
}

function refillHands() {
  while (pHand.length < 6 && deck.length) pHand.push(deck.pop());
  while (bHand.length < 6 && deck.length) bHand.push(deck.pop());
}

function canBeat(a, d) {
  return a.s === d.s ? d.rank > a.rank : (d.s === trumpSuit && a.s !== trumpSuit);
}

function renderDurak(txt) {
  if (txt) document.getElementById('durakStatus').textContent = txt;
  document.getElementById('deckCount').textContent = deck.length;
  document.getElementById('botCount').textContent = bHand.length;
  const tBox = document.getElementById('tableCards'); tBox.innerHTML = '';
  table.forEach(p => {
    tBox.innerHTML += `<div class="card ${p.att.red ? 'red' : ''}">${p.att.s}${p.att.v}</div>` +
      (p.def ? `<div class="card ${p.def.red ? 'red' : ''}">${p.def.s}${p.def.v}</div>` : '');
  });
  const hBox = document.getElementById('playerHand'); hBox.innerHTML = '';
  pHand.forEach((c, i) => {
    const el = document.createElement('div');
    el.className = `card ${c.red ? 'red' : ''}`;
    el.textContent = c.s + c.v;
    el.onclick = () => onCardClick(i);
    hBox.appendChild(el);
  });
  const btn = document.getElementById('actionBtn');
  btn.style.display = table.length ? 'inline-block' : 'none';
  btn.textContent = isPlayerAttack ? 'Бито' : 'Беру';
}

function onCardClick(i) {
  const c = pHand[i];
  if (isPlayerAttack) {
    if (table.length && !table.some(p => p.att.v === c.v || (p.def && p.def.v === c.v))) return renderDurak('Подкидывай по номиналу!');
    pHand.splice(i, 1);
    const bi = bHand.findIndex(x => canBeat(c, x));
    if (bi !== -1) {
      table.push({ att: c, def: bHand.splice(bi, 1)[0] });
      renderDurak('Отбито! Подкидывай или нажми Бито');
    } else {
      bHand.push(c, ...table.flatMap(p => [p.att, p.def].filter(Boolean)));
      table = []; refillHands(); renderDurak('Соперник забрал карты!');
    }
  } else {
    const open = table.find(p => !p.def);
    if (open && canBeat(open.att, c)) {
      pHand.splice(i, 1); open.def = c; table = []; isPlayerAttack = true; refillHands(); renderDurak('Отбился! Твой ход');
    } else {
      renderDurak('Эта карта не бьёт карту соперника!');
    }
  }
}

function durakAction() {
  if (!isPlayerAttack) pHand.push(...table.flatMap(p => [p.att, p.def].filter(Boolean)));
  table = []; isPlayerAttack = false; refillHands();
  if (bHand.length) {
    bHand.sort((a, b) => a.rank - b.rank);
    table = [{ att: bHand.shift(), def: null }];
    renderDurak('Отбивайся или нажми Беру!');
  }
}