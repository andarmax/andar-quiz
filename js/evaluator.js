export function normalizeAnswer(value) {
  return String(value ?? '')
    .trim()
    .toLocaleLowerCase('id-ID')
    .replace(/[，]/g, ',')
    .replace(/(\d),(\d)/g, '$1.$2')
    .replace(/\s+/g, ' ');
}

function levenshteinDistance(left, right) {
  if (Math.abs(left.length - right.length) > 1) return 2;
  let previous = Array.from({ length: right.length + 1 }, (_, index) => index);
  for (let row = 1; row <= left.length; row += 1) {
    const current = [row];
    for (let column = 1; column <= right.length; column += 1) {
      current[column] = Math.min(
        current[column - 1] + 1,
        previous[column] + 1,
        previous[column - 1] + (left[row - 1] === right[column - 1] ? 0 : 1),
      );
    }
    previous = current;
  }
  return previous[right.length];
}

function hasSingleAdjacentTransposition(left, right) {
  if (left.length !== right.length) return false;
  const mismatches = [];
  for (let index = 0; index < left.length; index += 1) {
    if (left[index] !== right[index]) mismatches.push(index);
    if (mismatches.length > 2) return false;
  }
  if (mismatches.length !== 2) return false;
  const [first, second] = mismatches;
  return second === first + 1
    && left[first] === right[second]
    && left[second] === right[first];
}

function numbersIn(value) {
  return (String(value).match(/-?\d+(?:[.,]\d+)?/g) ?? [])
    .map((number) => Number(number.replace(',', '.')))
    .filter(Number.isFinite);
}

export function evaluateAnswer(question, submitted) {
  const answer = normalizeAnswer(submitted);
  if (!answer) return { correct: false, feedback: 'Tulis atau pilih jawabanmu dulu, ya.' };

  if (question.type === 'mcq') {
    const correctId = question.answer ?? question.options?.[question.correctIndex]?.id;
    const correct = typeof correctId === 'string' && answer === normalizeAnswer(correctId);
    return {
      correct,
      feedback: correct ? 'Jawaban benar.' : 'Jawaban belum tepat. Tinjau pembahasannya.',
    };
  }

  const accepted = (question.acceptedAnswers ?? []).map(normalizeAnswer);
  if (accepted.includes(answer)) {
    return { correct: true, feedback: 'Jawaban benar.' };
  }

  const submittedNumbers = numbersIn(answer);
  const matchingNumber = accepted.find((candidate) => {
    const expectedNumbers = numbersIn(candidate);
    return expectedNumbers.length > 0
      && expectedNumbers.length === submittedNumbers.length
      && expectedNumbers.every((number, index) => Math.abs(number - submittedNumbers[index]) < 1e-9);
  });
  if (matchingNumber) {
    return { correct: false, feedback: `Angkanya sudah benar, tetapi perhatikan satuan atau format jawaban. Contoh penulisan: ${matchingNumber}.` };
  }

  const typoMatch = accepted.find((candidate) =>
    candidate.length >= 5
    && answer.length >= 5
    && (levenshteinDistance(candidate, answer) === 1 || hasSingleAdjacentTransposition(candidate, answer)),
  );
  if (typoMatch) {
    return { correct: true, feedback: 'Jawaban diterima dengan satu perbedaan ejaan ringan.' };
  }
  return { correct: false, feedback: 'Belum tepat. Coba cocokkan kembali jawabanmu dengan konsep pada pembahasan.' };
}
