import { storage } from './storage.js';
import { QuizEngine } from './quiz-engine.js';
import { catalog, buy, canRetry } from './unlockables.js';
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
  allQuestions = [...allQuestions.filter((question) => !saved.customQuestions.some((custom) => custom.id === question.id)), ...saved.customQuestions];
  engine?.setQuestions(allQuestions);
  renderSubjects();
  renderQuestion();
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
  solvedTotal.textContent = String(state.answeredIds.length);
  streakTotal.textContent = String(engine?.getStreak() ?? 0);
  const progress = engine?.getProgress() ?? 0;
  document.querySelector('#progress-bar').style.width = `${progress}%`;
  document.querySelector('#progress-percent').textContent = `${progress}%`;
  document.querySelector('#progress-caption').textContent = `${state.answeredIds.length} soal dijawab`;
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

function submitAnswer() {
  const result = engine.submit(selectedAnswer);
  if (!result.question) return notify(result.feedback);
  if (result.feedback.startsWith('Tulis atau pilih')) return notify(result.feedback);
  questionCard.classList.remove('is-correct', 'is-incorrect');
  questionCard.classList.add(result.correct ? 'is-correct' : 'is-incorrect');
  document.querySelector('#result-title').textContent = result.correct ? 'Jawaban tepat' : 'Jawaban belum tepat';
  document.querySelector('#result-symbol').textContent = result.correct ? '✓' : '↗';
  document.querySelector('#result-symbol').style.color = result.correct ? '#45ac91' : '#c08a36';
  document.querySelector('#result-symbol').style.background = result.correct ? '#e8f8f2' : '#fff4df';
  document.querySelector('#result-symbol').classList.toggle('is-incorrect', !result.correct);
  const feedback = result.earned
    ? `${result.feedback} Kamu mendapat ${result.earned} poin${engine.challengeMode ? ' (bonus tantangan)' : ''}.`
    : result.correct && result.customQuestion
      ? `${result.feedback} Soal kustom tidak memberikan poin.`
      : result.correct ? `${result.feedback} Hadiah poin untuk soal ini sudah pernah diambil.` : result.feedback;
  document.querySelector('#result-message').textContent = feedback;
  const explanation = document.querySelector('#result-explanation');
  explanation.replaceChildren(el('strong', 'Pembahasan'), el('p', result.question.explanation));
  if (result.question.type === 'mcq') {
    const correctId = result.question.answer ?? result.question.options[result.question.correctIndex]?.id;
    const correctOption = result.question.options.find((option) => option.id === correctId);
    if (correctOption) explanation.append(el('p', `Jawaban benar: ${correctOption.text}`, 'answer-reveal'));
  }
  explanation.classList.remove('is-entering');
  requestAnimationFrame(() => explanation.classList.add('is-entering'));
  appendImage(explanation, result.question.explanationImage, 'Ilustrasi pembahasan');
  resultDialog.showModal();
  updateStats(result.earned);
}

function renderShop() {
  const container = document.querySelector('#shop-items');
  container.replaceChildren();
  for (const item of catalog) {
    const card = el('article', undefined, 'shop-item');
    card.dataset.itemId = item.id;
    card.append(el('div', item.icon, 'shop-icon'), el('h2', item.name), el('p', item.description));
    const footer = el('div', undefined, 'shop-price');
    footer.append(el('span', `${item.price} poin`));
    const unlocked = storage.isUnlocked(item.id);
    const isActiveTheme = item.kind === 'theme' && storage.getState().theme === item.theme;
    const label = item.kind === 'theme' && unlocked ? (isActiveTheme ? 'Digunakan' : 'Gunakan') : unlocked ? 'Terbuka' : 'Buka';
    const button = el('button', label, 'button button-primary');
    button.type = 'button';
    if (unlocked && item.kind !== 'hint-pack') button.disabled = item.kind !== 'theme' || isActiveTheme;
    button.addEventListener('click', () => {
      if (item.kind === 'theme' && storage.isUnlocked(item.id)) {
        applyTheme(item.theme);
        notify(`${item.name} sedang digunakan.`);
      } else {
        const result = buy(item.id);
        notify(result.message);
        if (result.success && item.kind === 'theme') applyTheme(item.theme);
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
    if (canRetry()) {
      const retry = el('button', 'Coba ulang soal ini', 'button button-secondary');
      retry.type = 'button';
      retry.addEventListener('click', () => {
        engine.setFilters({ jenjang: 'all', mapel: 'all', type: 'all' });
        engine.current = question;
        navigate('quiz');
        renderQuestion();
      });
      card.append(retry);
    }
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
  for (const section of document.querySelectorAll('.view')) {
    const active = section.id === `view-${view}`;
    section.classList.toggle('is-visible', active);
    section.hidden = !active;
  }
  for (const button of document.querySelectorAll('.nav-link')) button.classList.toggle('is-active', button.dataset.view === view);
  if (view === 'shop') renderShop();
  if (view === 'mistakes') renderMistakes();
  if (view === 'quiz') renderQuestion();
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
      engine.next();
      renderQuestion();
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
  renderQuestion();
} catch (error) {
  console.error('Aplikasi tidak dapat memuat bank soal.', error);
  questionCard.replaceChildren(el('p', `Bank soal gagal dimuat. Jalankan aplikasi melalui server statis (misalnya GitHub Pages), bukan dengan membuka file HTML langsung. Detail: ${error.message}`, 'empty-state'));
}

for (const button of document.querySelectorAll('[data-view]')) {
  button.addEventListener('click', () => navigate(button.dataset.view));
}
document.querySelector('#quiz-filters').addEventListener('change', () => {
  engine.setFilters({
    jenjang: document.querySelector('#filter-grade').value,
    mapel: document.querySelector('#filter-subject').value,
    type: document.querySelector('#filter-type').value,
  });
  renderQuestion();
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
  engine.next();
  renderQuestion();
  startTimer();
});
document.querySelector('#result-dialog').addEventListener('close', () => {
  if (!resultDialog.returnValue) return;
});
