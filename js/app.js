import { storage } from './storage.js';
import { QuizEngine } from './quiz-engine.js';
import { catalog, buy, canRetry } from './unlockables.js';
import { sound } from './sound.js';
import { decodeSharedQuestions } from './builder.js';

const questionCard = document.querySelector('#question-card');
const pointsTotal = document.querySelector('#points-total');
const solvedTotal = document.querySelector('#solved-total');
const streakTotal = document.querySelector('#streak-total');
const toast = document.querySelector('#toast');
const resultDialog = document.querySelector('#result-dialog');
let engine;
let allQuestions = [];
let selectedAnswer = '';
let timerHandle = null;
let toastHandle = null;
let latestSummary = null;
let deferredInstallPrompt = null;

function el(tag, text, className) {
  const element = document.createElement(tag);
  if (text !== undefined) element.textContent = text;
  if (className) element.className = className;
  return element;
}

function createShopIcon(item) {
  const wrapper = el('div', undefined, 'shop-icon');
  const shapes = {
    waves: [
      ['path', { d: 'M3 9c2.5-2 5-2 7.5 0s5 2 7.5 0 5-2 7.5 0M3 16c2.5-2 5-2 7.5 0s5 2 7.5 0 5-2 7.5 0', fill: 'none' }],
    ],
    sunset: [
      ['path', { d: 'M4 19h16M6 17a6 6 0 0 1 12 0M12 4v3M5.8 8l2.1 2.1M18.2 8l-2.1 2.1', fill: 'none' }],
    ],
    moon: [
      ['path', { d: 'M19 15.5A8 8 0 0 1 8.5 5a8 8 0 1 0 10.5 10.5Z', fill: 'none' }],
      ['path', { d: 'M17.5 4v3M16 5.5h3M21 10v2M20 11h2', fill: 'none' }],
    ],
    grid: [
      ['path', { d: 'M4 4h16v16H4zM9.3 4v16M14.7 4v16M4 9.3h16M4 14.7h16', fill: 'none' }],
    ],
    board: [
      ['rect', { x: '4', y: '4', width: '16', height: '12', rx: '1.5', fill: 'none' }],
      ['path', { d: 'M8 21h8M10 16v5M14 16v5M7 12l3-3 2 2 4-4', fill: 'none' }],
    ],
  };
  const themeShape = item.kind === 'theme' ? shapes[item.icon] : null;
  if (themeShape) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    for (const [tag, attributes] of themeShape) {
      const shape = document.createElementNS('http://www.w3.org/2000/svg', tag);
      for (const [name, value] of Object.entries(attributes)) shape.setAttribute(name, value);
      shape.setAttribute('stroke', 'currentColor');
      shape.setAttribute('stroke-width', '1.7');
      shape.setAttribute('stroke-linecap', 'round');
      shape.setAttribute('stroke-linejoin', 'round');
      svg.append(shape);
    }
    wrapper.append(svg);
  } else if (item.id === 'mistake-retry') {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', 'M20 7v5h-5M20 12a8 8 0 1 1-2.34-5.66L20 9');
    path.setAttribute('fill', 'none');
    path.setAttribute('stroke', 'currentColor');
    path.setAttribute('stroke-linecap', 'round');
    path.setAttribute('stroke-linejoin', 'round');
    path.setAttribute('stroke-width', '1.8');
    svg.append(path);
    wrapper.append(svg);
  } else {
    wrapper.textContent = item.icon;
  }
  return wrapper;
}

function safeImagePath(value) {
  return typeof value === 'string'
    && /^assets\/images\/[a-zA-Z0-9/_-]+\.(?:svg|webp|png|jpe?g)$/i.test(value)
    && !value.includes('..');
}

function appendImage(parent, path, alt) {
  if (!safeImagePath(path)) return;
  const image = document.createElement('img');
  image.className = 'question-image';
  image.src = path;
  image.alt = alt;
  image.addEventListener('error', () => {
    image.alt = `${alt} (gambar tidak dapat dimuat)`;
    image.classList.add('image-error');
  }, { once: true });
  parent.append(image);
}

function notify(message) {
  toast.textContent = message;
  toast.classList.add('is-visible');
  window.clearTimeout(toastHandle);
  toastHandle = window.setTimeout(() => toast.classList.remove('is-visible'), 2800);
}

