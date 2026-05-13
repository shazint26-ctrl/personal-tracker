// ─── Toasts & Modals ───────────────────────────────────────────────────────────

function showXpFloat(el, xp) {
  const rect = el.getBoundingClientRect();
  const float = document.createElement('div');
  float.className = 'xp-float';
  float.textContent = `+${xp} XP`;
  float.style.left = rect.left + rect.width / 2 + 'px';
  float.style.top = rect.top + window.scrollY + 'px';
  document.body.appendChild(float);
  float.addEventListener('animationend', () => float.remove());
}

function showToast(icon, title, msg, type = 'info') {
  const container = document.getElementById('toast-container');
  const toast = document.createElement('div');
  toast.className = `toast toast-${type}`;
  toast.innerHTML = `<span class="toast-icon">${icon}</span><div><strong>${title}</strong><br><small>${msg}</small></div>`;
  container.appendChild(toast);
  requestAnimationFrame(() => toast.classList.add('show'));
  setTimeout(() => {
    toast.classList.remove('show');
    toast.addEventListener('transitionend', () => toast.remove());
  }, 3500);
}

function showLevelUp(level, title) {
  const modal = document.getElementById('levelup-modal');
  modal.querySelector('.levelup-level').textContent = `Level ${level}`;
  modal.querySelector('.levelup-title').textContent = title;
  modal.querySelector('.levelup-avatar').textContent = getAvatarEmoji(level);
  modal.classList.remove('hidden');
  setTimeout(() => modal.classList.add('hidden'), 3000);
}

// ─── Today View ────────────────────────────────────────────────────────────────

