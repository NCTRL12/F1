const API_BASE = window.location.protocol === "file:" ? "https://api.openf1.org/v1" : "/api/openf1/v1";

const FALLBACK_2026_DRIVERS = [
  ["1", "NOR", "Lando Norris", "Norris", "McLaren", "F47600"],
  ["3", "VER", "Max Verstappen", "Verstappen", "Red Bull Racing", "4781D7"],
  ["5", "BOR", "Gabriel Bortoleto", "Bortoleto", "Audi", "F50537"],
  ["6", "HAD", "Isack Hadjar", "Hadjar", "Red Bull Racing", "4781D7"],
  ["10", "GAS", "Pierre Gasly", "Gasly", "Alpine", "00A1E8"],
  ["11", "PER", "Sergio Perez", "Perez", "Cadillac", "909090"],
  ["12", "ANT", "Kimi Antonelli", "Antonelli", "Mercedes", "00D7B6"],
  ["14", "ALO", "Fernando Alonso", "Alonso", "Aston Martin", "229971"],
  ["16", "LEC", "Charles Leclerc", "Leclerc", "Ferrari", "ED1131"],
  ["18", "STR", "Lance Stroll", "Stroll", "Aston Martin", "229971"],
  ["23", "ALB", "Alexander Albon", "Albon", "Williams", "1868DB"],
  ["27", "HUL", "Nico Hulkenberg", "Hulkenberg", "Audi", "F50537"],
  ["30", "LAW", "Liam Lawson", "Lawson", "Racing Bulls", "6C98FF"],
  ["31", "OCO", "Esteban Ocon", "Ocon", "Haas F1 Team", "9C9FA2"],
  ["41", "LIN", "Arvid Lindblad", "Lindblad", "Racing Bulls", "6C98FF"],
  ["43", "COL", "Franco Colapinto", "Colapinto", "Alpine", "00A1E8"],
  ["44", "HAM", "Lewis Hamilton", "Hamilton", "Ferrari", "ED1131"],
  ["55", "SAI", "Carlos Sainz", "Sainz", "Williams", "1868DB"],
  ["63", "RUS", "George Russell", "Russell", "Mercedes", "00D7B6"],
  ["77", "BOT", "Valtteri Bottas", "Bottas", "Cadillac", "909090"],
  ["81", "PIA", "Oscar Piastri", "Piastri", "McLaren", "F47600"],
  ["87", "BEA", "Oliver Bearman", "Bearman", "Haas F1 Team", "9C9FA2"]
].map(([number, acronym, fullName, lastName, teamName, teamColour]) => ({
  driver_number: Number(number),
  name_acronym: acronym,
  broadcast_name: acronym,
  full_name: fullName,
  last_name: lastName,
  team_name: teamName,
  team_colour: teamColour,
  headshot_url: ""
}));

const state = {
  autoRefresh: true,
  activeTab: "laps",
  timers: [],
  sessions: [],
  session: null,
  meeting: null,
  drivers: [],
  selectedDriver: null,
  positions: [],
  intervals: [],
  laps: [],
  carData: [],
  locations: [],
  weather: [],
  raceControl: [],
  pits: [],
  stints: [],
  radio: [],
  overtakes: [],
  sessionResults: [],
  startingGrid: [],
  championshipDrivers: [],
  championshipTeams: [],
  errors: new Map(),
  lastUpdate: null,
  loading: false
};

window.__f1State = state;

const els = {};

document.addEventListener("DOMContentLoaded", () => {
  Object.assign(els, {
    sessionSummary: document.getElementById("sessionSummary"),
    sessionSelect: document.getElementById("sessionSelect"),
    driverSelect: document.getElementById("driverSelect"),
    autoRefreshBtn: document.getElementById("autoRefreshBtn"),
    refreshBtn: document.getElementById("refreshBtn"),
    driverCount: document.getElementById("driverCount"),
    timingTower: document.getElementById("timingTower"),
    trackTitle: document.getElementById("trackTitle"),
    circuitImage: document.getElementById("circuitImage"),
    trackCanvas: document.getElementById("trackCanvas"),
    trackEmpty: document.getElementById("trackEmpty"),
    lastUpdated: document.getElementById("lastUpdated"),
    driverCard: document.getElementById("driverCard"),
    speedMetric: document.getElementById("speedMetric"),
    speedMeter: document.getElementById("speedMeter"),
    rpmMetric: document.getElementById("rpmMetric"),
    rpmMeter: document.getElementById("rpmMeter"),
    throttleMetric: document.getElementById("throttleMetric"),
    brakeMetric: document.getElementById("brakeMetric"),
    gearMetric: document.getElementById("gearMetric"),
    drsMetric: document.getElementById("drsMetric"),
    weatherGrid: document.getElementById("weatherGrid"),
    raceControlFeed: document.getElementById("raceControlFeed"),
    pitFeed: document.getElementById("pitFeed"),
    radioFeed: document.getElementById("radioFeed"),
    tabContent: document.getElementById("tabContent")
  });

  bindEvents();
  renderEmptyShell();
  init().catch((error) => {
    console.error(error);
    state.errors.set("init", error.message);
    renderError("No se pudo cargar OpenF1. Revisa la conexion o prueba de nuevo.");
  });
});

