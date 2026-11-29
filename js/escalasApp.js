
// ─── SCALES ───────────────────────────────────────────────────────────────────
// Intervalos en semitonos desde la tónica (ascendente)
// La bajada es el espejo exacto salvo indicación contraria
const SCALES = [
  {
    name: "Escala Mayor",
    intervals: [0,2,4,5,7,9,11,12]
    // Baja: igual (espejo)
  },
  {
    name: "Escala Mayor Artificial",
    // Mayor con 6° descendido ½ tono → salto aumentado entre 6° y 7° (como menor armónica)
    intervals: [0,2,4,5,7,8,11,12]
    // Baja: igual (espejo)
  },
  {
    name: "Escala Menor Antigua",
    intervals: [0,2,3,5,7,8,10,12]  // menor natural
    // Baja: igual (espejo)
  },
  {
    name: "Escala Menor Armónica",
    intervals: [0,2,3,5,7,8,11,12]  // 7° ascendido
    // Baja: igual (espejo)
  },
  {
    name: "Escala Menor Melódica",
    // Sube con 6° y 7° ascendidos, baja como menor natural
    intervals:     [0,2,3,5,7,9,11,12],
    descIntervals: [10,8,7,5,3,2,0]  // baja como menor natural, sin repetir tónica alta
  },
  {
    name: "Escala Menor Bachiana",
    // Sube y baja igual: menor con 6° y 7° ascendidos (melódica en ambas direcciones)
    intervals: [0,2,3,5,7,9,11,12]
    // Baja: igual (espejo)
  }
];

// ─── AUDIO ────────────────────────────────────────────────────────────────────
let audioCtx = null;

function getCtx() {
  if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  return audioCtx;
}

