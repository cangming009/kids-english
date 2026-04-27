// ========== 主控制器，页面路由切换 ==========

import { getCurrentUser, getCurrentUsername } from './storage.js';
import { login, register, logout, isLoggedIn } from './auth.js';
import { getPoints, getGameTime, getStreak, exchangeGameTime, getHistory, formatGameTime } from './points.js';
import {
  loadWords, hasCheckedInToday, startLearnMode, getCurrentWord, nextWord, speakWord,
  startQuizMode, getQuizQuestion, getQuizOptions, answerQuiz, nextQuizQuestion, getQuizProgress,
  startSpellMode, getSpellWord, checkSpelling, nextSpellWord, getSpellProgress,
  completeCheckin
} from './checkin.js';
import { initGame, startGame, stopCurrentGame } from './game.js';
import { showToast, showConfirm, showAlert } from './ui.js';

// Current state
let currentSection = 'auth-section';
let currentCheckinMode = 'learn'; // learn | quiz | spell
let spellInputEl = null;

// ========== Init ==========

export async function init() {
  await loadWords();

  // Check auto login
  if (isLoggedIn()) {
    showDashboard();
  } else {
    showSection('auth-section');
  }

  // Auth form handlers
  document.getElementById('loginBtn').addEventListener('click', handleLogin);
  document.getElementById('registerBtn').addEventListener('click', handleRegister);
  // Enter key for login
  document.getElementById('loginPassword').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') handleLogin();
  });
  document.getElementById('regPassword').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') handleRegister();
  });

  // Dashboard nav
  document.getElementById('navCheckin').addEventListener('click', showCheckin);
  document.getElementById('navGame').addEventListener('click', showGame);
  document.getElementById('navExchange').addEventListener('click', showExchange);
  document.getElementById('navHistory').addEventListener('click', showHistory);
  document.getElementById('logoutLink').addEventListener('click', handleLogout);

  // Checkin page
  document.getElementById('startLearnBtn').addEventListener('click', startLearning);
  document.getElementById('startQuizBtn').addEventListener('click', startQuiz);
  document.getElementById('startSpellBtn').addEventListener('click', startSpelling);
  document.getElementById('completeCheckinBtn').addEventListener('click', handleCompleteCheckin);
  document.getElementById('backFromCheckinBtn').addEventListener('click', showDashboard);
  document.getElementById('speakBtn').addEventListener('click', () => {
    const word = getCurrentWord();
    if (word) speakWord(word.en);
  });

  // Quiz
  document.getElementById('quizOptions').addEventListener('click', handleQuizAnswer);
  document.getElementById('nextQuizBtn').addEventListener('click', handleNextQuiz);

  // Spell
  document.getElementById('spellCheckBtn').addEventListener('click', handleSpellCheck);
  document.getElementById('spellInput').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') handleSpellCheck();
  });
  document.getElementById('nextSpellBtn').addEventListener('click', handleNextSpell);

  // Game
  initGame();
  document.getElementById('startGameBtn').addEventListener('click', handleStartGame);
  document.getElementById('backFromGameBtn').addEventListener('click', () => {
    stopCurrentGame();
    showDashboard();
  });
  document.getElementById('retryGameBtn').addEventListener('click', handleStartGame);
  document.getElementById('exitGameBtn').addEventListener('click', () => {
    stopCurrentGame();
    showDashboard();
  });

  // Exchange
  document.getElementById('exchangeBtn').addEventListener('click', handleExchange);
  document.getElementById('backFromExchangeBtn').addEventListener('click', showDashboard);

  // History
  document.getElementById('backFromHistoryBtn').addEventListener('click', showDashboard);
}

// ========== Section Navigation ==========

function showSection(id) {
  document.querySelectorAll('.section').forEach(s => s.classList.remove('active'));
  const el = document.getElementById(id);
  if (el) el.classList.add('active');
  currentSection = id;
  window.scrollTo(0, 0);
}

// ========== Auth ==========

function handleLogin() {
  const username = document.getElementById('loginUsername').value;
  const password = document.getElementById('loginPassword').value;
  if (login(username, password)) {
    document.getElementById('loginUsername').value = '';
    document.getElementById('loginPassword').value = '';
    showDashboard();
  }
}

function handleRegister() {
  const username = document.getElementById('regUsername').value;
  const password = document.getElementById('regPassword').value;
  if (register(username, password)) {
    document.getElementById('regUsername').value = '';
    document.getElementById('regPassword').value = '';
    // Auto-login after registration
    login(username, password);
    showDashboard();
  }
}

async function handleLogout() {
  const ok = await showConfirm('确认退出', '确定要退出登录吗？');
  if (ok) {
    logout();
    showSection('auth-section');
  }
}

// ========== Dashboard ==========

