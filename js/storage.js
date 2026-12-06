const STORAGE_KEY = 'andar-quiz:v1';
const BACKUP_VERSION = 1;
const THEMES = new Set(['default', 'night', 'ocean', 'sunrise', 'grid', 'chalk']);

function freshState() {
  return {
    points: 0,
    answeredIds: [],
    correctIds: [],
    rewardedIds: [],
    mistakes: [],
    unlocked: [],
    theme: 'default',
    soundEnabled: true,
    customQuestions: [],
  };
}

function validBackupQuestion(question) {
  if (!question || typeof question !== 'object' || Array.isArray(question)
    || typeof question.id !== 'string' || !question.id
    || !['SD', 'SMP', 'SMA'].includes(question.jenjang)
    || !['mcq', 'fill'].includes(question.type)
    || typeof question.mapel !== 'string' || !question.mapel
    || typeof question.question !== 'string' || !question.question
    || typeof question.hint !== 'string' || !question.hint
    || typeof question.explanation !== 'string' || !question.explanation
    || !Number.isInteger(question.points) || question.points < 1 || question.points > 100) return false;
  for (const field of ['image', 'explanationImage']) {
    if (question[field] && (!/^assets\/images\/[a-zA-Z0-9/_-]+\.(?:svg|webp|png|jpe?g)$/i.test(question[field]) || question[field].includes('..'))) return false;
  }
  if (question.type === 'mcq') {
    const correctId = question.answer ?? question.options?.[question.correctIndex]?.id;
    return Array.isArray(question.options)
      && question.options.length === 4
      && question.options.every((option) => option && typeof option.id === 'string' && typeof option.text === 'string')
      && new Set(question.options.map((option) => option.id)).size === 4
      && question.options.some((option) => option.id === correctId)
      && (question.correctIndex === undefined || question.options[question.correctIndex]?.id === correctId);
  }
  return Array.isArray(question.acceptedAnswers)
    && question.acceptedAnswers.length > 0
    && question.acceptedAnswers.every((answer) => typeof answer === 'string' && answer.trim());
}

function readState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return freshState();
    const saved = JSON.parse(raw);
    const savedCorrectIds = Array.isArray(saved.correctIds)
      ? saved.correctIds
      : Array.isArray(saved.rewardedIds) ? saved.rewardedIds : [];
    return {
      ...freshState(),
      ...saved,
      points: Number.isFinite(saved.points) && saved.points >= 0 ? saved.points : 0,
      answeredIds: Array.isArray(saved.answeredIds) ? saved.answeredIds.filter((id) => typeof id === 'string') : [],
      correctIds: [...new Set(savedCorrectIds.filter((id) => typeof id === 'string'))],
      rewardedIds: Array.isArray(saved.rewardedIds) ? saved.rewardedIds.filter((id) => typeof id === 'string') : [],
      mistakes: Array.isArray(saved.mistakes) ? saved.mistakes.filter((item) => item && typeof item.id === 'string') : [],
      unlocked: Array.isArray(saved.unlocked) ? saved.unlocked.filter((id) => typeof id === 'string') : [],
      theme: THEMES.has(saved.theme) ? saved.theme : 'default',
      soundEnabled: typeof saved.soundEnabled === 'boolean' ? saved.soundEnabled : true,
      customQuestions: Array.isArray(saved.customQuestions) ? saved.customQuestions : [],
    };
  } catch (error) {
    console.error('Data lokal tidak dapat dibaca.', error);
    return freshState();
  }
}

let state = readState();

function persist() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch (error) {
    console.error('Data belajar tidak dapat disimpan ke penyimpanan lokal.', error);
    return false;
  }
}

