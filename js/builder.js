import { storage } from './storage.js';

const form = document.querySelector('#builder-form');
const errorMessage = document.querySelector('#builder-error');
const preview = document.querySelector('#builder-preview');
const mcqFields = document.querySelector('#mcq-builder-fields');
const fillField = document.querySelector('#fill-builder-field');
const customList = document.querySelector('#custom-question-list');
const countLabel = document.querySelector('#custom-count');
const imagePattern = /^assets\/images\/[a-zA-Z0-9/_-]+\.(?:svg|webp|png|jpe?g)$/i;
const symbols = ['²', '³', '√', '×', '÷', '±', '≈', '≠', '≤', '≥', 'π', '°', '₂', '₃', '→'];
let editId = '';
let lastOptionInput = null;

function node(tag, text, className) {
  const element = document.createElement(tag);
  if (text !== undefined) element.textContent = text;
  if (className) element.className = className;
  return element;
}

function safeImagePath(value) {
  return typeof value === 'string' && imagePattern.test(value) && !value.includes('..') ? value : '';
}

function formValues() {
  return Object.fromEntries(new FormData(form).entries());
}

export function validateQuestion(question) {
  if (!question || typeof question !== 'object' || Array.isArray(question)) return 'Setiap soal harus berupa objek.';
  if (typeof question.id !== 'string' || !question.id.trim()) return 'Soal harus memiliki id.';
  if (!['SD', 'SMP', 'SMA'].includes(question.jenjang)) return 'Jenjang harus SD, SMP, atau SMA.';
  if (typeof question.mapel !== 'string' || !question.mapel.trim()) return 'Mata pelajaran wajib diisi.';
  if (!['mcq', 'fill'].includes(question.type)) return 'Tipe soal harus mcq atau fill.';
  if (!Number.isInteger(question.points) || question.points < 1 || question.points > 100) return 'Poin harus berupa bilangan bulat 1–100.';
  if (typeof question.question !== 'string' || !question.question.trim()) return 'Teks pertanyaan wajib diisi.';
  if (typeof question.hint !== 'string' || !question.hint.trim()) return 'Petunjuk wajib diisi.';
  if (typeof question.explanation !== 'string' || !question.explanation.trim()) return 'Pembahasan wajib diisi.';
  if (question.image && !safeImagePath(question.image)) return 'Gambar harus berupa path lokal yang aman di assets/images/.';
  if (question.type === 'mcq') {
    if (!Array.isArray(question.options) || question.options.length !== 4) return 'Pilihan ganda membutuhkan tepat empat opsi.';
    if (!question.options.every((option) => typeof option.id === 'string' && typeof option.text === 'string' && option.text.trim())) return 'Setiap pilihan harus memiliki id dan teks.';
    const correctId = question.answer ?? question.options[question.correctIndex]?.id;
    if (!question.options.some((option) => option.id === correctId)) return 'Jawaban benar harus cocok dengan salah satu pilihan.';
    if (question.correctIndex !== undefined && (!Number.isInteger(question.correctIndex) || question.options[question.correctIndex]?.id !== correctId)) {
      return 'correctIndex harus menunjuk ke pilihan dengan jawaban benar.';
    }
  }
  if (question.type === 'fill' && (!Array.isArray(question.acceptedAnswers) || !question.acceptedAnswers.some((answer) => typeof answer === 'string' && answer.trim()))) {
    return 'Isian membutuhkan minimal satu acceptedAnswer.';
  }
  return '';
}

export function decodeSharedQuestions(token) {
  if (typeof token !== 'string' || !token || token.length > 20000 || !/^[A-Za-z0-9_-]+$/.test(token)) {
    throw new Error('Tautan soal rusak atau terlalu panjang.');
  }
  const base64 = token.replace(/-/g, '+').replace(/_/g, '/');
  const binary = atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, '='));
  const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0));
  const parsed = JSON.parse(new TextDecoder().decode(bytes));
  const questions = Array.isArray(parsed) ? parsed : [parsed];
  if (!questions.length || questions.length > 50) throw new Error('Paket harus berisi 1–50 soal.');
  const ids = new Set();
  for (const question of questions) {
    const invalid = validateQuestion(question);
    if (invalid) throw new Error(invalid);
    if (ids.has(question.id)) throw new Error('Paket memuat ID soal yang berulang.');
    ids.add(question.id);
  }
  return questions;
}

function collectQuestion() {
  const values = formValues();
  const question = {
    id: editId || `custom-${Date.now().toString(36)}`,
    jenjang: values.jenjang,
    mapel: values.mapel.trim(),
    type: values.type,
    points: Number(values.points),
    question: values.question.trim(),
    ...(safeImagePath(values.image.trim()) ? { image: values.image.trim() } : {}),
    hint: values.hint.trim(),
    explanation: values.explanation.trim(),
  };
  if (question.type === 'mcq') {
    question.options = ['A', 'B', 'C', 'D']
      .map((id) => ({ id, text: String(values[`option${id}`] ?? '').trim() }))
      .filter((option) => option.text);
    question.answer = values.answer;
    question.correctIndex = question.options.findIndex((option) => option.id === question.answer);
  } else {
    question.acceptedAnswers = values.acceptedAnswers.split('|').map((answer) => answer.trim()).filter(Boolean);
  }
  return question;
}

