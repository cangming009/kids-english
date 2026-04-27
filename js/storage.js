// ========== localStorage 封装层 ==========

const KEYS = {
  USERS_DB: 'kids_english_users',
  CURRENT_USER: 'kids_english_current_user'
};

export function getUsersDB() {
  try {
    return JSON.parse(localStorage.getItem(KEYS.USERS_DB) || '{}');
  } catch {
    return {};
  }
}

export function saveUsersDB(db) {
  localStorage.setItem(KEYS.USERS_DB, JSON.stringify(db));
}

export function getUser(username) {
  const db = getUsersDB();
  return db[username] || null;
}

export function saveUser(user) {
  const db = getUsersDB();
  db[user.username] = user;
  saveUsersDB(db);
}

export function getCurrentUsername() {
  return localStorage.getItem(KEYS.CURRENT_USER) || null;
}

export function setCurrentUsername(username) {
  if (username) {
    localStorage.setItem(KEYS.CURRENT_USER, username);
  } else {
    localStorage.removeItem(KEYS.CURRENT_USER);
  }
}

export function getCurrentUser() {
  const username = getCurrentUsername();
  if (!username) return null;
  return getUser(username);
}

export function updateCurrentUser(updates) {
  const user = getCurrentUser();
  if (!user) return;
  Object.assign(user, updates);
  saveUser(user);
}

export function addHistory(entry) {
  const user = getCurrentUser();
  if (!user) return;
  if (!user.history) user.history = [];
  user.history.unshift(entry);
  // Keep last 100 entries
  if (user.history.length > 100) user.history.pop();
  saveUser(user);
}

export function addGameHistory(entry) {
  const user = getCurrentUser();
  if (!user) return;
  if (!user.gameHistory) user.gameHistory = [];
  user.gameHistory.unshift(entry);
  if (user.gameHistory.length > 50) user.gameHistory.pop();
  saveUser(user);
}