export const storage = {
  getState: () => structuredClone(state),
  get points() { return state.points; },
  hasAnswered(id) { return state.answeredIds.includes(id); },
  addPoints(amount) {
    if (!Number.isFinite(amount) || amount <= 0) return false;
    state.points += Math.floor(amount);
    return persist();
  },
  spendPoints(amount) {
    if (!Number.isFinite(amount) || amount < 0 || state.points < amount) return false;
    state.points -= amount;
    return persist();
  },
  recordAnswer(question, answer, correct) {
    if (!state.answeredIds.includes(question.id)) state.answeredIds.push(question.id);
    const alreadyRewarded = state.rewardedIds.includes(question.id);
    if (correct && !state.correctIds.includes(question.id)) state.correctIds.push(question.id);
    if (correct && !alreadyRewarded) state.rewardedIds.push(question.id);
    if (!correct && !state.mistakes.some((item) => item.id === question.id)) {
      state.mistakes.push({
        id: question.id,
        question,
        answer: String(answer ?? ''),
        createdAt: new Date().toISOString(),
      });
    }
    if (correct) state.mistakes = state.mistakes.filter((item) => item.id !== question.id);
    persist();
    return { firstCorrect: correct && !alreadyRewarded };
  },
  removeMistake(id) {
    state.mistakes = state.mistakes.filter((item) => item.id !== id);
    persist();
  },
  isUnlocked(id) { return state.unlocked.includes(id); },
  unlock(id) {
    if (!state.unlocked.includes(id)) state.unlocked.push(id);
    return persist();
  },
  consumeUnlock(id) {
    const index = state.unlocked.indexOf(id);
    if (index < 0) return false;
    state.unlocked.splice(index, 1);
    return persist();
  },
  setTheme(theme) {
    if (!THEMES.has(theme)) return false;
    state.theme = theme;
    return persist();
  },
  setSoundEnabled(enabled) {
    if (typeof enabled !== 'boolean') return false;
    state.soundEnabled = enabled;
    return persist();
  },
  saveCustomQuestion(question) {
    const index = state.customQuestions.findIndex((item) => item.id === question.id);
    if (index >= 0) state.customQuestions[index] = question;
    else state.customQuestions.push(question);
    return persist();
  },
  importCustomQuestions(questions) {
    const knownIds = new Set(state.customQuestions.map((item) => item.id));
    let sequence = 0;
    for (const original of questions) {
      const question = { ...original };
      if (!question.id.startsWith('custom-')) question.id = `custom-import-${question.id}`;
      while (knownIds.has(question.id)) {
        sequence += 1;
        question.id = `custom-import-${Date.now().toString(36)}-${sequence}`;
      }
      knownIds.add(question.id);
      state.customQuestions.push(question);
    }
    return persist();
  },
  deleteCustomQuestion(id) {
    state.customQuestions = state.customQuestions.filter((item) => item.id !== id);
    return persist();
  },
  exportUserProgress() {
    return JSON.stringify({
      app: 'andar-quiz',
      version: BACKUP_VERSION,
      exportedAt: new Date().toISOString(),
      data: state,
    }, null, 2);
  },
  importUserProgress(jsonData) {
    let backup;
    try {
      backup = typeof jsonData === 'string' ? JSON.parse(jsonData) : jsonData;
    } catch {
      throw new Error('File cadangan bukan JSON yang valid.');
    }
    if (!backup || typeof backup !== 'object' || Array.isArray(backup)) {
      throw new Error('Format file cadangan tidak valid.');
    }
    if (backup.app !== 'andar-quiz' || backup.version !== BACKUP_VERSION) {
      throw new Error('File cadangan bukan untuk andar-quiz atau versinya tidak didukung.');
    }
    const data = backup.data;
    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      throw new Error('Bagian data pada file cadangan tidak ditemukan.');
    }
    if (!Number.isInteger(data.points) || data.points < 0
      || !Array.isArray(data.answeredIds) || !data.answeredIds.every((id) => typeof id === 'string')
      || (data.correctIds !== undefined && (!Array.isArray(data.correctIds) || !data.correctIds.every((id) => typeof id === 'string')))
      || !Array.isArray(data.rewardedIds) || !data.rewardedIds.every((id) => typeof id === 'string')
      || !data.rewardedIds.every((id) => data.answeredIds.includes(id))
      || !(data.correctIds ?? data.rewardedIds).every((id) => data.answeredIds.includes(id))
      || !Array.isArray(data.mistakes) || !data.mistakes.every((item) => item && typeof item.id === 'string' && data.answeredIds.includes(item.id) && !(data.correctIds ?? data.rewardedIds).includes(item.id) && item.question?.id === item.id && validBackupQuestion(item.question) && typeof item.answer === 'string')
      || new Set(data.mistakes.map((item) => item?.id)).size !== data.mistakes.length
      || !Array.isArray(data.unlocked) || !data.unlocked.every((id) => typeof id === 'string')
      || !THEMES.has(data.theme)
      || typeof data.soundEnabled !== 'boolean'
      || !Array.isArray(data.customQuestions)) {
      throw new Error('Struktur progres pada file cadangan tidak lengkap atau tidak valid.');
    }
    const ids = new Set();
    for (const question of data.customQuestions) {
      if (!validBackupQuestion(question) || !question.id.startsWith('custom-') || ids.has(question.id)) {
        throw new Error('Ada soal kustom yang tidak valid di file cadangan.');
      }
      ids.add(question.id);
    }
    const nextState = {
      ...freshState(),
      ...data,
      points: Math.floor(data.points),
      answeredIds: [...new Set(data.answeredIds)],
      correctIds: [...new Set(data.correctIds ?? data.rewardedIds)],
      rewardedIds: [...new Set(data.rewardedIds)],
      unlocked: [...new Set(data.unlocked)],
      mistakes: data.mistakes.map((item) => structuredClone(item)),
      customQuestions: data.customQuestions.map((question) => structuredClone(question)),
    };
    const previousState = state;
    state = nextState;
    if (!persist()) {
      state = previousState;
      throw new Error('Progres tidak dapat disimpan. Periksa ruang penyimpanan browser.');
    }
    return { points: state.points, customQuestionCount: state.customQuestions.length };
  },
};