function appendImage(parent, path, alt) {
  const safePath = safeImagePath(path);
  if (!safePath) return;
  const image = document.createElement('img');
  image.src = safePath;
  image.alt = alt;
  image.addEventListener('error', () => image.remove(), { once: true });
  parent.append(image);
}

function updatePreview() {
  const question = collectQuestion();
  preview.replaceChildren();
  const metadata = [question.jenjang, question.mapel, question.type === 'mcq' ? 'Pilihan ganda' : 'Isian']
    .filter((value) => typeof value === 'string' && value.trim())
    .join(' · ');
  const meta = node('span', metadata, 'meta-tag');
  preview.append(meta, node('h2', question.question || 'Pertanyaanmu akan tampil di sini.'));
  appendImage(preview, question.image, 'Ilustrasi untuk pratinjau soal');
  if (question.type === 'mcq') {
    const options = node('p', question.options.map((option) => `${option.id}. ${option.text || '…'}`).join('  ·  '));
    preview.append(options);
  } else {
    preview.append(node('p', `Jawaban: ${question.acceptedAnswers.join(' / ') || '…'}`));
  }
  preview.append(node('p', `Pembahasan: ${question.explanation || 'Pembahasan lengkap akan muncul di sini.'}`));
}

function renderCustomQuestions() {
  const questions = storage.getState().customQuestions;
  customList.replaceChildren();
  countLabel.textContent = `${questions.length} soal`;
  if (!questions.length) {
    customList.append(node('p', 'Soal buatanmu akan tersimpan di sini.', 'empty-state'));
    return;
  }
  for (const question of questions) {
    const row = node('div', undefined, 'custom-question-row');
    const summary = node('p', `${question.jenjang} · ${question.mapel} — ${question.question}`);
    const actions = node('div');
    const edit = node('button', 'Edit', 'text-button');
    edit.type = 'button';
    edit.addEventListener('click', () => loadQuestion(question));
    const remove = node('button', 'Hapus', 'delete-question');
    remove.type = 'button';
    remove.addEventListener('click', () => {
      if (!window.confirm(`Hapus soal "${question.question}" dari penyimpanan lokal?`)) return;
      storage.deleteCustomQuestion(question.id);
      renderCustomQuestions();
      document.dispatchEvent(new CustomEvent('andar-quiz:questions-updated'));
    });
    actions.append(edit, remove);
    row.append(summary, actions);
    customList.append(row);
  }
}

function loadQuestion(question) {
  editId = question.id;
  form.elements.jenjang.value = question.jenjang;
  form.elements.mapel.value = question.mapel;
  form.elements.type.value = question.type;
  form.elements.points.value = question.points;
  form.elements.question.value = question.question;
  form.elements.image.value = question.image ?? '';
  form.elements.hint.value = question.hint;
  form.elements.explanation.value = question.explanation;
  if (question.type === 'mcq') {
    for (const id of ['A', 'B', 'C', 'D']) form.elements[`option${id}`].value = question.options.find((option) => option.id === id)?.text ?? '';
    form.elements.answer.value = question.answer ?? question.options[question.correctIndex]?.id ?? '';
  } else {
    form.elements.acceptedAnswers.value = question.acceptedAnswers.join(' | ');
  }
  document.querySelector('#builder-type').dispatchEvent(new Event('change'));
  const scrollBehavior = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
  document.querySelector('#builder-title').scrollIntoView({ behavior: scrollBehavior });
  updatePreview();
}

document.querySelector('#builder-type').addEventListener('change', (event) => {
  const isMcq = event.target.value === 'mcq';
  mcqFields.hidden = !isMcq;
  fillField.hidden = isMcq;
  updatePreview();
});
form.addEventListener('input', updatePreview);
form.addEventListener('change', updatePreview);
form.addEventListener('submit', (event) => {
  event.preventDefault();
  const question = collectQuestion();
  const message = validateQuestion(question);
  errorMessage.textContent = message;
  if (message) return;
  storage.saveCustomQuestion(question);
  document.dispatchEvent(new CustomEvent('andar-quiz:questions-updated'));
  errorMessage.textContent = '';
  editId = '';
  form.reset();
  form.elements.points.value = '10';
  form.elements.jenjang.value = 'SD';
  document.querySelector('#builder-type').dispatchEvent(new Event('change'));
  renderCustomQuestions();
  updatePreview();
  document.dispatchEvent(new CustomEvent('andar-quiz:toast', { detail: 'Soal berhasil disimpan.' }));
});

