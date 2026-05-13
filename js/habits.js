const DEFAULT_HABITS = [
  { id: 'fajr',     name: 'Fajr',     category: 'prayer',  icon: '🌅', xp: 20, active: true, is_builtin: true, order: 1 },
  { id: 'dhuhr',    name: 'Dhuhr',    category: 'prayer',  icon: '☀️', xp: 20, active: true, is_builtin: true, order: 2 },
  { id: 'asr',      name: 'Asr',      category: 'prayer',  icon: '🌤️', xp: 20, active: true, is_builtin: true, order: 3 },
  { id: 'maghrib',  name: 'Maghrib',  category: 'prayer',  icon: '🌇', xp: 20, active: true, is_builtin: true, order: 4 },
  { id: 'isha',     name: 'Isha',     category: 'prayer',  icon: '🌙', xp: 20, active: true, is_builtin: true, order: 5 },
  { id: 'exercise', name: 'Exercise', category: 'fitness', icon: '💪', xp: 30, active: true, is_builtin: true, order: 6 },
  { id: 'study',    name: 'Study',    category: 'study',   icon: '📚', xp: 25, active: true, is_builtin: true, order: 7 },
];

function logKey(habitId, date) {
  return `${habitId}_${date}`;
}

async function seedHabits() {
  const existing = await DB.getAll('habits');
  if (existing.length > 0) return;
  for (const h of DEFAULT_HABITS) {
    await DB.put('habits', { ...h, created_at: new Date().toISOString() });
  }
}

async function getTodayLogs(date) {
  const logs = await DB.getByIndex('logs', 'by_date', date);
  return new Map(logs.filter(l => l.completed).map(l => [l.habit_id, l]));
}

async function toggleHabit(habitId, date) {
  const id = logKey(habitId, date);
  const [existing, habit] = await Promise.all([DB.get('logs', id), DB.get('habits', habitId)]);

  if (existing && existing.completed) {
    await DB.put('logs', { ...existing, completed: false, completed_at: null, xp_earned: 0 });
    const profile = await removeXP(existing.xp_earned || 0);
    return { completed: false, xp: 0, profile };
  }

  const streak = await getStreakForHabit(habitId);
  const result = await awardXP(habit.xp, streak);
  await DB.put('logs', {
    id,
    habit_id: habitId,
    date,
    completed: true,
    completed_at: new Date().toISOString(),
    xp_earned: result.earned,
    duration_min: existing ? existing.duration_min : null,
    notes: existing ? existing.notes : null,
    type: existing ? existing.type : null,
  });
  return { completed: true, xp: result.earned, leveled_up: result.leveled_up, new_level: result.new_level, profile: result.profile };
}

async function logSession(habitId, { duration_min, notes, type }, date) {
  const id = logKey(habitId, date);
  const [existing, habit] = await Promise.all([DB.get('logs', id), DB.get('habits', habitId)]);

  if (existing && existing.completed) {
    await DB.put('logs', { ...existing, duration_min, notes, type });
    return { completed: true, xp: 0, profile: await getProfile() };
  }

  const streak = await getStreakForHabit(habitId);
  const baseXP = habit.xp + Math.floor((duration_min || 0) / 5);
  const result = await awardXP(baseXP, streak);
  await DB.put('logs', {
    id,
    habit_id: habitId,
    date,
    completed: true,
    completed_at: new Date().toISOString(),
    xp_earned: result.earned,
    duration_min: duration_min || null,
    notes: notes || null,
    type: type || null,
  });
  return { completed: true, xp: result.earned, leveled_up: result.leveled_up, new_level: result.new_level, profile: result.profile };
}

async function addCustomHabit(name, icon = '⭐') {
  const id = 'c_' + Date.now().toString(36);
  const habits = await DB.getAll('habits');
  const maxOrder = habits.reduce((m, h) => Math.max(m, h.order || 0), 0);
  await DB.put('habits', {
    id, name, category: 'custom', icon, xp: 15,
    active: true, is_builtin: false, order: maxOrder + 1,
    created_at: new Date().toISOString(),
  });
  return id;
}

async function deleteCustomHabit(id) {
  const habit = await DB.get('habits', id);
  if (!habit || habit.is_builtin) return;
  await DB.delete('habits', id);
}

async function toggleHabitActive(id) {
  const habit = await DB.get('habits', id);
  if (!habit) return;
  await DB.put('habits', { ...habit, active: !habit.active });
}

async function checkDailyQuest(date) {
  const [habits, todayLogs] = await Promise.all([
    DB.getAll('habits'),
    getTodayLogs(date),
  ]);
  const active = habits.filter(h => h.active);
  if (active.length === 0) return false;
  const allDone = active.every(h => todayLogs.has(h.id));
  if (!allDone) return false;

  // Award bonus XP if not already awarded today
  const bonusKey = `daily_quest_${date}`;
  const alreadyAwarded = localStorage.getItem(bonusKey);
  if (!alreadyAwarded) {
    await awardXP(50, 0);
    localStorage.setItem(bonusKey, '1');
    return true;
  }
  return false;
}