function handleSharedQuestions() {
  const url = new URL(window.location.href);
  const token = url.searchParams.get('soal');
  if (!token) return;
  url.searchParams.delete('soal');
  window.history.replaceState(null, '', url);
  try {
    const questions = decodeSharedQuestions(token);
    if (!window.confirm(`Tautan ini berisi ${questions.length} soal. Impor ke penyimpanan lokal?`)) {
      notify('Impor paket soal dibatalkan.');
      return;
    }
    const imported = storage.importCustomQuestions(questions);
    notify(`${imported} soal berhasil ditambahkan ke Pembuat soal.`);
  } catch (error) {
    notify(`Tautan soal tidak valid: ${error.message}`);
  }
}

document.addEventListener('andar-quiz:toast', (event) => notify(event.detail));
document.addEventListener('andar-quiz:questions-updated', () => {
  const saved = storage.getState();
  allQuestions = [...allQuestions.filter((question) => !question.id.startsWith('custom-')), ...saved.customQuestions];
  engine?.setQuestions(allQuestions);
  renderSubjects();
  engine?.setFilters({
    jenjang: document.querySelector('#filter-grade').value,
    mapel: document.querySelector('#filter-subject').value,
    type: document.querySelector('#filter-type').value,
  });
  renderQuestion();
  renderShop();
});

document.addEventListener('andar-quiz:state-restored', () => {
  const saved = storage.getState();
  applyTheme(saved.theme);
  updateSoundToggle();
  allQuestions = [...allQuestions.filter((question) => !saved.customQuestions.some((custom) => custom.id === question.id)), ...saved.customQuestions];
  engine.setQuestions(allQuestions);
  renderSubjects();
  renderQuestion();
  renderShop();
  renderMistakes();
  updateStats();
});

function updateStats(pointsEarned = 0) {
  const state = storage.getState();
  pointsTotal.textContent = String(state.points);
  if (pointsEarned > 0) {
    const scorePill = document.querySelector('.score-pill');
    scorePill.classList.remove('is-updating');
    requestAnimationFrame(() => scorePill.classList.add('is-updating'));
    window.setTimeout(() => scorePill.classList.remove('is-updating'), 240);
    const reward = el('span', `+${pointsEarned} poin`, 'points-float');
    reward.setAttribute('aria-hidden', 'true');
    scorePill.append(reward);
    window.setTimeout(() => reward.remove(), 850);
  }
  solvedTotal.textContent = String(state.correctIds.length);
  document.querySelector('#best-streak').textContent = String(state.highestStreak);
  const hintStock = state.unlocked.includes('hint-pack') ? 1 : 0;
  document.querySelector('#hint-stock').textContent = String(hintStock);
  document.querySelector('#hint-shop-link').hidden = hintStock > 0;
  streakTotal.textContent = String(engine?.getStreak() ?? 0);
  const progress = engine?.getProgress() ?? 0;
  document.querySelector('#progress-bar').style.width = `${progress}%`;
  document.querySelector('#progress-percent').textContent = `${progress}%`;
  document.querySelector('#progress-caption').textContent = `${state.correctIds.length} soal dipahami`;
}

