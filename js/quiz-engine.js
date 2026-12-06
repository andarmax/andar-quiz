import { storage } from './storage.js';
import { evaluateAnswer } from './evaluator.js';
import { useHint } from './unlockables.js';

export class QuizEngine {
  constructor(questions) {
    this.questions = questions;
    this.filters = { jenjang: 'all', mapel: 'all', type: 'all' };
    this.current = null;
    this.streak = 0;
    this.challengeMode = false;
    this.challengeSeconds = 45;
    this.sessionLength = 'all';
    this.startedAt = Date.now();
    this.hintShown = false;
    this.session = null;
    this.beginSession();
  }

  setQuestions(questions) {
    this.questions = questions;
    this.beginSession();
  }

  setFilters(filters) {
    this.filters = { ...this.filters, ...filters };
    this.beginSession();
  }

  setSessionLength(length) {
    if (length !== 'all' && ![5, 10].includes(Number(length))) return false;
    this.sessionLength = length === 'all' ? 'all' : Number(length);
    this.beginSession();
    return true;
  }

  getPool() {
    return this.questions.filter((question) =>
      (this.filters.jenjang === 'all' || question.jenjang === this.filters.jenjang)
      && (this.filters.mapel === 'all' || question.mapel === this.filters.mapel)
      && (this.filters.type === 'all' || question.type === this.filters.type)
      && (!this.session || this.session.questionIds.includes(question.id)),
    );
  }

  getCurrent() {
    const pool = this.getPool();
    if (!this.current || !pool.some((question) => question.id === this.current.id)) {
      this.current = pool.find((question) => !this.session?.attemptedIds.has(question.id)) ?? null;
      this.resetClock();
    }
    return this.current;
  }

  next() {
    const pool = this.getPool();
    this.current = pool.find((question) => !this.session?.attemptedIds.has(question.id)) ?? null;
    this.hintShown = false;
    this.resetClock();
    return this.current;
  }

  beginSession(questionIds, ignoreFilters = false) {
    this.saveSessionHistory();
    const available = this.questions.filter((question) =>
      (ignoreFilters || this.filters.jenjang === 'all' || question.jenjang === this.filters.jenjang)
      && (ignoreFilters || this.filters.mapel === 'all' || question.mapel === this.filters.mapel)
      && (ignoreFilters || this.filters.type === 'all' || question.type === this.filters.type)
      && (!questionIds || questionIds.includes(question.id)),
    );
    const limit = this.sessionLength === 'all' ? available.length : this.sessionLength;
    const selected = available.slice(0, limit);
    this.session = {
      startedAt: new Date().toISOString(),
      questionIds: selected.map((question) => question.id),
      attemptedIds: new Set(),
      answers: [],
      correct: 0,
      incorrect: 0,
      pointsEarned: 0,
      streak: 0,
      highestStreak: 0,
      finished: false,
      savedToHistory: false,
    };
    this.streak = 0;
    this.current = available[0] ?? null;
    this.hintShown = false;
    this.resetClock();
    return this.sessionSummary();
  }

  submit(answer) {
    const question = this.getCurrent();
    if (!question) return { correct: false, feedback: 'Belum ada soal untuk filter ini.' };
    const result = evaluateAnswer(question, answer);
    if (!result.correct && !answer) return result;
    const { firstCorrect } = storage.recordAnswer(question, answer, result.correct);
    if (result.correct) {
      this.streak += 1;
      storage.recordHighestStreak(this.streak);
    }
    else this.streak = 0;
    const isCustom = question.id.startsWith('custom-');
    const earned = result.correct && firstCorrect && !isCustom
      ? Math.max(1, Math.floor(question.points * (this.challengeMode ? 1.5 : 1)))
      : 0;
    const awarded = earned > 0 && storage.addPoints(earned) ? earned : 0;
    this.session.attemptedIds.add(question.id);
    this.session.answers.push({
      id: question.id,
      jenjang: question.jenjang,
      mapel: question.mapel,
      correct: result.correct,
      answer: String(answer ?? ''),
      pointsEarned: awarded,
    });
    if (result.correct) {
      this.session.correct += 1;
      this.session.streak += 1;
      this.session.highestStreak = Math.max(this.session.highestStreak, this.session.streak);
    } else {
      this.session.incorrect += 1;
      this.session.streak = 0;
    }
    this.session.pointsEarned += awarded;
    const sessionComplete = this.session.attemptedIds.size >= this.session.questionIds.length;
    if (sessionComplete) {
      this.session.finished = true;
      this.saveSessionHistory();
    }
    return { ...result, earned: awarded, firstCorrect, customQuestion: isCustom, question, sessionComplete };
  }

  endSession() {
    if (!this.session) return null;
    this.session.finished = true;
    this.saveSessionHistory();
    return this.sessionSummary();
  }

  saveSessionHistory() {
    if (!this.session?.answers.length || this.session.savedToHistory) return;
    this.session.savedToHistory = storage.recordSession(this.sessionSummary(), this.session.startedAt);
  }

  sessionSummary() {
    if (!this.session) return null;
    const answers = this.session.answers;
    const grouped = new Map();
    for (const answer of answers) {
      const key = `${answer.jenjang}\u0000${answer.mapel}`;
      const group = grouped.get(key) ?? { jenjang: answer.jenjang, mapel: answer.mapel, correct: 0, incorrect: 0 };
      group[answer.correct ? 'correct' : 'incorrect'] += 1;
      grouped.set(key, group);
    }
    return {
      totalAnswers: answers.length,
      correct: this.session.correct,
      incorrect: this.session.incorrect,
      accuracy: answers.length ? Math.round((this.session.correct / answers.length) * 100) : 0,
      pointsEarned: this.session.pointsEarned,
      highestStreak: this.session.highestStreak,
      breakdown: [...grouped.values()].map((group) => ({
        ...group,
        accuracy: group.correct + group.incorrect
          ? Math.round((group.correct / (group.correct + group.incorrect)) * 100)
          : 0,
      })),
      wrongIds: [...new Set(answers.filter((answer) => !answer.correct).map((answer) => answer.id))],
      complete: this.session.finished,
    };
  }

  getHint() {
    const question = this.getCurrent();
    if (!question) return { success: false, message: 'Tidak ada soal aktif.' };
    const purchased = useHint();
    if (!purchased.success) return purchased;
    this.hintShown = true;
    let text = question.hint;
    if (question.type === 'mcq' && Array.isArray(question.options)) {
      const correctId = question.answer ?? question.options[question.correctIndex]?.id;
      const wrong = question.options.find((option) => option.id !== correctId);
      if (wrong) text += ` (Pilihan “${wrong.text}” dapat dieliminasi.)`;
    }
    if (question.type === 'fill' && question.acceptedAnswers?.[0]) {
      const first = question.acceptedAnswers[0].trim();
      text += ` Jawaban dimulai dengan “${first.slice(0, 1)}” dan terdiri dari ${first.length} karakter.`;
    }
    return { success: true, text };
  }

  resetClock() { this.startedAt = Date.now(); }
  getTimeLeft() { return Math.max(0, this.challengeSeconds - Math.floor((Date.now() - this.startedAt) / 1000)); }
  setChallengeMode(enabled) { this.challengeMode = enabled; this.resetClock(); }
  getProgress() { return this.questions.length ? Math.min(100, Math.round((storage.getState().correctIds.length / this.questions.length) * 100)) : 0; }
  getStreak() { return this.streak; }
}
