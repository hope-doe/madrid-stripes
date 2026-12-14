// ===== Settings you can play with =====
const PX_PER_DAY = 2;              // width of one day's line, in pixels
const START_DATE = '1997-01-01';
const LATITUDE = 40.4168;          // Madrid
const LONGITUDE = -3.7038;

// Temperature (°C) → colour. Colours blend smoothly between stops.
const COLOUR_STOPS = [
  [-10, '#08306b'],
  [-5,  '#2171b5'],
  [-2,  '#9ecae1'],
  [0,   '#ffffff'],
  [5,   '#c7e9c0'],
  [12,  '#41ab5d'],
  [20,  '#d9ef8b'],
  [25,  '#fee08b'],
  [30,  '#fdae61'],
  [34,  '#e34a33'],
  [38,  '#b30000'],
  [42,  '#67001f'],
];

const SEASONS = ['Winter', 'Winter', 'Spring', 'Spring', 'Spring', 'Summer',
                 'Summer', 'Summer', 'Autumn', 'Autumn', 'Autumn', 'Winter'];

// ===== Page elements =====
const stripesEl = document.getElementById('stripes');
const labelEl = document.getElementById('label');
const todayEl = document.getElementById('today');
const statusEl = document.getElementById('status');

let days = [];   // [{ date: 'YYYY-MM-DD', temp: number }, ...]

// ===== 1. Get the data =====
function isoDate(d) {
  return d.toISOString().slice(0, 10);
}

function archiveUrl(endDate) {
  return 'https://archive-api.open-meteo.com/v1/archive'
    + `?latitude=${LATITUDE}&longitude=${LONGITUDE}`
    + `&start_date=${START_DATE}&end_date=${endDate}`
    + '&daily=temperature_2m_max&timezone=Europe%2FMadrid';
}

async function fetchData() {
  // Try up to today first; if the archive refuses, step back a little.
  const now = new Date();
  for (const daysBack of [0, 7, 14]) {
    const end = new Date(now.getTime() - daysBack * 86400000);
    const response = await fetch(archiveUrl(isoDate(end)));
    if (response.ok) return response.json();
  }
  throw new Error('The weather archive did not answer.');
}

function cleanData(json) {
  const dates = json.daily.time;
  const temps = json.daily.temperature_2m_max;

  // The archive lags a few days: drop empty days at the end.
  let last = temps.length - 1;
  while (last >= 0 && temps[last] === null) last--;

  // Fill any rare gap in the middle with the previous day's value.
  const result = [];
  let previous = temps.find(t => t !== null) ?? 15;
  for (let i = 0; i <= last; i++) {
    const t = temps[i] === null ? previous : temps[i];
    result.push({ date: dates[i], temp: t });
    previous = t;
  }
  return result;
}

// ===== 2. Colour =====
function hexToRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

const STOPS_RGB = COLOUR_STOPS.map(([t, hex]) => [t, hexToRgb(hex)]);

function colourFor(temp) {
  const first = STOPS_RGB[0];
  const last = STOPS_RGB[STOPS_RGB.length - 1];
  if (temp <= first[0]) return `rgb(${first[1].join(',')})`;
  if (temp >= last[0]) return `rgb(${last[1].join(',')})`;

  for (let i = 0; i < STOPS_RGB.length - 1; i++) {
    const [t0, c0] = STOPS_RGB[i];
    const [t1, c1] = STOPS_RGB[i + 1];
    if (temp >= t0 && temp <= t1) {
      const k = (temp - t0) / (t1 - t0);
      const rgb = c0.map((v, j) => Math.round(v + (c1[j] - v) * k));
      return `rgb(${rgb.join(',')})`;
    }
  }
}

// ===== 3. Draw: one canvas per year =====
function draw() {
  const byYear = new Map();
  for (const day of days) {
    const year = day.date.slice(0, 4);
    if (!byYear.has(year)) byYear.set(year, []);
    byYear.get(year).push(day);
  }

  for (const yearDays of byYear.values()) {
    const canvas = document.createElement('canvas');
    const width = yearDays.length * PX_PER_DAY;
    canvas.width = width;
    canvas.height = 1;                   // stretched to full height by CSS
    canvas.style.width = width + 'px';

    const ctx = canvas.getContext('2d');
    yearDays.forEach((day, i) => {
      ctx.fillStyle = colourFor(day.temp);
      ctx.fillRect(i * PX_PER_DAY, 0, PX_PER_DAY, 1);
    });
    stripesEl.appendChild(canvas);
  }
}

// ===== 4. Label + "today" =====
function seasonLabel(dateString) {
  const [y, m] = dateString.split('-').map(Number);
  const year = m === 12 ? y + 1 : y;     // December belongs to next year's winter
  return `${year} ${SEASONS[m - 1]}`;
}

let ticking = false;

function update() {
  ticking = false;

  // Which line sits at the horizontal centre of the screen?
  const centre = window.scrollX + window.innerWidth / 2 - stripesEl.offsetLeft;
  if (centre < 0 || days.length === 0) {
    labelEl.classList.remove('visible');
  } else {
    const index = Math.min(days.length - 1, Math.floor(centre / PX_PER_DAY));
    labelEl.textContent = seasonLabel(days[index].date);
    labelEl.classList.add('visible');
  }

  // Reached the right end?
  const atEnd = window.scrollX + window.innerWidth
    >= document.documentElement.scrollWidth - 4;
  todayEl.classList.toggle('visible', atEnd && days.length > 0);
}

// A normal mouse wheel scrolls up and down: turn that into sideways scrolling.
// Trackpad swipes that are already sideways are left alone.
function onWheel(event) {
  if (Math.abs(event.deltaY) > Math.abs(event.deltaX)) {
    event.preventDefault();
    window.scrollBy(event.deltaY, 0);
  }
}

function onScroll() {
  if (!ticking) {
    ticking = true;
    requestAnimationFrame(update);
  }
}

// ===== Start =====
async function start() {
  try {
    const json = await fetchData();
    days = cleanData(json);
    draw();
    statusEl.textContent = '';
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('wheel', onWheel, { passive: false });
    window.addEventListener('resize', onScroll);
    update();
  } catch (error) {
    console.error(error);
    statusEl.textContent = 'The data could not be loaded. Please try again later.';
  }
}

start();
