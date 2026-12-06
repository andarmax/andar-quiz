import { storage } from './storage.js';
import { QuizEngine } from './quiz-engine.js';
import { catalog, buy, canRetry } from './unlockables.js';
import { sound } from './sound.js';
import './builder.js';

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

function el(tag, text, className) {
  const element = document.createElement(tag);
  if (text !== undefined) element.textContent = text;
  if (className) element.className = className;
  return element;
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
    answerInput.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') submitAnswer();
    });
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
  updateStats(result.earned);
}

function submitAnswer() {
  presentResult(engine.submit(selectedAnswer));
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
  document.querySelector('#retry-wrong').disabled = summary.wrongIds.length === 0;
  navigate('summary');
  sound.play('session');
}

function renderShop() {
  const container = document.querySelector('#shop-items');
  container.replaceChildren();
  for (const item of catalog) {
    const card = el('article', undefined, 'shop-item');
    card.dataset.itemId = item.id;
    const icon = el('div', item.id === 'mistake-retry' ? undefined : item.icon, 'shop-icon');
    if (item.id === 'mistake-retry') {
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
      icon.append(svg);
    }
    card.append(icon, el('h2', item.name), el('p', item.description));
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
document.querySelector('#quiz-filters').addEventListener('change', () => {
  window.clearInterval(timerHandle);
  const previous = engine.sessionSummary();
  const hasAnswers = previous.totalAnswers > 0;
  if (hasAnswers) {
    previous.complete = true;
    engine.endSession();
  }
  engine.setFilters({
    jenjang: document.querySelector('#filter-grade').value,
    mapel: document.querySelector('#filter-subject').value,
    type: document.querySelector('#filter-type').value,
  });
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

if ('serviceWorker' in navigator && window.isSecureContext) {
  navigator.serviceWorker.getRegistration('./')
    .then((registration) => registration ?? navigator.serviceWorker.register('./sw.js', { scope: './' }))
    .catch((error) => console.error('Service Worker tidak dapat didaftarkan.', error));
}
