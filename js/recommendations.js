async function getRecommendations() {
  const [habits, allLogs, profile] = await Promise.all([
    DB.getAll('habits'),
    DB.getAll('logs'),
    getProfile(),
  ]);

  const activeHabits = habits.filter(h => h.active);
  const today = todayStr();
  const completedLogs = allLogs.filter(l => l.completed);
  const todayDone = new Set(completedLogs.filter(l => l.date === today).map(l => l.habit_id));

  const weekDates = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(); d.setDate(d.getDate() - i);
    return d.toLocaleDateString('en-CA');
  });
  const weekLogs = completedLogs.filter(l => weekDates.includes(l.date));

  const streaks = await getAllStreaks();
  const maxStreak = Math.max(0, ...Object.values(streaks));
  const topStreakHabit = activeHabits.find(h => (streaks[h.id] || 0) === maxStreak && maxStreak > 0);

  const prayerIds = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];
  const prayerWeekPossible = prayerIds.length * 7;
  const prayerWeekDone = weekLogs.filter(l => prayerIds.includes(l.habit_id)).length;
  const prayerPct = prayerWeekPossible > 0 ? Math.round((prayerWeekDone / prayerWeekPossible) * 100) : 0;

  const remaining = activeHabits.filter(h => !todayDone.has(h.id)).length;

  const tips = [];

  if (profile.hp < 30) {
    tips.push({ icon: '❤️', title: 'Low Health!', msg: `HP is critically low (${profile.hp}/100). Complete habits to restore it!`, priority: 0 });
  }

  if (remaining === 0 && activeHabits.length > 0) {
    tips.push({ icon: '✅', title: 'Perfect Day!', msg: 'All habits done! Daily Quest bonus XP earned.', priority: 0 });
  } else if (remaining <= 2 && remaining > 0) {
    tips.push({ icon: '🎯', title: 'Almost There!', msg: `${remaining} more habit${remaining > 1 ? 's' : ''} for a perfect day!`, priority: 1 });
  }

  if (prayerPct < 60) {
    tips.push({ icon: '🕌', title: 'Prayer Focus', msg: `Salah at ${prayerPct}% this week. Start with Fajr — it sets the tone of the day.`, priority: 1 });
  } else if (prayerPct === 100) {
    tips.push({ icon: '🌙', title: 'Perfect Prayers!', msg: 'All prayers done this week. Mashallah! Keep it going.', priority: 2 });
  }

  if (maxStreak >= 7 && topStreakHabit) {
    const { label } = getStreakMultiplier(maxStreak);
    tips.push({ icon: '🔥', title: `${maxStreak}-Day Streak!`, msg: `Your ${topStreakHabit.name} streak is on fire — you're earning ${label} XP!`, priority: 2 });
  }

  const exerciseLogs = completedLogs.filter(l => l.habit_id === 'exercise');
  if (exerciseLogs.length === 0) {
    tips.push({ icon: '💪', title: 'Start Moving', msg: 'Log your first exercise session — even a 20-min walk counts!', priority: 2 });
  } else {
    const lastEx = exerciseLogs.sort((a, b) => b.date.localeCompare(a.date))[0];
    const daysSince = Math.floor((new Date(today) - new Date(lastEx.date)) / 86400000);
    if (daysSince >= 3) {
      tips.push({ icon: '💪', title: 'Time to Move', msg: `${daysSince} days since your last workout. Get back to it!`, priority: 2 });
    }
  }

  const studyLogs = completedLogs.filter(l => l.habit_id === 'study' && l.duration_min);
  if (studyLogs.length >= 3) {
    const avg = studyLogs.reduce((s, l) => s + l.duration_min, 0) / studyLogs.length;
    if (avg < 30) {
      tips.push({ icon: '📚', title: 'Deeper Focus', msg: `Avg study session: ${Math.round(avg)} min. Try Pomodoro (25+5) for deeper focus.`, priority: 3 });
    }
  }

  return tips.sort((a, b) => a.priority - b.priority).slice(0, 4);
}