async function renderToday() {
  const el = document.getElementById('view-today');
  el.innerHTML = '<div class="loading">Loading...</div>';

  const [habits, profile, prayerTimes] = await Promise.all([
    DB.getAll('habits'),
    getProfile(),
    getPrayerTimes().catch(() => null),
  ]);

  const today = todayStr();
  const todayLogs = await getTodayLogs(today);
  const active = habits.filter(h => h.active).sort((a, b) => a.order - b.order);
  const prayers = active.filter(h => h.category === 'prayer');
  const others = active.filter(h => h.category !== 'prayer');

  const done = active.filter(h => todayLogs.has(h.id)).length;
  const total = active.length;
  const questPct = total > 0 ? Math.round((done / total) * 100) : 0;
  const questComplete = done === total && total > 0;

  const info = getLevelInfo(profile.total_xp);
  const hpPct = Math.round((profile.hp / profile.max_hp) * 100);
  const hpClass = hpPct >= 60 ? 'hp-high' : hpPct >= 30 ? 'hp-mid' : 'hp-low';

  const streaks = {};
  await Promise.all(active.map(async h => { streaks[h.id] = await getStreakForHabit(h.id); }));

  const circumference = 2 * Math.PI * 16;
  const dashArray = (questPct / 100) * circumference;

  el.innerHTML = `
    <div class="page-header">
      <div class="page-date">${formatDate(new Date())}</div>
    </div>

    <div class="character-card">
      <div class="char-avatar">${getAvatarEmoji(info.level)}</div>
      <div class="char-info">
        <div class="char-top-row">
          <span class="char-level-badge">Lv.${info.level}</span>
          <span class="char-title-text">${info.title}</span>
          <span class="char-xp-total">${profile.total_xp.toLocaleString()} XP</span>
        </div>
        <div class="stat-row">
          <span class="stat-label">HP</span>
          <div class="bar-track">
            <div class="bar-fill ${hpClass}" style="width:${hpPct}%"></div>
          </div>
          <span class="stat-value">${profile.hp}/${profile.max_hp}</span>
        </div>
        <div class="stat-row">
          <span class="stat-label">XP</span>
          <div class="bar-track">
            <div class="bar-fill xp-fill" style="width:${info.progress}%"></div>
          </div>
          <span class="stat-value">${info.next ? (info.xpForNext - info.xpIntoLevel) + ' left' : 'MAX'}</span>
        </div>
      </div>
    </div>

    <div class="quest-card ${questComplete ? 'quest-done' : ''}">
      <div class="quest-ring-wrap">
        <svg viewBox="0 0 40 40" class="quest-svg">
          <circle cx="20" cy="20" r="16" class="ring-track"/>
          <circle cx="20" cy="20" r="16" class="ring-progress"
            stroke-dasharray="${dashArray} ${circumference}"/>
        </svg>
        <span class="quest-pct">${questPct}%</span>
      </div>
      <div class="quest-text">
        <div class="quest-label">Daily Quest</div>
        <div class="quest-sub">${done}/${total} complete${questComplete ? ' · <span class="bonus-tag">+50 XP bonus!</span>' : ''}</div>
      </div>
      ${questComplete ? '<div class="quest-star">⭐</div>' : ''}
    </div>

    <div class="section-head">
      <span>🕌 Prayers</span>
      <span class="badge">${prayers.filter(h => todayLogs.has(h.id)).length}/${prayers.length}</span>
    </div>
    <div class="prayers-grid">
      ${prayers.map(h => {
        const done = todayLogs.has(h.id);
        const s = streaks[h.id] || 0;
        const pt = prayerTimes ? prayerTimes[h.id] : null;
        return `
          <button class="prayer-card ${done ? 'done' : ''}" data-id="${h.id}" onclick="App.onToggle('${h.id}', this)">
            <span class="p-icon">${h.icon}</span>
            <span class="p-name">${h.name}</span>
            ${pt ? `<span class="p-time">${formatTime(pt)}</span>` : ''}
            ${s >= 2 ? `<span class="p-streak">${s}🔥</span>` : ''}
            <span class="p-check">${done ? '✓' : ''}</span>
          </button>`;
      }).join('')}
    </div>

    ${others.length > 0 ? `
    <div class="section-head">
      <span>⚡ Habits</span>
      <span class="badge">${others.filter(h => todayLogs.has(h.id)).length}/${others.length}</span>
    </div>
    <div class="habits-list">
      ${others.map(h => {
        const done = todayLogs.has(h.id);
        const log = todayLogs.get(h.id);
        const s = streaks[h.id] || 0;
        const { label: ml } = getStreakMultiplier(s);
        const cc = getCategoryColor(h.category);
        return `
          <div class="habit-row ${done ? 'done' : ''}">
            <span class="h-icon" style="background:${cc}22;color:${cc}">${h.icon}</span>
            <div class="h-info">
              <span class="h-name">${h.name}</span>
              <span class="h-meta">
                ${s >= 2 ? `<span class="streak-chip">${s}d ${ml}</span>` : ''}
                ${log && log.duration_min ? `<span class="dur-chip">${log.duration_min} min</span>` : ''}
              </span>
            </div>
            <div class="h-actions">
              ${(h.category === 'fitness' || h.category === 'study') ?
                `<button class="btn-icon" title="Log details" onclick="App.openLog('${h.id}')">📝</button>` : ''}
              <button class="btn-toggle ${done ? 'done' : ''}" onclick="App.onToggle('${h.id}', this)">${done ? '✓' : '○'}</button>
            </div>
          </div>`;
      }).join('')}
    </div>` : ''}

    ${!prayerTimes ? `
    <div class="location-prompt">
      <button class="btn-outline" onclick="App.requestLocation()">📍 Enable prayer times</button>
    </div>` : ''}
  `;
}

// ─── Habits View ───────────────────────────────────────────────────────────────

