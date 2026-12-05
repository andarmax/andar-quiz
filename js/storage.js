const STORAGE_KEY = 'andar-quiz:v1';

function freshState() {
  return {
    points: 0,
    answeredIds: [],
    rewardedIds: [],
    mistakes: [],
    unlocked: [],
    theme: 'default',
    customQuestions: [],
  };
}

function readState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return freshState();
    const saved = JSON.parse(raw);
    return {
      ...freshState(),
      ...saved,
      points: Number.isFinite(saved.points) && saved.points >= 0 ? saved.points : 0,
      answeredIds: Array.isArray(saved.answeredIds) ? saved.answeredIds.filter((id) => typeof id === 'string') : [],
      rewardedIds: Array.isArray(saved.rewardedIds) ? saved.rewardedIds.filter((id) => typeof id === 'string') : [],
      mistakes: Array.isArray(saved.mistakes) ? saved.mistakes.filter((item) => item && typeof item.id === 'string') : [],
      unlocked: Array.isArray(saved.unlocked) ? saved.unlocked.filter((id) => typeof id === 'string') : [],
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
    state.theme = theme;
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
};