function renderQuestion() {
  const question = engine.getCurrent();
  selectedAnswer = '';
  questionCard.classList.remove('is-correct', 'is-incorrect');
  questionCard.replaceChildren();
  if (!question) {
    const empty = el('div', undefined, 'empty-state');
    empty.append(el('strong', 'Tidak ada soal yang cocok dengan filter.'));
    empty.append(el('p', 'Ubah jenjang, mata pelajaran, atau tipe soal.'));
    questionCard.append(empty);
    updateStats();
    return;
  }
  const pool = engine.getPool();
  const meta = el('div', undefined, 'question-meta');
  meta.append(
    el('span', question.jenjang, 'meta-tag'),
    el('span', question.mapel, 'meta-tag mint'),
    el('span', question.type === 'mcq' ? 'Pilihan ganda' : 'Isian', 'question-type'),
  );
  const questionNumber = el('span', `${pool.findIndex((item) => item.id === question.id) + 1} dari ${pool.length}`, 'question-count');
  meta.append(questionNumber);
  if (engine.challengeMode) meta.append(el('span', `${engine.getTimeLeft()} dtk`, 'meta-tag challenge-timer'));
  questionCard.append(meta, el('h3', question.question, 'question-text'));
  appendImage(questionCard, question.image, question.imageAlt ?? `Ilustrasi soal ${question.id}`);

  if (question.type === 'mcq') {
    const options = el('div', undefined, 'answer-options');
    for (const option of question.options) {
      const choice = el('button', undefined, 'answer-choice');
      choice.type = 'button';
      choice.dataset.optionId = option.id;
      const correctId = question.answer ?? question.options[question.correctIndex]?.id;
      choice.dataset.correct = String(option.id === correctId);
      choice.setAttribute('aria-pressed', 'false');
      choice.append(el('span', option.id, 'choice-letter'), el('span', option.text));
      choice.addEventListener('click', () => {
        selectedAnswer = option.id;
        for (const sibling of options.children) {
          sibling.classList.remove('is-selected');
          sibling.setAttribute('aria-pressed', 'false');
        }
        choice.classList.add('is-selected');
        choice.setAttribute('aria-pressed', 'true');
      });
      options.append(choice);
    }
    questionCard.append(options);
  } else {
    const answerInput = document.createElement('input');
    answerInput.className = 'answer-input';
    answerInput.type = 'text';
    answerInput.autocomplete = 'off';
    answerInput.setAttribute('aria-label', 'Jawabanmu');
    answerInput.placeholder = 'Ketik jawabanmu di sini…';
    answerInput.addEventListener('input', () => { selectedAnswer = answerInput.value; });
    questionCard.append(answerInput);
  }

  const actions = el('div', undefined, 'question-actions');
  const submit = el('button', 'Periksa jawaban', 'button button-primary');
  submit.type = 'button';
  submit.addEventListener('click', submitAnswer);
  const hint = el('button', 'Lihat petunjuk', 'button hint-button');
  hint.type = 'button';
  hint.addEventListener('click', () => {
    const result = engine.getHint();
    if (!result.success) {
      notify(result.message);
      return;
    }
    const feedback = questionCard.querySelector('.question-feedback') ?? el('p', undefined, 'question-feedback');
    feedback.textContent = result.text;
    if (!feedback.isConnected) questionCard.append(feedback);
    updateStats();
  });
  actions.append(submit, hint);
  questionCard.append(actions);
  updateStats();
}

function presentResult(result) {
  if (!result.question) return notify(result.feedback);
  if (result.feedback.startsWith('Tulis atau pilih')) return notify(result.feedback);
  window.clearInterval(timerHandle);
  questionCard.classList.remove('is-correct', 'is-incorrect');
  questionCard.classList.add(result.correct ? 'is-correct' : 'is-incorrect');
  document.querySelector('#result-title').textContent = result.correct ? 'Jawaban tepat' : 'Jawaban belum tepat';
  document.querySelector('#result-symbol').textContent = result.correct ? '✓' : '↗';
  document.querySelector('#result-symbol').style.color = result.correct ? '#45ac91' : '#c08a36';
  document.querySelector('#result-symbol').style.background = result.correct ? '#e8f8f2' : '#fff4df';
  document.querySelector('#result-symbol').classList.toggle('is-incorrect', !result.correct);
  sound.play(result.correct ? 'correct' : 'incorrect');
  const feedback = result.earned
    ? `${result.feedback} Kamu mendapat ${result.earned} poin${engine.challengeMode ? ' (bonus tantangan)' : ''}.`
    : result.correct && result.customQuestion
      ? `${result.feedback} Soal kustom tidak memberikan poin.`
      : result.correct ? `${result.feedback} Hadiah poin untuk soal ini sudah pernah diambil.` : result.feedback;
  document.querySelector('#result-message').textContent = feedback;
  const correctAnswer = result.question.type === 'mcq'
    ? result.question.options.find((option) => option.id === (result.question.answer ?? result.question.options[result.question.correctIndex]?.id))?.text
    : result.question.acceptedAnswers?.[0];
  const answerReveal = document.querySelector('#result-correct-answer');
  answerReveal.textContent = correctAnswer ? `Jawaban yang benar: ${correctAnswer}` : '';
  answerReveal.hidden = !correctAnswer;
  const explanation = document.querySelector('#result-explanation');
  explanation.replaceChildren(el('strong', 'Pembahasan'), el('p', result.question.explanation));
  explanation.classList.remove('is-entering');
  requestAnimationFrame(() => explanation.classList.add('is-entering'));
  appendImage(explanation, result.question.explanationImage, 'Ilustrasi pembahasan');
  document.querySelector('#result-next').textContent = result.sessionComplete ? 'Lihat ringkasan sesi' : 'Lanjutkan';
  resultDialog.showModal();
  document.querySelector('#result-title').focus({ preventScroll: true });
  updateStats(result.earned);
}

