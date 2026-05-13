const LEVELS = [
  { level: 1,  xp: 0,     title: 'Novice' },
  { level: 2,  xp: 300,   title: 'Apprentice' },
  { level: 3,  xp: 700,   title: 'Dedicated' },
  { level: 4,  xp: 1200,  title: 'Focused' },
  { level: 5,  xp: 1800,  title: 'Consistent' },
  { level: 6,  xp: 2600,  title: 'Disciplined' },
  { level: 7,  xp: 3600,  title: 'Committed' },
  { level: 8,  xp: 5000,  title: 'Devoted' },
  { level: 9,  xp: 7000,  title: 'Warrior' },
  { level: 10, xp: 10000, title: 'Master' },
  { level: 11, xp: 14000, title: 'Champion' },
  { level: 12, xp: 19000, title: 'Legend' },
];

const MAX_HP = 100;

function todayStr() {
  return new Date().toLocaleDateString('en-CA');
}

function getLevelInfo(totalXp) {
  let current = LEVELS[0];
  let next = LEVELS[1];
  for (let i = LEVELS.length - 1; i >= 0; i--) {
    if (totalXp >= LEVELS[i].xp) {
      current = LEVELS[i];
      next = LEVELS[i + 1] || null;
      break;
    }
  }
  const xpIntoLevel = totalXp - current.xp;
  const xpForNext = next ? next.xp - current.xp : 1;
  const progress = next ? Math.min(100, Math.round((xpIntoLevel / xpForNext) * 100)) : 100;
  return { ...current, next, xpIntoLevel, xpForNext, progress };
}

function getAvatarEmoji(level) {
  if (level >= 12) return '👑';
  if (level >= 10) return '🏆';
  if (level >= 8)  return '⚡';
  if (level >= 6)  return '🔥';
  if (level >= 4)  return '💎';
  if (level >= 2)  return '⭐';
  return '🌱';
}

function getStreakMultiplier(streak) {
  if (streak >= 30) return { mult: 2.0, label: '⚡ 2×', cssClass: 'mult-legend' };
  if (streak >= 7)  return { mult: 1.5, label: '🔥 1.5×', cssClass: 'mult-fire' };
  return { mult: 1.0, label: '', cssClass: '' };
}

function getCategoryColor(category) {
  const map = { prayer: '#7c6af7', fitness: '#4ade80', study: '#38bdf8', custom: '#fb923c' };
  return map[category] || '#9090b0';
}

async function getProfile() {
  let profile = await DB.get('profile', 1);
  if (!profile) {
    profile = { id: 1, level: 1, total_xp: 0, hp: MAX_HP, max_hp: MAX_HP };
    await DB.put('profile', profile);
  }
  return profile;
}

async function awardXP(baseXP, streak = 0) {
  const { mult } = getStreakMultiplier(streak);
  const earned = Math.round(baseXP * mult);
  const profile = await getProfile();
  const oldLevel = profile.level;
  profile.total_xp += earned;
  profile.hp = Math.min(MAX_HP, profile.hp + 10);
  const info = getLevelInfo(profile.total_xp);
  profile.level = info.level;
  await DB.put('profile', profile);
  return { earned, leveled_up: info.level > oldLevel, new_level: info.level, profile };
}

async function removeXP(amount) {
  const profile = await getProfile();
  profile.total_xp = Math.max(0, profile.total_xp - amount);
  profile.hp = Math.max(0, profile.hp - 10);
  profile.level = getLevelInfo(profile.total_xp).level;
  await DB.put('profile', profile);
  return profile;
}

async function getStreakForHabit(habitId) {
  const logs = await DB.getByIndex('logs', 'by_habit_id', habitId);
  const completedDates = new Set(logs.filter(l => l.completed).map(l => l.date));
  const today = todayStr();
  let streak = 0;
  // Walk backwards from yesterday
  const d = new Date();
  d.setDate(d.getDate() - 1);
  while (completedDates.has(d.toLocaleDateString('en-CA'))) {
    streak++;
    d.setDate(d.getDate() - 1);
  }
  // Count today if completed
  if (completedDates.has(today)) streak++;
  return streak;
}

async function getAllStreaks() {
  const habits = await DB.getAll('habits');
  const streaks = {};
  await Promise.all(habits.map(async h => {
    streaks[h.id] = await getStreakForHabit(h.id);
  }));
  return streaks;
}

function formatDate(date) {
  return date.toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
}

function formatTime(date) {
  return date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true });
}