function bindEvents() {
  els.sessionSelect.addEventListener("change", async (event) => {
    await loadSession(Number(event.target.value));
  });

  els.driverSelect.addEventListener("change", async (event) => {
    state.selectedDriver = Number(event.target.value);
    renderAll();
    await refreshTelemetry();
  });

  els.timingTower.addEventListener("click", async (event) => {
    const button = event.target.closest("[data-driver-number]");
    if (!button) return;
    state.selectedDriver = Number(button.dataset.driverNumber);
    els.driverSelect.value = String(state.selectedDriver);
    renderAll();
    await refreshTelemetry();
  });

  els.autoRefreshBtn.addEventListener("click", () => {
    state.autoRefresh = !state.autoRefresh;
    els.autoRefreshBtn.classList.toggle("is-active", state.autoRefresh);
    if (state.autoRefresh) {
      startTimers();
    } else {
      clearTimers();
    }
  });

  els.refreshBtn.addEventListener("click", refreshNow);

  document.querySelector(".tabs").addEventListener("click", (event) => {
    const button = event.target.closest("[data-tab]");
    if (!button) return;
    state.activeTab = button.dataset.tab;
    document.querySelectorAll(".tab-button").forEach((tab) => {
      tab.classList.toggle("is-active", tab.dataset.tab === state.activeTab);
    });
    renderTab();
  });

  window.addEventListener("resize", () => drawTrack());
}

async function init() {
  await loadSessions();
  if (!state.session) {
    renderError("OpenF1 no devolvio sesiones disponibles.");
    return;
  }
  await loadSession(state.session.session_key);
}

async function loadSessions() {
  const year = new Date().getFullYear();
  const [latest, season] = await Promise.all([
    apiMaybe("sessions", { session_key: "latest" }),
    apiMaybe("sessions", { year })
  ]);

  const byKey = new Map();
  [...season, ...latest].forEach((session) => {
    if (session && session.session_key) byKey.set(session.session_key, session);
  });

  state.sessions = [...byKey.values()].sort((a, b) => dateMs(b.date_start) - dateMs(a.date_start));
  state.session = latest[0] || state.sessions[0] || null;
  renderSessionOptions();
}

async function loadSession(sessionKey) {
  clearTimers();
  state.loading = true;
  const session = state.sessions.find((item) => Number(item.session_key) === Number(sessionKey));
  state.session = session || (await apiMaybe("sessions", { session_key: sessionKey }))[0] || state.session;

  resetSessionData();
  renderAll();

  const [drivers, meeting] = await Promise.all([
    apiMaybe("drivers", { session_key: state.session.session_key }),
    apiMaybe("meetings", { meeting_key: state.session.meeting_key })
  ]);

  state.drivers = (drivers.length ? drivers : fallbackDrivers(state.session)).sort((a, b) => {
    const team = String(a.team_name || "").localeCompare(String(b.team_name || ""));
    return team || String(a.last_name || a.full_name).localeCompare(String(b.last_name || b.full_name));
  });
  state.meeting = meeting[0] || null;
  state.selectedDriver =
    state.drivers.find((driver) => Number(driver.driver_number) === Number(state.selectedDriver))?.driver_number ||
    state.drivers[0]?.driver_number ||
    null;

  renderSessionOptions();
  renderDriverOptions();
  await refreshSlow(true);
  await refreshFast();
  await refreshTelemetry();
  state.loading = false;
  renderAll();
  startTimers();
}

function resetSessionData() {
  state.positions = [];
  state.intervals = [];
  state.laps = [];
  state.carData = [];
  state.locations = [];
  state.weather = [];
  state.raceControl = [];
  state.pits = [];
  state.stints = [];
  state.radio = [];
  state.overtakes = [];
  state.sessionResults = [];
  state.startingGrid = [];
  state.championshipDrivers = [];
  state.championshipTeams = [];
  state.errors.clear();
}

async function refreshNow() {
  els.refreshBtn.classList.add("is-spinning");
  try {
    await refreshSlow(true);
    await refreshFast();
    await refreshTelemetry();
  } finally {
    els.refreshBtn.classList.remove("is-spinning");
  }
}

function startTimers() {
  clearTimers();
  if (!state.autoRefresh || !state.session) return;

  const live = isLiveSession();
  const fastMs = live ? 4200 : 30000;
  const telemetryMs = live ? 3200 : 30000;
  const slowMs = live ? 22000 : 60000;

  state.timers.push(setInterval(refreshFast, fastMs));
  state.timers.push(setInterval(refreshTelemetry, telemetryMs));
  state.timers.push(setInterval(() => refreshSlow(false), slowMs));
  state.timers.push(setInterval(renderSessionSummary, 1000));
}

function clearTimers() {
  state.timers.forEach((timer) => clearInterval(timer));
  state.timers = [];
}

async function refreshFast() {
  if (!state.session) return;
  const sessionKey = state.session.session_key;
  const feedSince = windowStartIso(5400);
  const weatherSince = windowStartIso(7200);
  const intervalSince = windowStartIso(1200);

  const fast = await requestGroup(
    [
      ["positions", () => apiMaybe("position", { session_key: sessionKey })],
      ["intervals", () => apiMaybe("intervals", { session_key: sessionKey, "date>=": intervalSince }, { session_key: sessionKey })],
      ["weather", () => apiMaybe("weather", { session_key: sessionKey, "date>=": weatherSince }, { session_key: sessionKey })],
      ["raceControl", () => apiMaybe("race_control", { session_key: sessionKey, "date>=": feedSince }, { session_key: sessionKey })]
    ],
    2
  );

  if (fast.positions.length) state.positions = fast.positions;
  if (fast.intervals.length) state.intervals = fast.intervals;
  if (fast.weather.length) state.weather = fast.weather;
  if (fast.raceControl.length) state.raceControl = fast.raceControl;
  state.lastUpdate = new Date();
  renderAll();
}