async function renderHabits() {
  const el = document.getElementById('view-habits');
  const [habits, allLogs] = await Promise.all([DB.getAll('habits'), DB.getAll('logs')]);
  const streaks = await getAllStreaks();
  const today = todayStr();
  const todayLogs = await getTodayLogs(today);

  const categories = [
    { key: 'prayer', label: '🕌 Prayers', color: '#7c6af7' },
    { key: 'fitness', label: '💪 Fitness', color: '#4ade80' },
    { key: 'study', label: '📚 Study', color: '#38bdf8' },
    { key: 'custom', label: '⭐ Custom', color: '#fb923c' },
  ];

  el.innerHTML = `
    <div class="page-header"><h2 class="page-title">Habits</h2></div>
    ${categories.map(cat => {
      const catHabits = habits.filter(h => h.category === cat.key).sort((a, b) => a.order - b.order);
      if (catHabits.length === 0 && cat.key !== 'custom') return '';
      return `
        <div class="section-head" style="--cat-color:${cat.color}">
          <span>${cat.label}</span>
        </div>
        <div class="habits-manage-list">
          ${catHabits.map(h => {
            const s = streaks[h.id] || 0;
            const completedTotal = allLogs.filter(l => l.habit_id === h.id && l.completed).length;
            const done = todayLogs.has(h.id);
            return `
              <div class="manage-row ${!h.active ? 'inactive' : ''}">
                <span class="h-icon" style="background:${cat.color}22;color:${cat.color}">${h.icon}</span>
                <div class="h-info">
                  <span class="h-name">${h.name}</span>
                  <span class="h-meta">
                    <span class="stat-chip">${s}d streak</span>
                    <span class="stat-chip">${completedTotal} total</span>
                    <span class="stat-chip">${h.xp} XP/day</span>
                  </span>
                </div>
                <div class="h-actions">
                  ${!h.is_builtin ? `<button class="btn-icon danger" onclick="App.deleteHabit('${h.id}')">🗑</button>` : ''}
                  <button class="btn-icon" onclick="App.toggleHabitActive('${h.id}')">${h.active ? '👁' : '👁‍🗨'}</button>
                </div>
              </div>`;
          }).join('')}
          ${cat.key === 'custom' ? `
            <button class="btn-add-habit" onclick="App.showAddHabit()">＋ Add custom habit</button>` : ''}
        </div>`;
    }).join('')}

    <!-- Add habit modal -->
    <div id="add-habit-modal" class="sheet hidden">
      <div class="sheet-content">
        <h3>New Habit</h3>
        <div class="form-group">
          <label>Name</label>
          <input id="new-habit-name" class="input" placeholder="e.g. Drink water" maxlength="30"/>
        </div>
        <div class="form-group">
          <label>Icon (emoji)</label>
          <input id="new-habit-icon" class="input input-sm" placeholder="⭐" maxlength="2"/>
        </div>
        <div class="btn-row">
          <button class="btn-outline" onclick="App.closeAddHabit()">Cancel</button>
          <button class="btn-primary" onclick="App.confirmAddHabit()">Add Habit</button>
        </div>
      </div>
    </div>
  `;
}

// ─── Log View ──────────────────────────────────────────────────────────────────

async function renderLog(preselect) {
  const el = document.getElementById('view-log');
  el.innerHTML = `
    <div class="page-header"><h2 class="page-title">Log Activity</h2></div>
    <div class="log-form card">
      <div class="form-group">
        <label>Category</label>
        <div class="tab-group" id="log-category">
          <button class="tab-btn ${preselect === 'exercise' ? 'active' : ''}" data-val="exercise" onclick="App.selectLogCat(this)">💪 Exercise</button>
          <button class="tab-btn ${preselect === 'study' ? 'active' : ''}" data-val="study" onclick="App.selectLogCat(this)">📚 Study</button>
        </div>
      </div>
      <div class="form-group">
        <label id="log-type-label">Type / Activity</label>
        <input id="log-type" class="input" placeholder="e.g. Running, Push-ups..." maxlength="50"/>
      </div>
      <div class="form-group">
        <label>Duration (minutes)</label>
        <input id="log-duration" class="input" type="number" min="1" max="720" placeholder="30"/>
      </div>
      <div class="form-group">
        <label>Notes <span class="optional">(optional)</span></label>
        <textarea id="log-notes" class="input input-ta" placeholder="How did it go?" rows="3"></textarea>
      </div>
      <div class="form-group">
        <label>Date</label>
        <input id="log-date" class="input" type="date" value="${todayStr()}"/>
      </div>
      <div class="xp-preview" id="log-xp-preview">≈ 30 XP</div>
      <button class="btn-primary btn-full" onclick="App.submitLog()">Save Session</button>
    </div>
  `;

  // Auto-select if preselect provided
  if (!preselect) {
    const first = el.querySelector('.tab-btn');
    if (first) first.classList.add('active');
  }

  // Live XP preview on duration change
  el.querySelector('#log-duration').addEventListener('input', e => {
    const base = el.querySelector('.tab-btn.active')?.dataset.val === 'exercise' ? 30 : 25;
    const extra = Math.floor((parseInt(e.target.value) || 0) / 5);
    el.querySelector('#log-xp-preview').textContent = `≈ ${base + extra} XP`;
  });
}