function submitAnswer() {
  const result = engine.submit(selectedAnswer);
  if (!result.question) {
    notify(result.feedback);
    return;
  }
  presentResult(result);
}

function renderSessionSummary(summary) {
  latestSummary = summary;
  document.querySelector('#summary-caption').textContent = `${summary.totalAnswers} jawaban tercatat dalam sesi ini.`;
  const stats = document.querySelector('#summary-stats');
  stats.replaceChildren();
  const metrics = [
    ['Benar', summary.correct],
    ['Salah', summary.incorrect],
    ['Akurasi', `${summary.accuracy}%`],
    ['Poin sesi', summary.pointsEarned],
    ['Streak tertinggi', summary.highestStreak],
  ];
  for (const [label, value] of metrics) {
    const item = el('div', undefined, 'summary-stat');
    item.append(el('span', label), el('strong', String(value)));
    stats.append(item);
  }
  const breakdown = document.querySelector('#summary-breakdown');
  breakdown.replaceChildren();
  if (!summary.breakdown.length) {
    breakdown.append(el('p', 'Belum ada jawaban untuk dirinci.', 'empty-state'));
  }
  for (const group of summary.breakdown) {
    const row = el('div', undefined, 'summary-row');
    row.append(
      el('span', `${group.jenjang} · ${group.mapel}`),
      el('strong', `${group.correct} benar · ${group.incorrect} salah · ${group.accuracy}%`),
    );
    breakdown.append(row);
  }
  renderSessionHistory();
  document.querySelector('#retry-wrong').disabled = summary.wrongIds.length === 0;
  navigate('summary');
  sound.play('session');
}

function renderSessionHistory() {
  const list = document.querySelector('#session-history-list');
  const history = storage.getState().sessionHistory;
  list.replaceChildren();
  if (!history.length) {
    list.append(el('li', 'Sesi yang selesai akan tercatat di sini.', 'empty-state'));
    return;
  }
  for (const session of history) {
    const row = el('li', undefined, 'session-history-row');
    const date = document.createElement('time');
    date.dateTime = session.date;
    date.textContent = new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short' }).format(new Date(session.date));
    row.append(
      date,
      el('strong', `${session.correct}/${session.total} benar`),
      el('span', `${session.accuracy}%`),
      el('span', `${session.points} poin`),
    );
    list.append(row);
  }
}

function renderShop() {
  const container = document.querySelector('#shop-items');
  container.replaceChildren();
  for (const item of catalog) {
    const card = el('article', undefined, 'shop-item');
    card.dataset.itemId = item.id;
    card.append(createShopIcon(item), el('h2', item.name), el('p', item.description));
    const footer = el('div', undefined, 'shop-price');
    footer.append(el('span', `${item.price} poin`));
    const unlocked = storage.isUnlocked(item.id);
    const isActiveTheme = item.kind === 'theme' && storage.getState().theme === item.theme;
    const label = item.kind === 'hint-pack'
      ? unlocked ? 'Stok tersedia' : 'Beli satu'
      : item.kind === 'theme' && unlocked ? (isActiveTheme ? 'Digunakan' : 'Gunakan') : unlocked ? 'Terbuka' : 'Buka';
    const button = el('button', label, 'button button-primary');
    button.type = 'button';
    if (item.kind === 'hint-pack') button.disabled = unlocked;
    if (unlocked && item.kind !== 'hint-pack') button.disabled = item.kind !== 'theme' || isActiveTheme;
    button.addEventListener('click', () => {
      if (item.kind === 'theme' && storage.isUnlocked(item.id)) {
        applyTheme(item.theme);
        notify(`${item.name} sedang digunakan.`);
      } else {
        const result = buy(item.id);
        notify(result.message);
        if (result.success && item.kind === 'theme') applyTheme(item.theme);
        if (result.success) sound.play('unlock');
        renderShop();
        if (result.success) document.querySelector(`[data-item-id="${item.id}"]`)?.classList.add('is-unlocked');
        updateStats();
      }
    });
    footer.append(button);
    card.append(footer);
    container.append(card);
  }
}

function applyTheme(theme) {
  document.body.dataset.theme = theme === 'default' ? '' : theme;
  storage.setTheme(theme);
}