async function refreshSlow() {
  if (!state.session) return;
  const sessionKey = state.session.session_key;

  const slow = await requestGroup(
    [
      ["sessionResults", () => apiMaybe("session_result", { session_key: sessionKey })],
      ["laps", () => apiMaybe("laps", { session_key: sessionKey })],
      ["stints", () => apiMaybe("stints", { session_key: sessionKey })],
      ["pits", () => apiMaybe("pit", { session_key: sessionKey })],
      ["radio", () => apiMaybe("team_radio", { session_key: sessionKey })],
      ["overtakes", () => apiMaybe("overtakes", { session_key: sessionKey })],
      ["startingGrid", () => apiMaybe("starting_grid", { session_key: sessionKey })],
      ["championshipDrivers", () => apiMaybe("championship_drivers", { session_key: sessionKey })],
      ["championshipTeams", () => apiMaybe("championship_teams", { session_key: sessionKey })]
    ],
    3
  );

  state.sessionResults = slow.sessionResults;
  state.laps = slow.laps;
  state.stints = slow.stints;
  state.pits = slow.pits;
  state.radio = slow.radio;
  state.overtakes = slow.overtakes;
  state.startingGrid = slow.startingGrid;
  state.championshipDrivers = slow.championshipDrivers;
  state.championshipTeams = slow.championshipTeams;
  state.lastUpdate = new Date();
  renderAll();
}

async function refreshTelemetry() {
  if (!state.session) return;
  const sessionKey = state.session.session_key;
  const since = windowStartIso(isLiveSession() ? 45 : 180);
  const driverNumber = state.selectedDriver || state.drivers[0]?.driver_number;

  const [allCars, selectedCar, locations] = await Promise.all([
    apiMaybe("car_data", { session_key: sessionKey, "date>=": since }),
    driverNumber
      ? apiMaybe(
          "car_data",
          { session_key: sessionKey, driver_number: driverNumber, "date>=": since },
          { session_key: sessionKey, driver_number: driverNumber }
        )
      : Promise.resolve([]),
    apiMaybe(
      "location",
      { session_key: sessionKey, "date>=": since },
      driverNumber ? { session_key: sessionKey, driver_number: driverNumber } : null
    )
  ]);

  state.carData = allCars.length ? allCars : selectedCar;
  if (locations.length) state.locations = locations;
  state.lastUpdate = new Date();
  renderAll();
}

async function apiMaybe(endpoint, params = {}, fallbackParams = null) {
  try {
    const data = await api(endpoint, params);
    if (data.length || !fallbackParams) return data;
    return await api(endpoint, fallbackParams);
  } catch (error) {
    state.errors.set(endpoint, error.message);
    return [];
  }
}

async function requestGroup(entries, limit = 3) {
  const result = Object.fromEntries(entries.map(([key]) => [key, []]));
  let cursor = 0;

  async function worker() {
    while (cursor < entries.length) {
      const [key, task] = entries[cursor];
      cursor += 1;
      result[key] = await task();
      await pause(120);
    }
  }

  await Promise.all(Array.from({ length: Math.min(limit, entries.length) }, worker));
  return result;
}

function pause(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function api(endpoint, params = {}) {
  const url = new URL(`${API_BASE}/${endpoint}`, window.location.origin);
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== "") {
      url.searchParams.append(key, value);
    }
  });

  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`${endpoint}: ${response.status}`);
  }

  const data = await response.json();
  return Array.isArray(data) ? data : [];
}

function renderAll() {
  renderSessionSummary();
  renderDriverOptions();
  renderTimingTower();
  renderDriverCard();
  renderTelemetryMetrics();
  renderWeather();
  renderFeeds();
  renderTab();
  drawTrack();
  paintIcons();
}

function renderEmptyShell() {
  els.timingTower.innerHTML = emptyState("Sin datos de clasificacion");
  els.weatherGrid.innerHTML = "";
  els.raceControlFeed.innerHTML = emptyState("Sin mensajes");
  els.pitFeed.innerHTML = emptyState("Sin paradas");
  els.radioFeed.innerHTML = emptyState("Sin radio");
  els.tabContent.innerHTML = emptyState("Sin datos");
  paintIcons();
}

function renderError(message) {
  els.sessionSummary.innerHTML = `
    <span class="status-dot"></span>
    <div><strong>Error de datos</strong><small>${escapeHtml(message)}</small></div>
  `;
  els.timingTower.innerHTML = emptyState(message);
  els.tabContent.innerHTML = emptyState(message);
}

function renderSessionOptions() {
  els.sessionSelect.innerHTML = state.sessions
    .map((session) => {
      const label = `${session.year} ${session.country_name || ""} - ${session.session_name}`;
      return `<option value="${session.session_key}">${escapeHtml(label)}</option>`;
    })
    .join("");

  if (state.session) {
    els.sessionSelect.value = String(state.session.session_key);
  }
}