// ─── Achievements View ─────────────────────────────────────────────────────────

async function renderAchievements() {
  const el = document.getElementById('view-achievements');
  const unlocked = await DB.getAll('achievements');
  const unlockedMap = new Map(unlocked.map(a => [a.key, a]));

  const categories = [...new Set(ACHIEVEMENT_DEFS.map(a => a.category))];

  el.innerHTML = `
    <div class="page-header">
      <h2 class="page-title">Achievements</h2>
      <span class="ach-count">${unlocked.length}/${ACHIEVEMENT_DEFS.length}</span>
    </div>
    ${categories.map(cat => `
      <div class="section-head"><span>${cat.charAt(0).toUpperCase() + cat.slice(1)}</span></div>
      <div class="ach-grid">
        ${ACHIEVEMENT_DEFS.filter(a => a.category === cat).map(a => {
          const u = unlockedMap.get(a.key);
          return `
            <div class="ach-card ${u ? 'unlocked' : 'locked'}">
              <div class="ach-icon">${u ? a.icon : '🔒'}</div>
              <div class="ach-name">${a.name}</div>
              <div class="ach-desc">${u ? (new Date(u.unlocked_at).toLocaleDateString()) : a.desc}</div>
            </div>`;
        }).join('')}
      </div>
    `).join('')}
  `;
}

// ─── Stats View ────────────────────────────────────────────────────────────────