function showDashboard() {
  showSection('dashboard-section');
  const user = getCurrentUser();
  if (user) {
    document.getElementById('dashUsername').textContent = user.username;
    document.getElementById('dashPoints').textContent = user.points || 0;
    document.getElementById('dashGameTime').textContent = formatGameTime(user.gameTime || 0);
    document.getElementById('dashStreak').textContent = user.checkinStreak || 0;
    document.getElementById('checkedInBadge').style.display = hasCheckedInToday() ? 'inline-flex' : 'none';
    const streakBadge = document.getElementById('dashStreakBadge');
    if (user.checkinStreak > 1) {
      streakBadge.style.display = 'inline-flex';
    } else {
      streakBadge.style.display = 'none';
    }
  }
}

// ========== Checkin ==========

function showCheckin() {
  showSection('checkin-section');
  if (hasCheckedInToday()) {
    document.getElementById('checkinDone').style.display = 'block';
    document.getElementById('checkinContent').style.display = 'none';
    return;
  }
  document.getElementById('checkinDone').style.display = 'none';
  document.getElementById('checkinContent').style.display = 'block';
  resetCheckinUI();
}

function resetCheckinUI() {
  currentCheckinMode = 'learn';
  document.getElementById('learnMode').style.display = 'none';
  document.getElementById('quizMode').style.display = 'none';
  document.getElementById('spellMode').style.display = 'none';
  document.getElementById('preCheckinButtons').style.display = 'block';
  document.getElementById('completeCheckinBtn').style.display = 'none';
}

function startLearning() {
  startLearnMode();
  currentCheckinMode = 'learn';
  document.getElementById('preCheckinButtons').style.display = 'none';
  document.getElementById('learnMode').style.display = 'block';
  document.getElementById('completeCheckinBtn').style.display = 'block';
  renderLearnWord();
}

function renderLearnWord() {
  const word = getCurrentWord();
  const container = document.getElementById('learnWord');
  if (!word) {
    container.innerHTML = '<div class="word-card"><div class="empty-state"><span class="empty-icon">🎉</span><p>单词学习完毕！</p></div></div>';
    document.getElementById('learnNextBtn').style.display = 'none';
    return;
  }
  document.getElementById('learnNextBtn').style.display = 'inline-flex';
  container.innerHTML = `
    <div class="word-card">
      <div class="word-en">${word.en}</div>
      <div class="word-phonetic">${word.phonetic}</div>
      <div class="word-zh">${word.zh}</div>
    </div>
  `;
}

document.getElementById('learnNextBtn')?.addEventListener('click', () => {
  const word = nextWord();
  if (word) {
    renderLearnWord();
  } else {
    renderLearnWord();
  }
});

// ========== Quiz ==========

function startQuiz() {
  startQuizMode();
  currentCheckinMode = 'quiz';
  document.getElementById('preCheckinButtons').style.display = 'none';
  document.getElementById('quizMode').style.display = 'block';
  document.getElementById('completeCheckinBtn').style.display = 'block';
  renderQuizQuestion();
}

function renderQuizQuestion() {
  const word = getQuizQuestion();
  if (!word) {
    document.getElementById('quizQuestion').innerHTML = '<div class="empty-state"><span class="empty-icon">🎉</span><p>测验完成！</p></div>';
    document.getElementById('quizOptions').innerHTML = '';
    document.getElementById('nextQuizBtn').style.display = 'none';
    updateQuizScore();
    return;
  }

  document.getElementById('quizQuestion').innerHTML = `
    <div class="word-card">
      <div class="word-en">${word.en}</div>
      <div class="word-phonetic">${word.phonetic}</div>
      <p style="color: var(--text-lighter); margin-top: 8px;">选择正确的中文意思</p>
    </div>
  `;

  const options = getQuizOptions();
  document.getElementById('quizOptions').innerHTML = options.map(o =>
    `<button class="quiz-option" data-answer="${o}">${o}</button>`
  ).join('');

  document.getElementById('nextQuizBtn').style.display = 'none';
  updateQuizScore();
}

function handleQuizAnswer(e) {
  const btn = e.target.closest('.quiz-option');
  if (!btn || btn.dataset.answered) return;

  const selected = btn.dataset.answer;
  const result = answerQuiz(selected);

  if (result) {
    // Mark all buttons
    document.querySelectorAll('.quiz-option').forEach(b => {
      b.dataset.answered = 'true';
      if (b.dataset.answer === result.correctAnswer) b.classList.add('correct');
      if (b.dataset.answer === selected && !result.correct) b.classList.add('wrong');
    });
    document.getElementById('nextQuizBtn').style.display = 'inline-flex';
  }
}

function handleNextQuiz() {
  const word = nextQuizQuestion();
  if (word) {
    renderQuizQuestion();
  } else {
    renderQuizQuestion();
  }
  updateQuizScore();
}

function updateQuizScore() {
  const prog = getQuizProgress();
  document.getElementById('quizScore').textContent = `正确: ${prog.score} / ${prog.total}`;
}

// ========== Spell ==========

function startSpelling() {
  startSpellMode();
  currentCheckinMode = 'spell';
  document.getElementById('preCheckinButtons').style.display = 'none';
  document.getElementById('spellMode').style.display = 'block';
  document.getElementById('completeCheckinBtn').style.display = 'block';
  renderSpellWord();
}