function renderDriverOptions() {
  if (!state.drivers.length) {
    els.driverSelect.innerHTML = `<option>Sin pilotos</option>`;
    return;
  }

  els.driverSelect.innerHTML = state.drivers
    .map((driver) => {
      const label = `${driver.name_acronym || driver.driver_number} - ${driver.last_name || driver.full_name}`;
      return `<option value="${driver.driver_number}">${escapeHtml(label)}</option>`;
    })
    .join("");

  if (state.selectedDriver) {
    els.driverSelect.value = String(state.selectedDriver);
  }
}

function renderSessionSummary() {
  if (!state.session) return;
  const live = isLiveSession();
  const session = state.session;
  const meetingName = session.meeting_name || state.meeting?.meeting_name || `${session.country_name || ""} GP`;
  const status = live ? "En vivo" : state.loading ? "Cargando" : "Ultima sesion";
  const detail = `${session.session_name} / ${session.circuit_short_name || state.meeting?.circuit_short_name || "Circuito"} / ${formatDate(session.date_start)}`;

  els.sessionSummary.innerHTML = `
    <span class="status-dot ${live ? "is-live" : ""}"></span>
    <div>
      <strong>${escapeHtml(status)} - ${escapeHtml(meetingName)}</strong>
      <small>${escapeHtml(detail)}</small>
    </div>
  `;

  els.trackTitle.textContent = session.circuit_short_name || state.meeting?.circuit_short_name || "Mapa de pista";
  els.lastUpdated.textContent = state.lastUpdate ? `Sync ${formatClock(state.lastUpdate)}` : "--";

  const circuitImage = state.meeting?.circuit_image || session.circuit_image;
  if (circuitImage) {
    els.circuitImage.src = circuitImage;
    els.circuitImage.style.display = "block";
  } else {
    els.circuitImage.removeAttribute("src");
    els.circuitImage.style.display = "none";
  }
}

function renderTimingTower() {
  const standings = buildStandings();
  els.driverCount.textContent = `${standings.length} pilotos`;

  if (!standings.length) {
    els.timingTower.innerHTML = emptyState("Sin pilotos en esta sesion");
    return;
  }

  els.timingTower.innerHTML = standings
    .map((row) => {
      const driver = row.driver;
      const selected = Number(driver.driver_number) === Number(state.selectedDriver);
      const position = row.position ? `P${row.position}` : row.result?.dnf ? "DNF" : row.result?.dns ? "DNS" : "--";
      const gap = row.gap || "--";
      const lap = row.lap ? `L${row.lap}` : "--";
      return `
        <button class="tower-row ${selected ? "is-selected" : ""}" type="button" data-driver-number="${driver.driver_number}" style="--team:${teamColor(driver)}">
          <span class="position">${escapeHtml(position)}</span>
          <span class="driver-line">
            <strong>${escapeHtml(driver.name_acronym || driver.broadcast_name || driver.full_name)}</strong>
            <span>${escapeHtml(driver.team_name || "Equipo")}</span>
          </span>
          <span class="gap-cell">${escapeHtml(gap)}</span>
          <span class="lap-cell">${escapeHtml(lap)}</span>
        </button>
      `;
    })
    .join("");
}

function renderDriverCard() {
  const driver = driverByNumber(state.selectedDriver) || state.drivers[0];
  if (!driver) {
    els.driverCard.innerHTML = emptyState("Selecciona un piloto");
    return;
  }

  const standings = buildStandings();
  const row = standings.find((item) => Number(item.driver.driver_number) === Number(driver.driver_number));
  const position = row?.position ? `P${row.position}` : row?.result?.dnf ? "DNF" : "--";
  const best = row?.bestLap ? formatLap(row.bestLap.lap_duration) : "--";

  els.driverCard.style.setProperty("--team", teamColor(driver));
  const portrait = driver.headshot_url
    ? `<img class="driver-photo" src="${escapeAttribute(driver.headshot_url)}" alt="${escapeAttribute(driver.full_name || "Piloto")}" />`
    : `<div class="driver-photo driver-placeholder">${escapeHtml(driver.name_acronym || "--")}</div>`;

  els.driverCard.innerHTML = `
    ${portrait}
    <div class="driver-meta">
      <strong>${escapeHtml(driver.full_name || driver.broadcast_name || "Piloto")}</strong>
      <span>${escapeHtml(position)} / Best ${escapeHtml(best)}</span>
      <div class="team-chip">${escapeHtml(driver.team_name || "Equipo")}</div>
    </div>
  `;
}

function renderTelemetryMetrics() {
  const latestCar = latestByDriver(state.carData).get(Number(state.selectedDriver));
  const speed = numberOrNull(latestCar?.speed);
  const rpm = numberOrNull(latestCar?.rpm);
  const throttle = numberOrNull(latestCar?.throttle);
  const brake = numberOrNull(latestCar?.brake);
  const gear = latestCar?.n_gear ?? null;
  const drs = Number(latestCar?.drs);

  els.speedMetric.textContent = speed === null ? "--" : `${Math.round(speed)} km/h`;
  els.rpmMetric.textContent = rpm === null ? "--" : rpm.toLocaleString("es-ES");
  els.throttleMetric.textContent = throttle === null ? "--" : `${Math.round(throttle)}%`;
  els.brakeMetric.textContent = brake === null ? "--" : brake > 0 ? "ON" : "OFF";
  els.gearMetric.textContent = gear === null || gear === undefined ? "--" : String(gear);
  els.drsMetric.textContent = [10, 12, 14].includes(drs) ? "ON" : Number.isFinite(drs) ? "OFF" : "--";

  els.speedMeter.style.width = `${Math.min(100, ((speed || 0) / 360) * 100)}%`;
  els.rpmMeter.style.width = `${Math.min(100, ((rpm || 0) / 13000) * 100)}%`;
}

