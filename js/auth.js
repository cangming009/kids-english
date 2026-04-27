// ========== 用户注册/登录逻辑 ==========

import { getUsersDB, saveUsersDB, getUser, saveUser, setCurrentUsername, getCurrentUser } from './storage.js';
import { showToast } from './ui.js';

function hashPassword(pwd) {
  // Simple encoding (not cryptographically secure - for kids project)
  return btoa(pwd + '_kids_english_salt');
}

export function register(username, password) {
  const db = getUsersDB();
  const name = username.trim().toLowerCase();

  if (!name || name.length < 2) {
    showToast('用户名至少需要2个字符', 'error');
    return false;
  }
  if (!password || password.length < 3) {
    showToast('密码至少需要3个字符', 'error');
    return false;
  }
  if (db[name]) {
    showToast('用户名已存在，请换一个吧', 'error');
    return false;
  }

  db[name] = {
    username: name,
    password: hashPassword(password),
    points: 0,
    gameTime: 0,
    checkinDates: [],
    checkinStreak: 0,
    lastCheckinDate: null,
    history: [],
    gameHistory: []
  };

  saveUsersDB(db);
  showToast('注册成功！请登录', 'success');
  return true;
}

export function login(username, password) {
  const name = username.trim().toLowerCase();
  const user = getUser(name);

  if (!user) {
    showToast('用户不存在，请先注册', 'error');
    return false;
  }

  if (user.password !== hashPassword(password)) {
    showToast('密码错误，请重试', 'error');
    return false;
  }

  setCurrentUsername(name);
  showToast(`欢迎回来，${name}！`, 'success');
  return true;
}

export function logout() {
  setCurrentUsername(null);
}

export function isLoggedIn() {
  return !!getCurrentUser();
}
