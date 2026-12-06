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
    highestStreak: 0,
    sessionHistory: [],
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
      highestStreak: Number.isInteger(saved.highestStreak) && saved.highestStreak >= 0 ? saved.highestStreak : 0,
      sessionHistory: Array.isArray(saved.sessionHistory)
        ? saved.sessionHistory.filter((item) => item && typeof item.date === 'string'
          && Number.isFinite(Date.parse(item.date))
          && Number.isInteger(item.correct) && item.correct >= 0
          && Number.isInteger(item.total) && item.total >= item.correct
          && Number.isInteger(item.accuracy) && item.accuracy >= 0 && item.accuracy <= 100
          && Number.isInteger(item.points) && item.points >= 0).slice(0, 5)
        : [],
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
    const previousPoints = state.points;
    state.points += Math.floor(amount);
    if (persist()) return true;
    state.points = previousPoints;
    return false;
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
  recordHighestStreak(streak) {
    if (!Number.isInteger(streak) || streak < 0) return false;
    if (streak <= state.highestStreak) return true;
    const previousBest = state.highestStreak;
    state.highestStreak = streak;
    if (persist()) return true;
    state.highestStreak = previousBest;
    return false;
  },
  recordSession(summary, startedAt) {
    if (!summary || !Number.isInteger(summary.highestStreak) || summary.highestStreak < 0
      || !Number.isInteger(summary.correct) || summary.correct < 0
      || !Number.isInteger(summary.totalAnswers) || summary.totalAnswers < summary.correct
      || !Number.isInteger(summary.accuracy) || summary.accuracy < 0 || summary.accuracy > 100
      || !Number.isInteger(summary.pointsEarned) || summary.pointsEarned < 0
      || !Number.isFinite(Date.parse(startedAt))) return false;
    const previousBest = state.highestStreak;
    const previousHistory = state.sessionHistory;
    state.highestStreak = Math.max(state.highestStreak, summary.highestStreak);
    state.sessionHistory = [{
      date: new Date(startedAt).toISOString(),
      correct: summary.correct,
      total: summary.totalAnswers,
      accuracy: summary.accuracy,
      points: summary.pointsEarned,
    }, ...state.sessionHistory].slice(0, 5);
    if (persist()) return true;
    state.highestStreak = previousBest;
    state.sessionHistory = previousHistory;
    return false;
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
    const previousQuestions = state.customQuestions;
    const imported = [];
    const knownIds = new Set(previousQuestions.map((item) => item.id));
    let sequence = 0;
    for (const original of questions) {
      const question = { ...original };
      if (!question.id.startsWith('custom-')) question.id = `custom-import-${question.id}`;
      while (knownIds.has(question.id)) {
        sequence += 1;
        question.id = `custom-import-${Date.now().toString(36)}-${sequence}`;
      }
      knownIds.add(question.id);
      imported.push(question);
    }
    state.customQuestions = [...previousQuestions, ...imported];
    if (persist()) return imported.length;
    state.customQuestions = previousQuestions;
    throw new Error('Soal kustom tidak dapat disimpan. Periksa ruang penyimpanan browser.');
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
      || (data.highestStreak !== undefined && (!Number.isInteger(data.highestStreak) || data.highestStreak < 0))
      || (data.sessionHistory !== undefined && (!Array.isArray(data.sessionHistory) || data.sessionHistory.length > 5
        || !data.sessionHistory.every((item) => item && typeof item.date === 'string' && Number.isFinite(Date.parse(item.date))
          && Number.isInteger(item.correct) && item.correct >= 0
          && Number.isInteger(item.total) && item.total >= item.correct
          && Number.isInteger(item.accuracy) && item.accuracy >= 0 && item.accuracy <= 100
          && Number.isInteger(item.points) && item.points >= 0)))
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
      highestStreak: data.highestStreak ?? 0,
      sessionHistory: (data.sessionHistory ?? []).map((item) => ({ ...item })),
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