function renderWeather() {
  const latest = latestRow(state.weather);
  if (!latest) {
    els.weatherGrid.innerHTML = `
      <div class="weather-item"><span>Estado</span><strong>--</strong></div>
      <div class="weather-item"><span>Pista</span><strong>--</strong></div>
      <div class="weather-item"><span>Aire</span><strong>--</strong></div>
      <div class="weather-item"><span>Viento</span><strong>--</strong></div>
    `;
    return;
  }

  const rain = Number(latest.rainfall) > 0 ? "Lluvia" : "Seco";
  els.weatherGrid.innerHTML = `
    ${weatherItem("Estado", rain)}
    ${weatherItem("Pista", formatNumber(latest.track_temperature, " C"))}
    ${weatherItem("Aire", formatNumber(latest.air_temperature, " C"))}
    ${weatherItem("Viento", formatNumber(latest.wind_speed, " m/s"))}
    ${weatherItem("Humedad", formatNumber(latest.humidity, "%"))}
    ${weatherItem("Presion", formatNumber(latest.pressure, " mb"))}
  `;
}

function renderFeeds() {
  renderRaceControlFeed();
  renderPitFeed();
  renderRadioFeed();
}

function renderRaceControlFeed() {
  const rows = [...state.raceControl].sort(sortByDateDesc).slice(0, 10);
  if (!rows.length) {
    els.raceControlFeed.innerHTML = emptyState("Sin mensajes de direccion de carrera");
    return;
  }

  els.raceControlFeed.innerHTML = rows
    .map((row) => {
      const accent = flagColor(row.flag || row.category);
      const label = [row.category, row.flag].filter(Boolean).join(" / ") || "Evento";
      const driver = row.driver_number ? `Car ${row.driver_number}` : row.scope || "Track";
      return `
        <article class="event" style="--accent:${accent}">
          <strong>${escapeHtml(label)}</strong>
          <small>${escapeHtml(driver)} / ${escapeHtml(formatClock(row.date))}</small>
          <div>${escapeHtml(row.message || "Sin descripcion")}</div>
        </article>
      `;
    })
    .join("");
}

function renderPitFeed() {
  const rows = [...state.pits].sort(sortByDateDesc).slice(0, 8);
  if (!rows.length) {
    els.pitFeed.innerHTML = emptyState("Sin pasos por boxes");
    return;
  }

  els.pitFeed.innerHTML = rows
    .map((row) => {
      const driver = driverByNumber(row.driver_number);
      const stop = numberOrNull(row.stop_duration);
      const lane = numberOrNull(row.lane_duration ?? row.pit_duration);
      return `
        <article class="event" style="--accent:${teamColor(driver)}">
          <strong>${escapeHtml(driverLabel(driver, row.driver_number))}</strong>
          <small>Lap ${escapeHtml(row.lap_number ?? "--")} / ${escapeHtml(formatClock(row.date))}</small>
          <div>Stop ${stop === null ? "--" : `${stop.toFixed(2)}s`} / Lane ${lane === null ? "--" : `${lane.toFixed(1)}s`}</div>
        </article>
      `;
    })
    .join("");
}

function renderRadioFeed() {
  const rows = [...state.radio].sort(sortByDateDesc).slice(0, 5);
  if (!rows.length) {
    els.radioFeed.innerHTML = emptyState("Sin clips de radio");
    return;
  }

  els.radioFeed.innerHTML = rows
    .map((row) => {
      const driver = driverByNumber(row.driver_number);
      return `
        <article class="event" style="--accent:${teamColor(driver)}">
          <strong>${escapeHtml(driverLabel(driver, row.driver_number))}</strong>
          <small>${escapeHtml(formatClock(row.date))}</small>
          <audio controls preload="none" src="${escapeAttribute(row.recording_url || "")}"></audio>
        </article>
      `;
    })
    .join("");
}

function renderTab() {
  if (state.activeTab === "laps") renderLapsTab();
  if (state.activeTab === "stints") renderStintsTab();
  if (state.activeTab === "overtakes") renderOvertakesTab();
  if (state.activeTab === "championship") renderChampionshipTab();
}

function renderLapsTab() {
  const standings = buildStandings().slice(0, 12);
  if (!standings.length) {
    els.tabContent.innerHTML = emptyState("Sin vueltas");
    return;
  }

  els.tabContent.innerHTML = `
    <div class="data-grid">
      ${standings
        .map((row) => {
          const driver = row.driver;
          const last = row.lastLap;
          const best = row.bestLap;
          return `
            <article class="data-card">
              <header style="border-left:4px solid ${teamColor(driver)}">
                <strong>${escapeHtml(driverLabel(driver))}</strong>
                <span>${escapeHtml(row.position ? `P${row.position}` : "--")}</span>
              </header>
              <div class="rows">
                ${
                  last || best
                    ? `
                      ${dataRow("Ultima", last ? formatLap(last.lap_duration) : "--", last ? `L${last.lap_number}` : "--")}
                      ${dataRow("Mejor", best ? formatLap(best.lap_duration) : "--", best ? `L${best.lap_number}` : "--")}
                      ${dataRow("Sectores", sectorText(last, 1), `${sectorText(last, 2)} / ${sectorText(last, 3)}`)}
                    `
                    : `
                      ${dataRow("Resultado", row.gap || "--", row.result?.duration ? formatLap(row.result.duration) : "--")}
                      ${dataRow("Vueltas", row.result?.number_of_laps ?? "--", row.result?.points !== undefined ? `${row.result.points} pts` : "--")}
                      ${dataRow("Estado", row.result?.dnf ? "DNF" : row.result?.dns ? "DNS" : "OK", state.session?.session_name || "--")}
                    `
                }
              </div>
            </article>
          `;
        })
        .join("")}
    </div>
  `;
}