function renderMistakes() {
  const container = document.querySelector('#mistake-list');
  const mistakes = storage.getState().mistakes;
  container.replaceChildren();
  if (!mistakes.length) {
    container.append(el('p', 'Belum ada jawaban salah untuk diulas.', 'empty-state'));
    return;
  }
  for (const mistake of mistakes) {
    const question = mistake.question;
    const card = el('article', undefined, 'mistake-item');
    card.append(el('div', `${question.jenjang} · ${question.mapel} · ${question.type === 'mcq' ? 'Pilihan ganda' : 'Isian'}`, 'question-meta'));
    card.append(el('h2', question.question));
    card.append(el('p', `Jawabanmu: ${mistake.answer || '—'}`, 'mistake-answer'));
    card.append(el('p', `Pembahasan: ${question.explanation}`));
    const retry = el('button', 'Coba ulang', 'button button-secondary');
    retry.type = 'button';
    retry.addEventListener('click', () => {
      if (!canRetry()) {
        notify('Buka akses “Ulangi soal keliru” di Toko poin untuk mengerjakannya kembali.');
        navigate('shop');
        return;
      }
      engine.setFilters({ jenjang: 'all', mapel: 'all', type: 'all' });
      engine.beginSession([question.id], true);
      navigate('quiz');
      startTimer();
    });
    card.append(retry);
    container.append(card);
  }
}

function renderSubjects() {
  const select = document.querySelector('#filter-subject');
  const current = select.value;
  select.replaceChildren();
  select.append(new Option('Semua mata pelajaran', 'all'));
  [...new Set(allQuestions.map((question) => question.mapel))].sort().forEach((subject) => select.append(new Option(subject, subject)));
  select.value = [...select.options].some((option) => option.value === current) ? current : 'all';
}

function navigate(view) {
  if (view !== 'quiz') window.clearInterval(timerHandle);
  for (const section of document.querySelectorAll('.view')) {
    const active = section.id === `view-${view}`;
    section.classList.toggle('is-visible', active);
    section.hidden = !active;
  }
  for (const button of document.querySelectorAll('.nav-link')) button.classList.toggle('is-active', button.dataset.view === view);
  if (view === 'shop') renderShop();
  if (view === 'mistakes') renderMistakes();
  if (view === 'quiz') renderQuestion();
  sound.play('click');
  const scrollBehavior = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
  window.scrollTo({ top: 0, behavior: scrollBehavior });
}

function startTimer() {
  window.clearInterval(timerHandle);
  if (!engine.challengeMode) return;
  timerHandle = window.setInterval(() => {
    const timer = questionCard.querySelector('.challenge-timer');
    if (!timer) return;
    timer.textContent = `${engine.getTimeLeft()} dtk`;
    if (engine.getTimeLeft() === 0) {
      window.clearInterval(timerHandle);
      notify('Waktu habis. Soal berikutnya dimuat.');
      presentResult(engine.submit('waktu habis'));
    }
  }, 250);
}

async function loadQuestions() {
  const paths = ['data/questions-sd.json', 'data/questions-smp.json', 'data/questions-sma.json'];
  const banks = await Promise.all(paths.map(async (path) => {
    const response = await fetch(path);
    if (!response.ok) throw new Error(`Bank soal ${path} tidak dapat dimuat (${response.status}).`);
    const data = await response.json();
    if (!Array.isArray(data)) throw new Error(`Bank soal ${path} harus berupa array JSON.`);
    return data;
  }));
  return banks.flat();
}

try {
  allQuestions = await loadQuestions();
  handleSharedQuestions();
  const saved = storage.getState();
  allQuestions = [...allQuestions, ...saved.customQuestions];
  engine = new QuizEngine(allQuestions);
  renderSubjects();
  applyTheme(saved.theme);
  updateSoundToggle();
  renderQuestion();
} catch (error) {
  console.error('Aplikasi tidak dapat memuat bank soal.', error);
  questionCard.replaceChildren(el('p', `Bank soal gagal dimuat. Jalankan aplikasi melalui server statis (misalnya GitHub Pages), bukan dengan membuka file HTML langsung. Detail: ${error.message}`, 'empty-state'));
}

