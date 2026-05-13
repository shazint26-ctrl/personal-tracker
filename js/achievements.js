const ACHIEVEMENT_DEFS = [
  { key: 'first_prayer',   name: 'First Step',     icon: '🕌', desc: 'Log your first prayer',                  category: 'prayers' },
  { key: 'full_five',      name: 'Full Five',       icon: '⭐', desc: 'Complete all 5 prayers in one day',      category: 'prayers' },
  { key: 'fajr_7',         name: 'Fajr Warrior',   icon: '🌅', desc: 'Fajr streak of 7 days',                 category: 'prayers' },
  { key: 'prayer_week',    name: 'Blessed Week',    icon: '🌙', desc: 'All 5 prayers done every day for a week', category: 'prayers' },
  { key: 'first_exercise', name: 'First Rep',       icon: '💪', desc: 'Log your first exercise session',        category: 'fitness' },
  { key: 'exercise_10',    name: 'Active Life',     icon: '🏃', desc: 'Log 10 exercise sessions',              category: 'fitness' },
  { key: 'first_study',    name: "Scholar's Path",  icon: '📚', desc: 'Log your first study session',           category: 'study'   },
  { key: 'study_600min',   name: 'Deep Focus',      icon: '🎓', desc: 'Log 10+ hours of study total',           category: 'study'   },
  { key: 'perfect_day',    name: 'Perfect Day',     icon: '✅', desc: 'Complete all habits in one day',          category: 'general' },
  { key: 'streak_7',       name: 'On Fire',         icon: '🔥', desc: 'Any habit streak of 7 days',             category: 'general' },
  { key: 'streak_30',      name: 'Unstoppable',     icon: '⚡', desc: 'Any habit streak of 30 days',            category: 'general' },
  { key: 'level_5',        name: 'Rising Star',     icon: '🏅', desc: 'Reach level 5',                         category: 'general' },
  { key: 'level_10',       name: 'Master',          icon: '🏆', desc: 'Reach level 10',                        category: 'general' },
  { key: 'completions_100',name: 'Centurion',       icon: '💯', desc: 'Log 100 habit completions',              category: 'general' },
];

async function checkAchievements() {
  const [allLogs, profile, habits, unlockedList] = await Promise.all([
    DB.getAll('logs'),
    getProfile(),
    DB.getAll('habits'),
    DB.getAll('achievements'),
  ]);

  const unlockedKeys = new Set(unlockedList.map(a => a.key));
  const today = todayStr();
  const prayerIds = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];
  const completedLogs = allLogs.filter(l => l.completed);
  const todayLogs = new Set(completedLogs.filter(l => l.date === today).map(l => l.habit_id));
  const activeHabits = habits.filter(h => h.active);

  const streaks = await getAllStreaks();

  // Build date → completed habit set map for prayer week check
  const dateMap = {};
  completedLogs.forEach(l => {
    if (!dateMap[l.date]) dateMap[l.date] = new Set();
    dateMap[l.date].add(l.habit_id);
  });

  const checks = {
    first_prayer:    () => completedLogs.some(l => prayerIds.includes(l.habit_id)),
    full_five:       () => prayerIds.every(id => todayLogs.has(id)),
    fajr_7:          () => (streaks['fajr'] || 0) >= 7,
    prayer_week:     () => {
      for (let i = 0; i < 7; i++) {
        const d = new Date(); d.setDate(d.getDate() - i);
        const ds = d.toLocaleDateString('en-CA');
        if (!prayerIds.every(id => dateMap[ds] && dateMap[ds].has(id))) return false;
      }
      return true;
    },
    first_exercise:  () => completedLogs.some(l => l.habit_id === 'exercise'),
    exercise_10:     () => completedLogs.filter(l => l.habit_id === 'exercise').length >= 10,
    first_study:     () => completedLogs.some(l => l.habit_id === 'study'),
    study_600min:    () => completedLogs.filter(l => l.habit_id === 'study' && l.duration_min)
                              .reduce((s, l) => s + l.duration_min, 0) >= 600,
    perfect_day:     () => activeHabits.length > 0 && activeHabits.every(h => todayLogs.has(h.id)),
    streak_7:        () => Object.values(streaks).some(s => s >= 7),
    streak_30:       () => Object.values(streaks).some(s => s >= 30),
    level_5:         () => profile.level >= 5,
    level_10:        () => profile.level >= 10,
    completions_100: () => completedLogs.length >= 100,
  };

  const newlyUnlocked = [];
  for (const [key, check] of Object.entries(checks)) {
    if (!unlockedKeys.has(key) && check()) {
      await DB.put('achievements', { key, unlocked_at: new Date().toISOString() });
      const def = ACHIEVEMENT_DEFS.find(a => a.key === key);
      if (def) newlyUnlocked.push(def);
    }
  }
  return newlyUnlocked;
}