function renderStintsTab() {
  const current = state.drivers
    .map((driver) => ({ driver, stint: currentStint(driver.driver_number) }))
    .filter((item) => item.stint)
    .sort((a, b) => Number(a.stint.lap_start || 0) - Number(b.stint.lap_start || 0));

  if (!current.length) {
    els.tabContent.innerHTML = emptyState("Sin stints publicados");
    return;
  }

  els.tabContent.innerHTML = `
    <div class="data-grid">
      ${current
        .map(({ driver, stint }) => `
          <article class="data-card">
            <header style="border-left:4px solid ${teamColor(driver)}">
              <strong>${escapeHtml(driverLabel(driver))}</strong>
              <span>${escapeHtml(stint.compound || "TYRE")}</span>
            </header>
            <div class="rows">
              ${dataRow("Stint", stint.stint_number ?? "--", `Lap ${stint.lap_start ?? "--"}-${stint.lap_end ?? "--"}`)}
              ${dataRow("Edad inicial", stint.tyre_age_at_start ?? "--", "vueltas")}
              ${dataRow("Compuesto", stint.compound || "--", stint.driver_number || "")}
            </div>
          </article>
        `)
        .join("")}
    </div>
  `;
}

function renderOvertakesTab() {
  const rows = [...state.overtakes].sort(sortByDateDesc).slice(0, 24);
  if (!rows.length) {
    els.tabContent.innerHTML = emptyState("Sin adelantamientos publicados");
    return;
  }

  els.tabContent.innerHTML = `
    <div class="data-grid">
      ${rows
        .map((row) => {
          const overtaking = driverByNumber(row.overtaking_driver_number);
          const overtaken = driverByNumber(row.overtaken_driver_number);
          return `
            <article class="data-card">
              <header style="border-left:4px solid ${teamColor(overtaking)}">
                <strong>${escapeHtml(driverLabel(overtaking, row.overtaking_driver_number))}</strong>
                <span>P${escapeHtml(row.position ?? "--")}</span>
              </header>
              <div class="rows">
                ${dataRow("Supera a", driverLabel(overtaken, row.overtaken_driver_number), formatClock(row.date))}
                ${dataRow("Sesion", state.session?.session_name || "--", state.session?.circuit_short_name || "--")}
              </div>
            </article>
          `;
        })
        .join("")}
    </div>
  `;
}

function renderChampionshipTab() {
  const drivers = [...state.championshipDrivers]
    .sort((a, b) => Number(a.position_current || 99) - Number(b.position_current || 99))
    .slice(0, 12);
  const teams = [...state.championshipTeams]
    .sort((a, b) => Number(a.position_current || 99) - Number(b.position_current || 99))
    .slice(0, 12);

  if (!drivers.length && !teams.length) {
    els.tabContent.innerHTML = emptyState("Campeonato disponible solo en sesiones de carrera");
    return;
  }

  els.tabContent.innerHTML = `
    <div class="data-grid">
      <article class="data-card">
        <header><strong>Pilotos</strong><span>Pts</span></header>
        <div class="rows">
          ${drivers
            .map((row) => {
              const driver = driverByNumber(row.driver_number);
              return dataRow(
                `${row.position_current || "--"} ${driverLabel(driver, row.driver_number)}`,
                row.points_current ?? "--",
                delta(row.points_current, row.points_start)
              );
            })
            .join("")}
        </div>
      </article>
      <article class="data-card">
        <header><strong>Constructores</strong><span>Pts</span></header>
        <div class="rows">
          ${teams
            .map((row) =>
              dataRow(
                `${row.position_current || "--"} ${row.team_name || "Equipo"}`,
                row.points_current ?? "--",
                delta(row.points_current, row.points_start)
              )
            )
            .join("")}
        </div>
      </article>
    </div>
  `;
}