const toolbarSelector = '.symbol-toolbar[data-symbols-for="question"], .symbol-toolbar[data-symbols-group="options"], .symbol-toolbar[data-symbols-for="acceptedAnswers"], .symbol-toolbar[data-symbols-for="explanation"]';
for (const toolbar of document.querySelectorAll(toolbarSelector)) {
  for (const symbol of symbols) {
    const button = node('button', symbol);
    button.type = 'button';
    button.setAttribute('aria-label', `Sisipkan simbol ${symbol}`);
    button.title = `Sisipkan ${symbol}`;
    button.addEventListener('mousedown', (event) => event.preventDefault());
    button.addEventListener('click', () => {
      const target = toolbar.dataset.symbolsGroup === 'options'
        ? lastOptionInput
        : form.elements[toolbar.dataset.symbolsFor];
      if (!(target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement)) return;
      const start = target.selectionStart ?? target.value.length;
      const end = target.selectionEnd ?? start;
      target.setRangeText(symbol, start, end, 'end');
      target.dispatchEvent(new Event('input', { bubbles: true }));
      target.focus({ preventScroll: true });
    });
    toolbar.append(button);
  }
}

for (const input of document.querySelectorAll('#mcq-builder-fields input')) {
  input.addEventListener('focus', () => { lastOptionInput = input; });
  input.addEventListener('click', () => { lastOptionInput = input; });
}

document.addEventListener('andar-quiz:state-restored', renderCustomQuestions);
document.querySelector('#export-questions').addEventListener('click', () => {
  const data = JSON.stringify(storage.getState().customQuestions, null, 2);
  const url = URL.createObjectURL(new Blob([data], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'andar-quiz-questions.json';
  link.click();
  URL.revokeObjectURL(url);
});
document.querySelector('#download-template').addEventListener('click', () => {
  const template = [
    {
      id: 'template-mcq-001',
      jenjang: 'SD',
      mapel: 'Matematika',
      type: 'mcq',
      points: 10,
      question: 'Berapakah hasil 6 × 4?',
      options: [
        { id: 'A', text: '20' },
        { id: 'B', text: '24' },
        { id: 'C', text: '28' },
        { id: 'D', text: '30' },
      ],
      answer: 'B',
      correctIndex: 1,
      hint: 'Kalikan 6 dengan 4.',
      explanation: '6 × 4 = 24.',
    },
    {
      id: 'template-fill-001',
      jenjang: 'SD',
      mapel: 'Matematika',
      type: 'fill',
      points: 20,
      question: 'Berapa sentimeter dalam 1 meter?',
      acceptedAnswers: ['100', '100 cm', '100 sentimeter'],
      hint: 'Satu meter sama dengan seratus sentimeter.',
      explanation: '1 meter = 100 sentimeter.',
    },
  ];
  const url = URL.createObjectURL(new Blob([JSON.stringify(template, null, 2)], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'andar-quiz-template.json';
  link.click();
  URL.revokeObjectURL(url);
});
document.querySelector('#share-questions').addEventListener('click', async () => {
  const questions = storage.getState().customQuestions;
  if (!questions.length) {
    errorMessage.textContent = 'Simpan atau impor soal kustom sebelum membuat tautan.';
    return;
  }
  try {
    const bytes = new TextEncoder().encode(JSON.stringify(questions));
    let binary = '';
    for (let offset = 0; offset < bytes.length; offset += 0x8000) {
      binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000));
    }
    const token = btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
    const url = new URL(window.location.href);
    url.searchParams.set('soal', token);
    if (url.href.length > 20000) throw new Error('Paket terlalu besar untuk dibagikan lewat tautan.');
    if (!navigator.clipboard?.writeText) throw new Error('Clipboard tidak tersedia di browser ini.');
    await navigator.clipboard.writeText(url.href);
    errorMessage.textContent = '';
    document.dispatchEvent(new CustomEvent('andar-quiz:toast', { detail: 'Tautan paket soal disalin ke clipboard.' }));
  } catch (error) {
    errorMessage.textContent = `Tautan soal tidak dapat disalin: ${error.message}`;
  }
});
document.querySelector('#import-questions').addEventListener('change', async (event) => {
  const [file] = event.target.files;
  if (!file) return;
  try {
    const parsed = JSON.parse(await file.text());
    const questions = Array.isArray(parsed) ? parsed : [parsed];
    if (!questions.length) throw new Error('File JSON tidak berisi soal.');
    const invalid = questions.map(validateQuestion).find(Boolean);
    if (invalid) throw new Error(invalid);
    storage.importCustomQuestions(questions);
    renderCustomQuestions();
    document.dispatchEvent(new CustomEvent('andar-quiz:questions-updated'));
    document.dispatchEvent(new CustomEvent('andar-quiz:toast', { detail: `${questions.length} soal berhasil diimpor.` }));
  } catch (error) {
    errorMessage.textContent = `Import gagal: ${error.message}`;
  } finally {
    event.target.value = '';
  }
});

renderCustomQuestions();
updatePreview();