for (const button of document.querySelectorAll('[data-view]')) {
  button.addEventListener('click', () => {
    navigate(button.dataset.view);
    if (button.dataset.view === 'quiz') startTimer();
  });
}
document.querySelector('#quiz-filters').addEventListener('change', (event) => {
  window.clearInterval(timerHandle);
  const previous = engine.sessionSummary();
  const hasAnswers = previous.totalAnswers > 0;
  if (hasAnswers) {
    previous.complete = true;
    engine.endSession();
  }
  if (event.target.id === 'session-length') {
    engine.setSessionLength(event.target.value);
  } else {
    engine.setFilters({
      jenjang: document.querySelector('#filter-grade').value,
      mapel: document.querySelector('#filter-subject').value,
      type: document.querySelector('#filter-type').value,
    });
  }
  if (hasAnswers) renderSessionSummary(previous);
  else {
    renderQuestion();
    startTimer();
  }
});
document.querySelector('#mode-toggle').addEventListener('click', (event) => {
  const enabled = event.currentTarget.getAttribute('aria-pressed') !== 'true';
  engine.setChallengeMode(enabled);
  event.currentTarget.setAttribute('aria-pressed', String(enabled));
  event.currentTarget.querySelector('span').textContent = enabled ? '●' : '○';
  renderQuestion();
  startTimer();
});
document.querySelector('#result-next').addEventListener('click', () => {
  resultDialog.close();
  if (engine.sessionSummary().complete) {
    renderSessionSummary(engine.sessionSummary());
    return;
  }
  engine.next();
  renderQuestion();
  startTimer();
});
resultDialog.addEventListener('cancel', (event) => {
  event.preventDefault();
});

document.addEventListener('keydown', (event) => {
  if (resultDialog.open) {
    if (event.key === 'Enter' || event.key === 'Escape') {
      event.preventDefault();
      event.stopImmediatePropagation();
      document.querySelector('#result-next').click();
    }
    return;
  }
  if (document.querySelector('#view-quiz').hidden || !engine) return;
  const target = event.target instanceof Element ? event.target : null;
  if (target?.closest('textarea, select, [contenteditable="true"]')) return;
  if (target?.closest('input') && engine.getCurrent()?.type !== 'fill') return;
  if (target?.closest('button, a, [role="button"]') && !questionCard.contains(target)) return;
  if (event.key === 'Enter') {
    event.preventDefault();
    event.stopImmediatePropagation();
    submitAnswer();
    return;
  }
  if (engine.getCurrent()?.type !== 'mcq' || !/^[1-4a-d]$/i.test(event.key)) return;
  if (target?.closest('button:not(.answer-choice), a, [role="button"]')) return;
  const index = /^[1-4]$/.test(event.key) ? Number(event.key) - 1 : event.key.toUpperCase().charCodeAt(0) - 65;
  const option = engine.getCurrent().options[index];
  if (!option) return;
  const choice = [...questionCard.querySelectorAll('.answer-choice')]
    .find((button) => button.dataset.optionId === option.id);
  if (!choice) return;
  event.preventDefault();
  choice.click();
});

function updateSoundToggle() {
  const enabled = sound.enabled();
  const toggle = document.querySelector('#sound-toggle');
  toggle.setAttribute('aria-pressed', String(enabled));
  toggle.setAttribute('aria-label', enabled ? 'Matikan suara' : 'Aktifkan suara');
  document.querySelector('#sound-label').textContent = enabled ? 'Suara aktif' : 'Suara bisu';
  document.querySelector('.sound-on-icon').classList.toggle('is-muted', !enabled);
}

document.querySelector('#sound-toggle').addEventListener('click', () => {
  const enabled = !sound.enabled();
  sound.setEnabled(enabled);
  updateSoundToggle();
  if (enabled) sound.play('click');
});

document.querySelector('#end-session').addEventListener('click', () => {
  const summary = engine.sessionSummary();
  if (!summary.totalAnswers) {
    notify('Jawab setidaknya satu soal sebelum mengakhiri sesi.');
    return;
  }
  window.clearInterval(timerHandle);
  renderSessionSummary(engine.endSession());
});

document.querySelector('#retry-wrong').addEventListener('click', () => {
  if (!latestSummary?.wrongIds.length) return;
  document.querySelector('#filter-grade').value = 'all';
  document.querySelector('#filter-subject').value = 'all';
  document.querySelector('#filter-type').value = 'all';
  engine.setFilters({ jenjang: 'all', mapel: 'all', type: 'all' });
  engine.beginSession(latestSummary.wrongIds, true);
  navigate('quiz');
  startTimer();
});

document.querySelector('#new-session').addEventListener('click', () => {
  engine.beginSession();
  navigate('quiz');
  startTimer();
});