function renderSpellWord() {
  const word = getSpellWord();
  if (!word) {
    document.getElementById('spellWord').innerHTML = '<div class="empty-state"><span class="empty-icon">🎉</span><p>拼写练习完成！</p></div>';
    document.getElementById('spellInput').style.display = 'none';
    document.getElementById('spellCheckBtn').style.display = 'none';
    document.getElementById('nextSpellBtn').style.display = 'none';
    updateSpellScore();
    return;
  }

  document.getElementById('spellWord').innerHTML = `
    <div class="word-card">
      <div class="word-zh" style="font-size: 1.3rem; font-weight: 700;">${word.zh}</div>
      <p style="color: var(--text-lighter); margin-top: 4px;">请输入对应的英文单词</p>
    </div>
  `;

  document.getElementById('spellInput').style.display = 'block';
  document.getElementById('spellInput').value = '';
  document.getElementById('spellCheckBtn').style.display = 'inline-flex';
  document.getElementById('nextSpellBtn').style.display = 'none';
  document.getElementById('spellFeedback').textContent = '';
  updateSpellScore();
}

function handleSpellCheck() {
  const input = document.getElementById('spellInput').value;
  const correct = checkSpelling(input);
  const word = getSpellWord();

  if (correct) {
    document.getElementById('spellFeedback').innerHTML = '<span style="color: var(--green);">正确！太棒了！</span>';
  } else {
    document.getElementById('spellFeedback').innerHTML = `<span style="color: var(--primary);">错误！正确答案是: ${word.en}</span>`;
  }

  document.getElementById('spellCheckBtn').style.display = 'none';
  document.getElementById('nextSpellBtn').style.display = 'inline-flex';
  updateSpellScore();
}

function handleNextSpell() {
  const word = nextSpellWord();
  if (word) {
    renderSpellWord();
  } else {
    renderSpellWord();
  }
}

function updateSpellScore() {
  const prog = getSpellProgress();
  document.getElementById('spellScore').textContent = `正确: ${prog.score} / ${prog.total}`;
}

// ========== Complete Checkin ==========

function handleCompleteCheckin() {
  const points = completeCheckin();
  if (points > 0) {
    showDashboard();
  }
}

// ========== Game ==========

function showGame() {
  const user = getCurrentUser();
  if (!user || (user.gameTime || 0) <= 0) {
    showToast('没有游戏时间了，先去兑换吧', 'error');
    return;
  }
  showSection('game-section');
  document.getElementById('gameStartScreen').style.display = 'flex';
  document.getElementById('gameOverlay').style.display = 'none';
  document.getElementById('gameTimeDisplay').textContent = formatGameTime(user.gameTime || 0);
  document.getElementById('gameScoreDisplay').textContent = '0';
}

function handleStartGame() {
  const diff = document.getElementById('difficultySelect')?.value || 'easy';
  const started = startGame(diff);
  if (started) {
    document.getElementById('gameStartScreen').style.display = 'none';
  }
}

// ========== Exchange ==========

function showExchange() {
  showSection('exchange-section');
  const user = getCurrentUser();
  if (user) {
    document.getElementById('exchangePoints').textContent = user.points || 0;
    document.getElementById('exchangeGameTime').textContent = formatGameTime(user.gameTime || 0);
  }
}

function handleExchange() {
  exchangeGameTime();
  showExchange();
}

// ========== History ==========

function showHistory() {
  showSection('history-section');
  const history = getHistory();
  const container = document.getElementById('historyList');

  if (history.length === 0) {
    container.innerHTML = '<div class="empty-state"><span class="empty-icon">📋</span><p>暂无记录</p></div>';
    return;
  }

  const typeMap = {
    checkin: { icon: '📖', label: '打卡', cssClass: 'checkin' },
    quiz_bonus: { icon: '🧠', label: '测验奖励', cssClass: 'quiz_bonus' },
    exchange: { icon: '🎮', label: '兑换游戏', cssClass: 'exchange' },
    bonus: { icon: '🎁', label: '奖励', cssClass: 'checkin' },
    deduction: { icon: '📉', label: '扣除', cssClass: 'exchange' }
  };

  container.innerHTML = history.slice(0, 30).map(h => {
    const t = typeMap[h.type] || { icon: '📌', label: h.type, cssClass: 'checkin' };
    const cls = h.points >= 0 ? 'positive' : 'negative';
    const sign = h.points >= 0 ? '+' : '';
    return `
      <div class="history-item">
        <div class="history-type">
          <div class="history-icon ${t.cssClass}">${t.icon}</div>
          <div>
            <div style="font-weight:600;">${t.label}${h.detail ? ' - ' + h.detail : ''}</div>
            <div style="font-size:0.75rem;color:var(--text-lighter);">${h.date}</div>
          </div>
        </div>
        <div class="history-points ${cls}">${sign}${h.points}分</div>
      </div>
    `;
  }).join('');
}

// Init on load
document.addEventListener('DOMContentLoaded', init);
