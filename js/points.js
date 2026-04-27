// ========== 积分系统 ==========

import { getCurrentUser, updateCurrentUser, addHistory } from './storage.js';
import { showToast } from './ui.js';

// Exchange rate: 50 points = 5 minutes game time (300 seconds)
const EXCHANGE_RATE = 50;  // points per 5 min
const GAME_SECONDS_PER_EXCHANGE = 300;

export function getPoints() {
  const user = getCurrentUser();
  return user ? (user.points || 0) : 0;
}

export function getGameTime() {
  const user = getCurrentUser();
  return user ? (user.gameTime || 0) : 0;
}

export function getStreak() {
  const user = getCurrentUser();
  return user ? (user.checkinStreak || 0) : 0;
}

export function addPoints(amount, detail) {
  const user = getCurrentUser();
  if (!user) return;
  user.points = (user.points || 0) + amount;
  updateCurrentUser(user);
  addHistory({
    type: amount > 0 ? 'bonus' : 'deduction',
    points: amount,
    date: new Date().toISOString().slice(0, 10),
    detail
  });
}

export function exchangeGameTime() {
  const user = getCurrentUser();
  if (!user) return false;

  if ((user.points || 0) < EXCHANGE_RATE) {
    showToast(`积分不足，需要${EXCHANGE_RATE}积分`, 'error');
    return false;
  }

  user.points -= EXCHANGE_RATE;
  user.gameTime = (user.gameTime || 0) + GAME_SECONDS_PER_EXCHANGE;
  updateCurrentUser(user);

  addHistory({
    type: 'exchange',
    points: -EXCHANGE_RATE,
    date: new Date().toISOString().slice(0, 10),
    detail: '兑换5分钟游戏时间'
  });

  showToast('兑换成功！获得5分钟游戏时间', 'success');
  return true;
}

export function deductGameTime(seconds) {
  const user = getCurrentUser();
  if (!user) return;
  user.gameTime = Math.max(0, (user.gameTime || 0) - seconds);
  updateCurrentUser(user);
}

export function getHistory() {
  const user = getCurrentUser();
  return user ? (user.history || []) : [];
}

export function getGameHistory() {
  const user = getCurrentUser();
  return user ? (user.gameHistory || []) : [];
}

export function formatGameTime(seconds) {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}分${s.toString().padStart(2, '0')}秒`;
}
