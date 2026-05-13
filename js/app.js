const VIEWS = { today: renderToday, habits: renderHabits, log: renderLog, achievements: renderAchievements, stats: renderStats, settings: renderSettings };

const App = {
  currentView: 'today',

  async init() {
    await seedHabits();
    this.applyTheme(localStorage.getItem('tracker_theme') || 'dark');
    this.setupNav();
    this.navigate('today');

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('sw.js').catch(() => {});
    }
  },

  setupNav() {
    document.querySelectorAll('.nav-btn').forEach(btn => {
      btn.addEventListener('click', () => this.navigate(btn.dataset.view));
    });
  },

  navigate(view) {
    this.currentView = view;
    document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
    document.getElementById('view-' + view).classList.add('active');
    document.querySelectorAll('.nav-btn').forEach(b => b.classList.toggle('active', b.dataset.view === view));
    if (VIEWS[view]) VIEWS[view]();
  },

  async onToggle(habitId, triggerEl) {
    const today = todayStr();
    const result = await toggleHabit(habitId, today);

    if (result.completed && result.xp > 0) {
      showXpFloat(triggerEl, result.xp);
      if (result.leveled_up) {
        const info = getLevelInfo(result.profile.total_xp);
        setTimeout(() => showLevelUp(result.new_level, info.title), 600);
      }
      const newAch = await checkAchievements();
      newAch.forEach((a, i) => setTimeout(() => showToast(a.icon, a.name, a.desc, 'achievement'), 800 + i * 1000));

      const questBonus = await checkDailyQuest(today);
      if (questBonus) showToast('⭐', 'Daily Quest Complete!', '+50 bonus XP earned!', 'success');
    }

    if (this.currentView === 'today') await renderToday();
  },

  openLog(habitId) {
    const cat = habitId === 'exercise' ? 'exercise' : 'study';
    this.navigate('log');
    document.getElementById('view-log').dataset.preselect = habitId;
    renderLog(cat);
  },

  selectLogCat(btn) {
    document.querySelectorAll('#log-category .tab-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    const label = document.getElementById('log-type-label');
    if (label) label.textContent = btn.dataset.val === 'exercise' ? 'Exercise Type' : 'Subject';
    const base = btn.dataset.val === 'exercise' ? 30 : 25;
    const dur = parseInt(document.getElementById('log-duration')?.value) || 0;
    const preview = document.getElementById('log-xp-preview');
    if (preview) preview.textContent = `≈ ${base + Math.floor(dur / 5)} XP`;
  },

  async submitLog() {
    const catBtn = document.querySelector('#log-category .tab-btn.active');
    const habitId = catBtn ? catBtn.dataset.val : 'exercise';
    const type = document.getElementById('log-type')?.value?.trim();
    const duration = parseInt(document.getElementById('log-duration')?.value) || 0;
    const notes = document.getElementById('log-notes')?.value?.trim();
    const date = document.getElementById('log-date')?.value || todayStr();

    if (!duration) { showToast('⚠️', 'Duration required', 'Enter how many minutes.', 'warn'); return; }

    const result = await logSession(habitId, { duration_min: duration, notes, type }, date);

    if (result.xp > 0) {
      showToast('⚡', `+${result.xp} XP`, `${habitId === 'exercise' ? 'Workout' : 'Study session'} logged!`, 'success');
      if (result.leveled_up) {
        const info = getLevelInfo(result.profile.total_xp);
        setTimeout(() => showLevelUp(result.new_level, info.title), 600);
      }
      const newAch = await checkAchievements();
      newAch.forEach((a, i) => setTimeout(() => showToast(a.icon, a.name, a.desc, 'achievement'), 800 + i * 1000));
      const questBonus = await checkDailyQuest(date);
      if (questBonus) showToast('⭐', 'Daily Quest Complete!', '+50 bonus XP earned!', 'success');
    } else {
      showToast('📝', 'Session updated', 'Details saved.', 'info');
    }

    // Reset form
    ['log-type', 'log-duration', 'log-notes'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.value = '';
    });
    this.navigate('today');
  },

  showAddHabit() {
    document.getElementById('add-habit-modal')?.classList.remove('hidden');
  },

  closeAddHabit() {
    document.getElementById('add-habit-modal')?.classList.add('hidden');
  },

  async confirmAddHabit() {
    const name = document.getElementById('new-habit-name')?.value?.trim();
    const icon = document.getElementById('new-habit-icon')?.value?.trim() || '⭐';
    if (!name) { showToast('⚠️', 'Name required', 'Enter a habit name.', 'warn'); return; }
    await addCustomHabit(name, icon);
    this.closeAddHabit();
    showToast('✅', 'Habit added!', `"${name}" is now in your list.`, 'success');
    await renderHabits();
  },

  async deleteHabit(id) {
    if (!confirm('Delete this habit and all its data?')) return;
    await deleteCustomHabit(id);
    await renderHabits();
  },

  async toggleHabitActive(id) {
    await toggleHabitActive(id);
    await renderHabits();
  },

  async requestLocation() {
    try {
      clearLocation();
      await requestLocation();
      showToast('📍', 'Location set!', 'Prayer times will now show.', 'success');
      await renderToday();
    } catch {
      showToast('❌', 'Location denied', 'Enable location in browser settings.', 'warn');
    }
  },

  async resetLocation() {
    clearLocation();
    await this.requestLocation();
  },

  toggleTheme() {
    const current = localStorage.getItem('tracker_theme') || 'dark';
    const next = current === 'dark' ? 'light' : 'dark';
    this.applyTheme(next);
    renderSettings();
  },

  applyTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('tracker_theme', theme);
  },

  async exportData() {
    const [habits, logs, achievements, profile] = await Promise.all([
      DB.getAll('habits'), DB.getAll('logs'), DB.getAll('achievements'), getProfile(),
    ]);
    const data = JSON.stringify({ profile, habits, logs, achievements, exported_at: new Date().toISOString() }, null, 2);
    const blob = new Blob([data], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `tracker-export-${todayStr()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  },
};

document.addEventListener('DOMContentLoaded', () => App.init());
