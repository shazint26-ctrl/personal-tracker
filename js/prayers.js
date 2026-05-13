const PRAYER_IDS = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];

function calcPrayerTimes(lat, lng) {
  const coords = new adhan.Coordinates(lat, lng);
  const params = adhan.CalculationMethod.MuslimWorldLeague();
  const times = new adhan.PrayerTimes(coords, new Date(), params);
  return {
    fajr:    times.fajr,
    dhuhr:   times.dhuhr,
    asr:     times.asr,
    maghrib: times.maghrib,
    isha:    times.isha,
  };
}

async function requestLocation() {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) { reject(new Error('Geolocation not supported')); return; }
    navigator.geolocation.getCurrentPosition(
      pos => {
        const loc = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        localStorage.setItem('tracker_location', JSON.stringify(loc));
        resolve(loc);
      },
      err => reject(err),
      { timeout: 10000 }
    );
  });
}

async function getPrayerTimes() {
  try {
    const stored = localStorage.getItem('tracker_location');
    const loc = stored ? JSON.parse(stored) : await requestLocation();
    return calcPrayerTimes(loc.lat, loc.lng);
  } catch {
    return null;
  }
}

function clearLocation() {
  localStorage.removeItem('tracker_location');
}