function drawTrack() {
  const canvas = els.trackCanvas;
  const rect = canvas.getBoundingClientRect();
  if (!rect.width || !rect.height) return;

  const dpr = window.devicePixelRatio || 1;
  canvas.width = Math.floor(rect.width * dpr);
  canvas.height = Math.floor(rect.height * dpr);

  const ctx = canvas.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, rect.width, rect.height);

  const points = state.locations
    .filter((row) => Number.isFinite(Number(row.x)) && Number.isFinite(Number(row.y)))
    .slice(-5000);

  const latest = [...latestByDriver(points).values()].filter((row) => row.x !== undefined && row.y !== undefined);
  const hasCoordinates = points.length > 4 && latest.length > 0;
  els.trackEmpty.classList.toggle("is-hidden", hasCoordinates || Boolean(state.meeting?.circuit_image));

  if (!hasCoordinates) return;

  const bounds = points.reduce(
    (box, point) => ({
      minX: Math.min(box.minX, Number(point.x)),
      maxX: Math.max(box.maxX, Number(point.x)),
      minY: Math.min(box.minY, Number(point.y)),
      maxY: Math.max(box.maxY, Number(point.y))
    }),
    { minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity }
  );

  const project = (point) => {
    const pad = Math.max(28, Math.min(rect.width, rect.height) * 0.08);
    const rangeX = Math.max(1, bounds.maxX - bounds.minX);
    const rangeY = Math.max(1, bounds.maxY - bounds.minY);
    return {
      x: pad + ((Number(point.x) - bounds.minX) / rangeX) * (rect.width - pad * 2),
      y: pad + ((Number(point.y) - bounds.minY) / rangeY) * (rect.height - pad * 2)
    };
  };

  ctx.save();
  ctx.globalAlpha = 0.18;
  ctx.fillStyle = "#ffffff";
  for (let index = 0; index < points.length; index += Math.max(1, Math.floor(points.length / 1600))) {
    const point = project(points[index]);
    ctx.fillRect(point.x, point.y, 1.2, 1.2);
  }
  ctx.restore();

  const selectedPath = points
    .filter((point) => Number(point.driver_number) === Number(state.selectedDriver))
    .sort(sortByDateAsc)
    .slice(-260);

  if (selectedPath.length > 1) {
    const driver = driverByNumber(state.selectedDriver);
    ctx.beginPath();
    selectedPath.forEach((point, index) => {
      const projected = project(point);
      if (index === 0) ctx.moveTo(projected.x, projected.y);
      else ctx.lineTo(projected.x, projected.y);
    });
    ctx.lineWidth = 3;
    ctx.strokeStyle = teamColor(driver);
    ctx.shadowColor = teamColor(driver);
    ctx.shadowBlur = 16;
    ctx.stroke();
    ctx.shadowBlur = 0;
  }

  latest.forEach((point) => {
    const driver = driverByNumber(point.driver_number);
    const projected = project(point);
    const selected = Number(point.driver_number) === Number(state.selectedDriver);
    ctx.beginPath();
    ctx.arc(projected.x, projected.y, selected ? 8 : 5.5, 0, Math.PI * 2);
    ctx.fillStyle = teamColor(driver);
    ctx.strokeStyle = selected ? "#ffffff" : "rgba(255,255,255,0.5)";
    ctx.lineWidth = selected ? 2.4 : 1.2;
    ctx.fill();
    ctx.stroke();

    ctx.font = selected ? "700 13px Inter, sans-serif" : "700 11px Inter, sans-serif";
    ctx.fillStyle = "#f5f5f7";
    ctx.fillText(driver?.name_acronym || String(point.driver_number), projected.x + 10, projected.y - 8);
  });
}

function buildStandings() {
  const latestPosition = latestByDriver(state.positions);
  const latestInterval = latestByDriver(state.intervals);
  const latestCar = latestByDriver(state.carData);
  const latestLap = latestLapByDriver();
  const bestLap = bestLapByDriver();
  const resultByDriver = mapByDriver(state.sessionResults);
  const gridByDriver = mapByDriver(state.startingGrid);

  return state.drivers
    .map((driver, index) => {
      const number = Number(driver.driver_number);
      const livePosition = latestPosition.get(number);
      const interval = latestInterval.get(number);
      const result = resultByDriver.get(number);
      const grid = gridByDriver.get(number);
      const position = numberOrNull(livePosition?.position ?? result?.position ?? grid?.position);
      const lap = latestLap.get(number)?.lap_number ?? result?.number_of_laps ?? null;
      const gap = interval?.gap_to_leader !== undefined ? formatGap(interval.gap_to_leader) : formatGap(result?.gap_to_leader);

      return {
        driver,
        index,
        position,
        gap,
        interval,
        result,
        car: latestCar.get(number),
        lap,
        lastLap: latestLap.get(number),
        bestLap: bestLap.get(number)
      };
    })
    .sort((a, b) => {
      const posA = Number.isFinite(a.position) ? a.position : 100 + a.index;
      const posB = Number.isFinite(b.position) ? b.position : 100 + b.index;
      return posA - posB;
    });
}

function latestByDriver(rows, dateField = "date") {
  const map = new Map();
  rows.forEach((row) => {
    const driverNumber = Number(row.driver_number);
    if (!Number.isFinite(driverNumber)) return;
    const current = map.get(driverNumber);
    const currentTime = current ? dateMs(current[dateField] || current.date_start) : -Infinity;
    const nextTime = dateMs(row[dateField] || row.date_start);
    if (!current || nextTime >= currentTime) {
      map.set(driverNumber, row);
    }
  });
  return map;
}

function latestLapByDriver() {
  const map = new Map();
  state.laps.forEach((lap) => {
    const driverNumber = Number(lap.driver_number);
    const current = map.get(driverNumber);
    if (!current || Number(lap.lap_number || 0) >= Number(current.lap_number || 0)) {
      map.set(driverNumber, lap);
    }
  });
  return map;
}

