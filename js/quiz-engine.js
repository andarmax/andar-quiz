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
    this.startedAt = Date.now();
    this.hintShown = false;
  }

  setQuestions(questions) {
    this.questions = questions;
    this.current = null;
  }

  setFilters(filters) {
    this.filters = { ...this.filters, ...filters };
    this.current = null;
  }

  getPool() {
    return this.questions.filter((question) =>
      (this.filters.jenjang === 'all' || question.jenjang === this.filters.jenjang)
      && (this.filters.mapel === 'all' || question.mapel === this.filters.mapel)
      && (this.filters.type === 'all' || question.type === this.filters.type),
    );
  }

  getCurrent() {
    if (!this.current || !this.getPool().some((question) => question.id === this.current.id)) {
      this.current = this.getPool()[0] ?? null;
      this.resetClock();
    }
    return this.current;
  }

  next() {
    const pool = this.getPool();
    if (!pool.length) {
      this.current = null;
      return null;
    }
    const index = this.current ? pool.findIndex((question) => question.id === this.current.id) : -1;
    this.current = pool[(index + 1) % pool.length];
    this.hintShown = false;
    this.resetClock();
    return this.current;
  }

  submit(answer) {
    const question = this.getCurrent();
    if (!question) return { correct: false, feedback: 'Belum ada soal untuk filter ini.' };
    const result = evaluateAnswer(question, answer);
    if (!result.correct && !answer) return result;
    const { firstCorrect } = storage.recordAnswer(question, answer, result.correct);
    if (result.correct) this.streak += 1;
    else this.streak = 0;
    const isCustom = question.id.startsWith('custom-');
    const earned = result.correct && firstCorrect && !isCustom
      ? Math.max(1, Math.floor(question.points * (this.challengeMode ? 1.5 : 1)))
      : 0;
    if (earned) storage.addPoints(earned);
    return { ...result, earned, firstCorrect, customQuestion: isCustom, question };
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
  getProgress() { return this.questions.length ? Math.min(100, Math.round((storage.getState().answeredIds.length / this.questions.length) * 100)) : 0; }
  getStreak() { return this.streak; }
}
