// ========== 打卡 + 测验逻辑 ==========

import { getCurrentUser, updateCurrentUser, addHistory } from './storage.js';
import { showToast } from './ui.js';

let words = [];
let currentMode = 'learn';    // 'learn' | 'quiz' | 'spell'
let currentWordIndex = 0;
let quizWord = null;
let quizScore = 0;
let quizTotal = 0;
let quizAnswered = false;
let dailyWords = [];
let quizWords = [];
let spellWordIndex = 0;
let spellScore = 0;
let spellTotal = 0;

export async function loadWords() {
  try {
    const resp = await fetch('./data/words.json');
    words = await resp.json();
  } catch {
    showToast('加载单词数据失败', 'error');
    words = [];
  }
}

function getTodayStr() {
  return new Date().toISOString().slice(0, 10);
}

export function hasCheckedInToday() {
  const user = getCurrentUser();
  if (!user) return false;
  const today = getTodayStr();
  return user.checkinDates && user.checkinDates.includes(today);
}

function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function pickDailyWords(count = 5) {
  dailyWords = shuffle(words).slice(0, count);
  return dailyWords;
}

export function startLearnMode() {
  currentMode = 'learn';
  currentWordIndex = 0;
  pickDailyWords();
}

export function getCurrentWord() {
  if (!dailyWords.length || currentWordIndex >= dailyWords.length) return null;
  return dailyWords[currentWordIndex];
}

export function nextWord() {
  currentWordIndex++;
  if (currentWordIndex >= dailyWords.length) {
    return null; // done
  }
  return getCurrentWord();
}

let preferredVoice = null;

// Preload voices and pick the best one for kids
function initSpeechVoice() {
  const voices = speechSynthesis.getVoices();
  selectBestVoice(voices);

  // Some browsers load voices asynchronously
  if (speechSynthesis.onvoiceschangedundefined) {
    speechSynthesis.onvoiceschanged = () => {
      selectBestVoice(speechSynthesis.getVoices());
    };
  }
}

function selectBestVoice(voices) {
  if (!voices || voices.length === 0) return;

  // Priority: Google US English > Microsoft natural voices > any en-US voice
  const priority = [
    /google.*english/i,           // Chrome's Google voices (most natural)
    /microsoft.*natural/i,        // Edge/Windows neural voices
    /microsoft.*zira/i,           // Windows standard
    /samantha|daniel/i,           // macOS built-in
    /en-us/i,                     // Any US English voice
  ];

  for (const pattern of priority) {
    const match = voices.find(v => pattern.test(v.name));
    if (match) {
      preferredVoice = match;
      return;
    }
  }
}

export function speakWord(word) {
  if (!window.speechSynthesis) {
    showToast('你的浏览器不支持语音功能', 'warning');
    return;
  }

  // Init voice on first call (voices may not be loaded at module load)
  if (!preferredVoice) initSpeechVoice();

  window.speechSynthesis.cancel();
  const utter = new SpeechSynthesisUtterance(word);
  utter.lang = 'en-US';
  utter.rate = 0.85;
  utter.pitch = 1.0;

  if (preferredVoice) {
    utter.voice = preferredVoice;
  }

  speechSynthesis.speak(utter);
}

// ========== Quiz Mode ==========

export function startQuizMode() {
  currentMode = 'quiz';
  quizScore = 0;
  quizTotal = 0;
  quizAnswered = false;
  quizWords = shuffle(words).slice(0, 10);
  quizWord = quizWords[0];
  return quizWord;
}

export function getQuizQuestion() {
  return quizWord;
}

export function getQuizOptions() {
  if (!quizWord) return [];
  const correct = quizWord.zh;
  const others = shuffle(words.filter(w => w.zh !== correct)).slice(0, 3).map(w => w.zh);
  return shuffle([correct, ...others]);
}

export function answerQuiz(selectedZh) {
  if (quizAnswered || !quizWord) return null;
  quizAnswered = true;
  quizTotal++;
  const correct = selectedZh === quizWord.zh;
  if (correct) quizScore++;
  return { correct, correctAnswer: quizWord.zh };
}

export function nextQuizQuestion() {
  quizAnswered = false;
  const idx = quizWords.indexOf(quizWord) + 1;
  if (idx >= quizWords.length) return null;
  quizWord = quizWords[idx];
  return quizWord;
}

export function getQuizProgress() {
  return { score: quizScore, total: quizTotal, remaining: quizWords.length - quizTotal };
}

// ========== Spell Mode ==========

export function startSpellMode() {
  currentMode = 'spell';
  spellScore = 0;
  spellTotal = 0;
  spellWordIndex = 0;
  quizWords = shuffle(words).slice(0, 5);
  return quizWords[0];
}

export function getSpellWord() {
  if (!quizWords.length || spellWordIndex >= quizWords.length) return null;
  return quizWords[spellWordIndex];
}

export function checkSpelling(input) {
  const word = getSpellWord();
  if (!word) return null;
  spellTotal++;
  const correct = input.trim().toLowerCase() === word.en.toLowerCase();
  if (correct) spellScore++;
  return correct;
}

export function nextSpellWord() {
  spellWordIndex++;
  return getSpellWord();
}

export function getSpellProgress() {
  return { score: spellScore, total: spellTotal, remaining: quizWords.length - spellTotal };
}

// ========== Complete Check-in ==========

export function completeCheckin() {
  const user = getCurrentUser();
  if (!user) return 0;

  const today = getTodayStr();
  if (user.checkinDates && user.checkinDates.includes(today)) {
    showToast('今天已经打过卡了哦', 'warning');
    return 0;
  }

  if (!user.checkinDates) user.checkinDates = [];

  // Calculate streak
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  const yesterdayStr = yesterday.toISOString().slice(0, 10);

  let streak = user.checkinStreak || 0;
  if (user.lastCheckinDate === yesterdayStr) {
    streak++;
  } else {
    streak = 1;
  }

  user.checkinDates.push(today);
  user.lastCheckinDate = today;
  user.checkinStreak = streak;

  // Points: base 10 + streak bonus + quiz bonus
  let pointsEarned = 10;
  if (streak >= 7) pointsEarned += 5;
  pointsEarned += quizScore;  // quiz bonus points

  user.points = (user.points || 0) + pointsEarned;
  updateCurrentUser(user);

  addHistory({ type: 'checkin', points: pointsEarned, date: today });
  if (quizScore > 0) {
    addHistory({ type: 'quiz_bonus', points: quizScore, date: today, detail: `测验答对${quizScore}题` });
  }

  showToast(`打卡成功！+${pointsEarned}积分`, 'success');
  return pointsEarned;
}