document.querySelector('#back-to-filters').addEventListener('click', () => {
  engine.beginSession();
  navigate('quiz');
  startTimer();
  document.querySelector('#filter-grade').focus();
});

document.querySelector('#export-progress').addEventListener('click', () => {
  const blob = new Blob([storage.exportUserProgress()], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `andar-quiz-progres-${new Date().toISOString().slice(0, 10)}.json`;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
});

document.querySelector('#import-progress').addEventListener('change', async (event) => {
  const [file] = event.target.files;
  const message = document.querySelector('#backup-message');
  message.textContent = '';
  if (!file) return;
  try {
    if (file.size > 5 * 1024 * 1024) throw new Error('Ukuran file cadangan melebihi 5 MB.');
    if (!window.confirm('Impor akan mengganti progres, pengaturan, dan soal kustom di perangkat ini. Lanjutkan?')) return;
    storage.importUserProgress(await file.text());
    const restored = storage.getState();
    allQuestions = [...allQuestions.filter((question) => !question.id.startsWith('custom-')), ...restored.customQuestions];
    engine.setQuestions(allQuestions);
    renderSubjects();
    engine.setFilters({
      jenjang: document.querySelector('#filter-grade').value,
      mapel: document.querySelector('#filter-subject').value,
      type: document.querySelector('#filter-type').value,
    });
    applyTheme(restored.theme);
    updateSoundToggle();
    updateStats();
    renderMistakes();
    renderQuestion();
    document.dispatchEvent(new CustomEvent('andar-quiz:state-restored'));
    message.textContent = 'Progres berhasil dipulihkan dari file cadangan.';
    notify('Progres berhasil dipulihkan.');
  } catch (error) {
    message.textContent = `Impor gagal: ${error.message}`;
  } finally {
    event.target.value = '';
  }
});

async function updateOfflineStatus() {
  const status = document.querySelector('#offline-status');
  if (!navigator.onLine) {
    status.textContent = 'Offline';
    status.dataset.state = 'offline';
    return;
  }
  if (!('serviceWorker' in navigator) || !window.isSecureContext) {
    status.textContent = 'Mode offline belum tersedia';
    status.dataset.state = 'unavailable';
    return;
  }
  try {
    const registration = await navigator.serviceWorker.getRegistration();
    if (!navigator.onLine) {
      status.textContent = 'Offline';
      status.dataset.state = 'offline';
      return;
    }
    const ready = Boolean(registration?.active);
    status.textContent = ready ? 'Mode offline siap' : 'Mode offline disiapkan…';
    status.dataset.state = ready ? 'ready' : 'pending';
  } catch (error) {
    status.textContent = 'Mode offline belum siap';
    status.dataset.state = 'unavailable';
    console.error('Status dukungan offline tidak dapat diperiksa.', error);
  }
}

window.addEventListener('online', updateOfflineStatus);
window.addEventListener('offline', updateOfflineStatus);

window.addEventListener('beforeinstallprompt', (event) => {
  event.preventDefault();
  deferredInstallPrompt = event;
  document.querySelector('#install-app').hidden = false;
});

document.querySelector('#install-app').addEventListener('click', async () => {
  if (!deferredInstallPrompt) return;
  try {
    await deferredInstallPrompt.prompt();
    const { outcome } = await deferredInstallPrompt.userChoice;
    notify(outcome === 'accepted' ? 'Aplikasi siap dipasang.' : 'Pemasangan aplikasi dibatalkan.');
  } catch (error) {
    notify(`Dialog pemasangan tidak dapat dibuka: ${error.message}`);
  } finally {
    deferredInstallPrompt = null;
    document.querySelector('#install-app').hidden = true;
  }
});

window.addEventListener('appinstalled', () => {
  deferredInstallPrompt = null;
  document.querySelector('#install-app').hidden = true;
  notify('andar-quiz berhasil dipasang.');
});

if ('serviceWorker' in navigator && window.isSecureContext) {
  navigator.serviceWorker.addEventListener('controllerchange', updateOfflineStatus);
  navigator.serviceWorker.getRegistration()
    .then((registration) => registration ?? navigator.serviceWorker.register('./sw.js', { scope: './' }))
    .then(updateOfflineStatus)
    .catch((error) => {
      console.error('Service Worker tidak dapat didaftarkan.', error);
      updateOfflineStatus();
    });
} else {
  updateOfflineStatus();
}