function noteFreq(midi) {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

function playNote(ctx, freq, startTime, duration) {
  const osc  = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.type = 'triangle';
  osc.frequency.value = freq;

  // Usamos un valor mínimo distinto de cero para exponentialRamp (no acepta 0)
  const minGain   = 0.0001;
  const peakGain  = 0.28;
  const attackTime = 0.06;   // fade-in más largo y suave
  const releaseStart = startTime + duration - 0.08;  // empieza a bajar antes del final
  const releaseEnd   = startTime + duration + 0.04;  // termina después, ya en silencio

  gain.gain.setValueAtTime(minGain, startTime);
  gain.gain.exponentialRampToValueAtTime(peakGain, startTime + attackTime);
  gain.gain.setValueAtTime(peakGain, releaseStart);
  gain.gain.exponentialRampToValueAtTime(minGain, releaseEnd);

  osc.start(startTime);
  osc.stop(releaseEnd + 0.01);  // se corta después de que el gain ya llegó a cero
}

function buildScaleNotes(scale, rootMidi) {
  const asc = scale.intervals.map(i => rootMidi + i);
  let desc;
  if (scale.descIntervals) {
    desc = scale.descIntervals.map(i => rootMidi + i);
  } else {
    // Espejo: baja igual que subió, sin repetir la nota del tope
    desc = [...asc].reverse().slice(1);
  }
  return [...asc, ...desc];
}

async function playSoundSequence(notes) {
  const ctx   = getCtx();
  if (ctx.state === 'suspended') await ctx.resume();
  const noteDur = 0.38;
  const gap     = 0.42;
  const start   = ctx.currentTime + 0.1;
  notes.forEach((midi, i) => playNote(ctx, noteFreq(midi), start + i * gap, noteDur));
  return notes.length * gap * 1000 + 200;
}

// ─── GAME STATE ───────────────────────────────────────────────────────────────
let currentScale = null;
let currentRoot  = null;
let listenCount  = 0;
let answered     = false;
let isPlaying    = false;
let scores = { correct: 0, wrong: 0, round: 1 };

// C4=60, D4=62, E4=64, F4=65, G4=67, A4=69
const ROOTS = [60, 62, 64, 65, 67, 69];

function pickRandom(arr) { return arr[Math.floor(Math.random() * arr.length)]; }

function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function initRound() {
  currentScale = pickRandom(SCALES);
  currentRoot  = pickRandom(ROOTS);
  listenCount  = 0;
  answered     = false;
  isPlaying    = false;

  ['d1','d2','d3'].forEach(id => document.getElementById(id).classList.remove('used'));
  const btn = document.getElementById('btnPlay');
  btn.disabled = false;
  btn.innerHTML = `<svg viewBox="0 0 24 24" style="width:16px;height:16px;fill:currentColor"><path d="M8 5v14l11-7z"/></svg> Escuchar escala`;
  document.getElementById('resultBanner').className = 'result-banner';
  document.getElementById('btnNext').classList.remove('visible');
  document.getElementById('warnListen').classList.remove('visible');
  document.getElementById('playingAnim').style.display = 'none';

  renderAnswers();
  updateStats();
}

function renderAnswers() {
  const grid    = document.getElementById('answersGrid');
  const options = shuffle(SCALES);
  grid.innerHTML = '';
  options.forEach(scale => {
    const btn = document.createElement('button');
    btn.className   = 'btn-answer';
    btn.textContent = scale.name;
    btn.dataset.name = scale.name;
    btn.onclick = () => submitAnswer(scale.name, btn);
    grid.appendChild(btn);
  });
}

async function playScale() {
  if (isPlaying || listenCount >= 3) return;
  isPlaying = true;

  const btnPlay = document.getElementById('btnPlay');
  const anim    = document.getElementById('playingAnim');
  btnPlay.disabled = true;
  anim.style.display = 'inline-flex';
  btnPlay.innerHTML = `<svg viewBox="0 0 24 24" style="width:16px;height:16px;fill:currentColor"><path d="M8 5v14l11-7z"/></svg> Reproduciendo…`;

  const notes = buildScaleNotes(currentScale, currentRoot);
  const dur   = await playSoundSequence(notes);

  setTimeout(() => {
    listenCount++;
    const dots = ['d1','d2','d3'];
    document.getElementById(dots[listenCount - 1]).classList.add('used');

    isPlaying = false;
    anim.style.display = 'none';

    if (listenCount < 3 && !answered) {
      btnPlay.disabled = false;
      btnPlay.innerHTML = `<svg viewBox="0 0 24 24" style="width:16px;height:16px;fill:currentColor"><path d="M8 5v14l11-7z"/></svg> Escuchar escala`;
    } else {
      btnPlay.disabled = true;
      btnPlay.innerHTML = `<svg viewBox="0 0 24 24" style="width:16px;height:16px;fill:currentColor"><path d="M8 5v14l11-7z"/></svg> Sin escuchas restantes`;
    }
  }, dur);
}

function submitAnswer(name, btn) {
  if (answered) return;
  if (listenCount === 0) {
    document.getElementById('warnListen').classList.add('visible');
    return;
  }

  document.getElementById('warnListen').classList.remove('visible');
  answered = true;
  document.getElementById('btnPlay').disabled = true;
  document.querySelectorAll('.btn-answer').forEach(b => b.disabled = true);

  const correct = name === currentScale.name;

  if (correct) {
    btn.classList.add('correct');
    scores.correct++;
    showResult(true, currentScale.name);
  } else {
    btn.classList.add('wrong');
    scores.wrong++;
    document.querySelectorAll('.btn-answer').forEach(b => {
      if (b.dataset.name === currentScale.name) b.classList.add('reveal');
    });
    showResult(false, currentScale.name);
  }

  updateStats();
  document.getElementById('btnNext').classList.add('visible');
}

function showResult(correct, scaleName) {
  const banner = document.getElementById('resultBanner');
  document.getElementById('resultIcon').textContent  = correct ? '✓' : '✗';
  document.getElementById('resultTitle').textContent = correct ? '¡Correcto!' : 'Incorrecto';
  document.getElementById('resultDesc').textContent  = `Era la ${scaleName}.`;
  banner.className = 'result-banner ' + (correct ? 'correct' : 'wrong');
}

function nextRound() {
  scores.round++;
  initRound();
}

function updateStats() {
  document.getElementById('scoreCorrect').textContent = scores.correct;
  document.getElementById('scoreWrong').textContent   = scores.wrong;
  document.getElementById('scoreRound').textContent   = scores.round;
}

initRound();