function bestLapByDriver() {
  const map = new Map();
  state.laps.forEach((lap) => {
    const driverNumber = Number(lap.driver_number);
    const duration = numberOrNull(lap.lap_duration);
    if (duration === null) return;
    const current = map.get(driverNumber);
    if (!current || duration < Number(current.lap_duration)) {
      map.set(driverNumber, lap);
    }
  });
  return map;
}

function currentStint(driverNumber) {
  return state.stints
    .filter((stint) => Number(stint.driver_number) === Number(driverNumber))
    .sort((a, b) => Number(b.stint_number || b.lap_start || 0) - Number(a.stint_number || a.lap_start || 0))[0];
}

function mapByDriver(rows) {
  return new Map(rows.map((row) => [Number(row.driver_number), row]));
}

function fallbackDrivers(session) {
  if (Number(session?.year) === 2026) {
    return FALLBACK_2026_DRIVERS.map((driver) => ({ ...driver }));
  }

  return [];
}

function driverByNumber(driverNumber) {
  return state.drivers.find((driver) => Number(driver.driver_number) === Number(driverNumber));
}

function driverLabel(driver, fallback = "--") {
  if (!driver) return `Car ${fallback}`;
  return driver.name_acronym || driver.broadcast_name || driver.full_name || `Car ${driver.driver_number}`;
}

function isLiveSession() {
  if (!state.session) return false;
  const now = Date.now();
  const start = dateMs(state.session.date_start) - 20 * 60 * 1000;
  const end = dateMs(state.session.date_end) + 20 * 60 * 1000;
  return Number.isFinite(start) && Number.isFinite(end) && now >= start && now <= end;
}

function anchorDate() {
  if (!state.session) return new Date();
  if (isLiveSession()) return new Date();

  const start = dateMs(state.session.date_start);
  const resultDurations = state.sessionResults
    .map((row) => numberOrNull(row.duration))
    .filter((duration) => duration !== null && duration > 900);

  if (state.session.session_type === "Race" && Number.isFinite(start) && resultDurations.length) {
    return new Date(start + Math.max(...resultDurations) * 1000);
  }

  const end = dateMs(state.session.date_end);
  return new Date(Number.isFinite(end) ? end : start || Date.now());
}

function windowStartIso(secondsBack) {
  return new Date(anchorDate().getTime() - secondsBack * 1000).toISOString();
}

function latestRow(rows) {
  return [...rows].sort(sortByDateDesc)[0];
}

function sortByDateDesc(a, b) {
  return dateMs(b.date || b.date_start) - dateMs(a.date || a.date_start);
}

function sortByDateAsc(a, b) {
  return dateMs(a.date || a.date_start) - dateMs(b.date || b.date_start);
}

function dateMs(value) {
  const time = new Date(value).getTime();
  return Number.isFinite(time) ? time : NaN;
}

function numberOrNull(value) {
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function formatGap(value) {
  if (value === undefined || value === null || value === "") return "";
  if (Number(value) === 0) return "Leader";
  const number = numberOrNull(value);
  if (number !== null) return `+${number.toFixed(3)}`;
  return String(value);
}

function formatLap(value) {
  const seconds = numberOrNull(value);
  if (seconds === null) return "--";
  const minutes = Math.floor(seconds / 60);
  const rest = seconds - minutes * 60;
  return `${minutes}:${rest.toFixed(3).padStart(6, "0")}`;
}

function formatNumber(value, suffix = "") {
  const number = numberOrNull(value);
  if (number === null) return "--";
  return `${number.toFixed(Number.isInteger(number) ? 0 : 1)}${suffix}`;
}

function formatDate(value) {
  if (!value) return "--";
  return new Intl.DateTimeFormat("es-ES", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit"
  }).format(new Date(value));
}

function formatClock(value) {
  if (!value) return "--";
  return new Intl.DateTimeFormat("es-ES", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit"
  }).format(new Date(value));
}

function teamColor(driver) {
  const raw = driver?.team_colour || "e10600";
  return `#${String(raw).replace("#", "")}`;
}

function flagColor(flag) {
  const value = String(flag || "").toUpperCase();
  if (value.includes("RED")) return "#e10600";
  if (value.includes("YELLOW")) return "#ffd166";
  if (value.includes("GREEN")) return "#b6f31a";
  if (value.includes("SAFETY")) return "#ff8700";
  if (value.includes("DRS")) return "#24d8ff";
  return "#24d8ff";
}

function weatherItem(label, value) {
  return `<div class="weather-item"><span>${escapeHtml(label)}</span><strong>${escapeHtml(value)}</strong></div>`;
}

function dataRow(label, value, extra) {
  return `
    <div class="data-row">
      <span>${escapeHtml(label)}</span>
      <strong>${escapeHtml(value)}</strong>
      <span>${escapeHtml(extra)}</span>
    </div>
  `;
}

function sectorText(lap, sector) {
  if (!lap) return "--";
  return formatNumber(lap[`duration_sector_${sector}`], "s");
}

function delta(current, start) {
  const currentNumber = numberOrNull(current);
  const startNumber = numberOrNull(start);
  if (currentNumber === null || startNumber === null) return "--";
  const change = currentNumber - startNumber;
  return change >= 0 ? `+${change}` : String(change);
}

function emptyState(message) {
  return `<div class="empty-state">${escapeHtml(message)}</div>`;
}

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function escapeAttribute(value) {
  return escapeHtml(value).replace(/`/g, "&#096;");
}

function paintIcons() {
  if (window.lucide) {
    window.lucide.createIcons();
  }
}