async function renderStats() {
  const el = document.getElementById('view-stats');
  el.innerHTML = '<div class="loading">Loading stats...</div>';

  const [habits, allLogs, profile, tips] = await Promise.all([
    DB.getAll('habits'),
    DB.getAll('logs'),
    getProfile(),
    getRecommendations(),
  ]);

  const streaks = await getAllStreaks();
  const completedLogs = allLogs.filter(l => l.completed);

  const weekDates = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(); d.setDate(d.getDate() - i);
    return d.toLocaleDateString('en-CA');
  }).reverse();

  const weekBars = weekDates.map(date => {
    const active = habits.filter(h => h.active);
    const done = completedLogs.filter(l => l.date === date).length;
    const max = active.length;
    const pct = max > 0 ? Math.round((done / max) * 100) : 0;
    const d = new Date(date + 'T12:00:00');
    return { label: d.toLocaleDateString('en-US', { weekday: 'short' }), pct, done, max };
  });

  const categoryStats = [
    { key: 'prayer', label: '🕌 Prayers', color: '#7c6af7', ids: ['fajr','dhuhr','asr','maghrib','isha'] },
    { key: 'fitness', label: '💪 Fitness', color: '#4ade80', ids: ['exercise'] },
    { key: 'study', label: '📚 Study', color: '#38bdf8', ids: ['study'] },
  ].map(cat => {
    const catHabits = habits.filter(h => cat.ids.includes(h.id) || h.category === cat.key);
    const total = catHabits.length * 7;
    const done = completedLogs.filter(l => weekDates.includes(l.date) && catHabits.some(h => h.id === l.habit_id)).length;
    const pct = total > 0 ? Math.round((done / total) * 100) : 0;
    return { ...cat, pct };
  });

  const info = getLevelInfo(profile.total_xp);

  el.innerHTML = `
    <div class="page-header"><h2 class="page-title">Stats</h2></div>

    <div class="stats-profile card">
      <div class="sp-avatar">${getAvatarEmoji(info.level)}</div>
      <div class="sp-info">
        <div class="sp-level">Level ${info.level} · ${info.title}</div>
        <div class="sp-xp">${profile.total_xp.toLocaleString()} XP total</div>
        <div class="sp-hp">HP: ${profile.hp}/${profile.max_hp}</div>
      </div>
    </div>

    <div class="section-head"><span>📅 This Week</span></div>
    <div class="week-chart card">
      ${weekBars.map(b => `
        <div class="week-bar-col">
          <div class="week-bar-wrap">
            <div class="week-bar" style="height:${b.pct}%;background:${b.pct >= 80 ? '#7c6af7' : b.pct >= 50 ? '#fbbf24' : '#f87171'}"></div>
          </div>
          <span class="week-label">${b.label}</span>
          <span class="week-pct">${b.pct}%</span>
        </div>`).join('')}
    </div>

    <div class="section-head"><span>📊 By Category</span></div>
    <div class="cat-stats card">
      ${categoryStats.map(c => `
        <div class="cat-stat-row">
          <span class="cat-stat-label">${c.label}</span>
          <div class="bar-track flex-1">
            <div class="bar-fill" style="width:${c.pct}%;background:${c.color}"></div>
          </div>
          <span class="cat-stat-pct">${c.pct}%</span>
        </div>`).join('')}
    </div>

    <div class="section-head"><span>🔥 Streaks</span></div>
    <div class="streaks-list card">
      ${habits.filter(h => h.active).sort((a, b) => (streaks[b.id] || 0) - (streaks[a.id] || 0)).map(h => {
        const s = streaks[h.id] || 0;
        const { label: ml } = getStreakMultiplier(s);
        return `
          <div class="streak-row">
            <span class="h-icon" style="color:${getCategoryColor(h.category)}">${h.icon}</span>
            <span class="h-name">${h.name}</span>
            <span class="streak-val">${s > 0 ? s + ' days ' + ml : '—'}</span>
          </div>`;
      }).join('')}
    </div>

    ${tips.length > 0 ? `
    <div class="section-head"><span>💡 Recommendations</span></div>
    <div class="tips-list">
      ${tips.map(t => `
        <div class="tip-card">
          <span class="tip-icon">${t.icon}</span>
          <div><strong>${t.title}</strong><br><small>${t.msg}</small></div>
        </div>`).join('')}
    </div>` : ''}
  `;
}

// ─── Settings View ─────────────────────────────────────────────────────────────

async function renderSettings() {
  const el = document.getElementById('view-settings');
  const theme = localStorage.getItem('tracker_theme') || 'dark';
  const loc = localStorage.getItem('tracker_location');
  const locLabel = loc ? (() => { const l = JSON.parse(loc); return `${l.lat.toFixed(2)}°, ${l.lng.toFixed(2)}°`; })() : 'Not set';

  el.innerHTML = `
    <div class="page-header"><h2 class="page-title">Settings</h2></div>

    <div class="settings-list card">
      <div class="setting-row">
        <div>
          <div class="setting-label">Theme</div>
          <div class="setting-sub">Current: ${theme}</div>
        </div>
        <button class="btn-toggle-sm" onclick="App.toggleTheme()">
          ${theme === 'dark' ? '☀️ Light' : '🌙 Dark'}
        </button>
      </div>
      <div class="setting-row">
        <div>
          <div class="setting-label">Prayer Times Location</div>
          <div class="setting-sub">${locLabel}</div>
        </div>
        <button class="btn-outline-sm" onclick="App.resetLocation()">📍 ${loc ? 'Reset' : 'Enable'}</button>
      </div>
      <div class="setting-row">
        <div>
          <div class="setting-label">Export Data</div>
          <div class="setting-sub">Download your data as JSON</div>
        </div>
        <button class="btn-outline-sm" onclick="App.exportData()">📥 Export</button>
      </div>
    </div>

    <div class="section-head"><span>ℹ️ About</span></div>
    <div class="card about-card">
      <p>Personal Tracker v1.0</p>
      <p>A gamified habit tracker — offline-first PWA.</p>
    </div>
  `;
}
