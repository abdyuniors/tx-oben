// ==========================================
// STATE GLOBAL & VARIABEL PAGINATION
// ==========================================
let currentPanelPage = 1;
let currentBbmPage = 1;
let currentGangguanPage = 1;
let currentMaintenancePage = 1;
const rowsPerPage = 10;
let filteredPanelLogs = [];
let filteredBbmLogs = [];
let filteredGangguanLogs = [];
let filteredMaintenanceLogs = [];
let modalConfirmCallback = null;

// ==========================================
// INDEXEDDB HELPER
// ==========================================
const DB_NAME = "ObenDB";
const DB_VERSION = 1;
let dbPromise = null;

function openDatabase() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = (e) => {
      const db = e.target.result;
      if (!db.objectStoreNames.contains("keyval")) {
        db.createObjectStore("keyval");
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  return dbPromise;
}

async function dbGet(key) {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("keyval", "readonly");
    const store = tx.objectStore("keyval");
    const request = store.get(key);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function dbSet(key, value) {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("keyval", "readwrite");
    const store = tx.objectStore("keyval");
    store.put(value, key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function dbDelete(key) {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("keyval", "readwrite");
    const store = tx.objectStore("keyval");
    store.delete(key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function dbGetJSON(key, fallback = null) {
  const value = await dbGet(key);
  if (value === undefined || value === null) return fallback;
  try {
    return JSON.parse(value);
  } catch (e) {
    return fallback;
  }
}

async function dbSetJSON(key, value) {
  await dbSet(key, JSON.stringify(value));
}

// ==========================================
// 1. INIT & EVALUASI SIF OTOMATIS
// ==========================================
document.addEventListener("DOMContentLoaded", async () => {
  setNowTimestamps();
  const now = new Date();
  document.getElementById("reportMonth").value = now.toISOString().slice(0, 7);
  evaluateShift();
  await loadPanelData();
  await loadBbmData();
  await loadGangguanData();
  await loadMaintenanceData();
  await checkBackupReminder();
});

// ==========================================
// PENGINGAT BACKUP OTOMATIS
// ==========================================
const BACKUP_ENTRY_THRESHOLD = 5;
const BACKUP_DAY_THRESHOLD = 7;

async function bumpEntriesSinceBackup() {
  const n = parseInt((await dbGet("entriesSinceBackup")) || "0", 10);
  await dbSet("entriesSinceBackup", String(n + 1));
  await checkBackupReminder();
}

async function checkBackupReminder() {
  const banner = document.getElementById("backupReminder");
  const textEl = document.getElementById("backupReminderText");
  if (!banner || !textEl) return;

  const snoozeUntil = parseInt((await dbGet("backupSnoozeUntil")) || "0", 10);
  if (Date.now() < snoozeUntil) {
    banner.style.display = "none";
    return;
  }

  const entriesSince = parseInt((await dbGet("entriesSinceBackup")) || "0", 10);
  const lastBackupAt = await dbGet("lastBackupAt");
  const daysSince = lastBackupAt
    ? Math.floor((Date.now() - new Date(lastBackupAt).getTime()) / 86400000)
    : null;

  const hasAnyData =
    ((await dbGetJSON("panelLogs", [])) || []).length > 0 ||
    ((await dbGetJSON("gangguanLogs", [])) || []).length > 0 ||
    ((await dbGetJSON("maintenanceLogs", [])) || []).length > 0;

  const dueByEntries = entriesSince >= BACKUP_ENTRY_THRESHOLD;
  const dueByDays = lastBackupAt
    ? daysSince >= BACKUP_DAY_THRESHOLD
    : hasAnyData;

  if (hasAnyData && (dueByEntries || dueByDays)) {
    let msg = "💾 Ingat backup data Anda! ";
    if (!lastBackupAt) {
      msg +=
        "Aplikasi ini offline — data hanya tersimpan di browser ini dan bisa hilang jika cache dibersihkan.";
    } else if (dueByDays) {
      msg += `Sudah ${daysSince} hari sejak backup terakhir.`;
    } else {
      msg += `Sudah ${entriesSince} entri baru sejak backup terakhir.`;
    }
    textEl.textContent = msg;
    banner.style.display = "flex";
  } else {
    banner.style.display = "none";
  }
}

async function dismissBackupReminder() {
  await dbSet("backupSnoozeUntil", String(Date.now() + 86400000));
  const banner = document.getElementById("backupReminder");
  if (banner) banner.style.display = "none";
}

// ==========================================
// EVALUASI SIF & TEGANGAN
// ==========================================
function evaluateShift() {
  const pTimestamp = document.getElementById("pTimestamp");
  if (!pTimestamp) return;

  const timeVal = pTimestamp.value;
  const baseGroup = document.getElementById("pShiftGroup").value;
  const isJunrodyChecked = document.getElementById("checkJunrody").checked;

  if (!timeVal) return;
  const d = new Date(timeVal);
  const dayOfWeek = d.getDay();

  let finalOperator = baseGroup;
  if (isJunrodyChecked && dayOfWeek >= 1 && dayOfWeek <= 6) {
    finalOperator = "JUNRODY, " + baseGroup;
  }
  document.getElementById("pOperatorPreview").value = finalOperator;
}

function evaluateVoltage(vr, vs, vt) {
  const min = 200,
    max = 240;
  if (vr < min || vr > max || vs < min || vs > max || vt < min || vt > max)
    return "TIDAK NORMAL";
  return "BAIK";
}

// ==========================================
// DAFTAR PERANGKAT DEFAULT
// ==========================================
const DEFAULT_PERANGKAT_LIST = [
  {
    k: "OBEN",
    p: "Antena",
    j: "24",
    m: "THOMSON / PHP 24C",
    kon: "BAIK",
    ket: "",
  },
  {
    k: "Kab Kupang, Kec Nekamese Desa oben",
    p: "Feeder",
    j: "",
    m: "HELIF/HCA 400 500",
    kon: "BAIK",
    ket: "",
  },
  {
    k: "29",
    p: "UPS",
    j: "2",
    m: "SOCOMEC, SYNTRIUM, SALICRU",
    kon: "BAIK",
    ket: "",
  },
  { k: "5kw", p: "Genset", j: "2", m: "AGG, SDMO", kon: "BAIK", ket: "" },
  {
    k: "RODE & SCHWARZ, THOMSON",
    p: "AC Ruangan",
    j: "8",
    m: "GREE 4, PANASONIC 4",
    kon: "BAIK",
    ket: "",
  },
  { k: "MARET", p: "Grounding", j: "1", m: "", kon: "BAIK", ket: "" },
  {
    k: "JUNRODY ITO",
    p: "AVR",
    j: "1",
    m: "MATSUYAMA",
    kon: "BYPASS",
    ket: "",
  },
  {
    k: "105000 VA",
    p: "Diameter Parabola",
    j: "2",
    m: "PRODELIN",
    kon: "BAIK",
    ket: "",
  },
  { k: "100M", p: "Encoder", j: "1", m: "HARMONIC", kon: "RUSAK", ket: "" },
  {
    k: "",
    p: "IRD",
    j: "4",
    m: "ERICCSON 1, THOMSON 2, ATHEME KRYTON 1",
    kon: "BAIK",
    ket: "",
  },
  {
    k: "",
    p: "Multiplexing",
    j: "2",
    m: "HARMONIC, TITAN MUX",
    kon: "BAIK",
    ket: "",
  },
];

async function getPerangkatList() {
  const stored = await dbGetJSON("perangkatList", null);
  if (stored) {
    return stored;
  }
  return DEFAULT_PERANGKAT_LIST.slice();
}

// ==========================================
// DATABASE BACKUP & RESTORE (Manual)
// ==========================================
async function backupDatabase() {
  const backupData = {
    panelLogs: (await dbGetJSON("panelLogs", [])) || [],
    bbmLogs: (await dbGetJSON("bbmLogs", [])) || [],
    gangguanLogs: (await dbGetJSON("gangguanLogs", [])) || [],
    maintenanceLogs: (await dbGetJSON("maintenanceLogs", [])) || [],
    perangkatList: await getPerangkatList(),
  };
  const blob = new Blob([JSON.stringify(backupData, null, 2)], {
    type: "application/json",
  });
  const url = URL.createObjectURL(blob);
  const downloadLink = document.createElement("a");
  downloadLink.href = url;
  downloadLink.download = `DB_OBEN_${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(downloadLink);
  downloadLink.click();
  document.body.removeChild(downloadLink);

  await dbSet("lastBackupAt", new Date().toISOString());
  await dbSet("entriesSinceBackup", "0");
  await dbDelete("backupSnoozeUntil");
  await checkBackupReminder();

  showCustomModal({
    title: "Backup Berhasil!",
    message: "File backup telah diunduh. Simpan file ini dengan aman.",
    icon: "💾",
    confirmText: "Dimengerti",
    isAlertOnly: true,
  });
}

function triggerRestore() {
  document.getElementById("restoreFile").click();
}

function restoreDatabase(inputElement) {
  const file = inputElement.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = async function (e) {
    try {
      const data = JSON.parse(e.target.result);
      if (
        data.panelLogs ||
        data.bbmLogs ||
        data.gangguanLogs ||
        data.maintenanceLogs ||
        data.perangkatList !== undefined
      ) {
        showCustomModal({
          title: "Timpa Database Anda?",
          message:
            "Pemulihan akan menghapus data aktif di browser dan menggantinya dengan data backup. Lanjutkan?",
          icon: "📂",
          confirmText: "Ya, Timpa Data",
          isDanger: true,
          isAlertOnly: false,
          onConfirm: async () => {
            if (data.panelLogs !== undefined)
              await dbSetJSON("panelLogs", data.panelLogs);
            if (data.bbmLogs !== undefined)
              await dbSetJSON("bbmLogs", data.bbmLogs);
            if (data.gangguanLogs !== undefined)
              await dbSetJSON("gangguanLogs", data.gangguanLogs);
            if (data.maintenanceLogs !== undefined)
              await dbSetJSON("maintenanceLogs", data.maintenanceLogs);
            if (data.perangkatList !== undefined) {
              if (data.perangkatList)
                await dbSetJSON("perangkatList", data.perangkatList);
              else await dbDelete("perangkatList");
            }
            currentPanelPage = 1;
            currentBbmPage = 1;
            currentGangguanPage = 1;
            currentMaintenancePage = 1;
            await loadPanelData();
            await loadBbmData();
            await loadGangguanData();
            await loadMaintenanceData();
            await dbSet("lastBackupAt", new Date().toISOString());
            await dbSet("entriesSinceBackup", "0");
            await checkBackupReminder();
            showCustomModal({
              title: "Restore Sukses!",
              message: "Database dipulihkan total.",
              icon: "✅",
              isAlertOnly: true,
            });
          },
        });
      } else throw new Error("Format salah");
    } catch (err) {
      showCustomModal({
        title: "Restore Gagal",
        message: "Format file rusak.",
        icon: "❌",
        confirmText: "Periksa File",
        isDanger: true,
        isAlertOnly: true,
      });
    }
    inputElement.value = "";
  };
  reader.readAsText(file);
}

// ==========================================
// LOAD DATA PANEL, BBM, GANGGUAN, MAINTENANCE
// ==========================================
async function loadPanelData() {
  const tbody = document.querySelector("#panelTable tbody");
  if (!tbody) return;

  const rawLogs = (await dbGetJSON("panelLogs", [])) || [];
  tbody.innerHTML = "";

  let mappedLogs = rawLogs
    .map((item, idx) => ({ ...item, originalIndex: idx }))
    .reverse();
  const searchEl = document.getElementById("pSearch");
  const keyword = searchEl ? searchEl.value.toLowerCase() : "";

  filteredPanelLogs = mappedLogs.filter(
    (log) =>
      log.operator.toLowerCase().includes(keyword) ||
      log.timestamp.toLowerCase().includes(keyword),
  );

  const totalPages = Math.ceil(filteredPanelLogs.length / rowsPerPage) || 1;
  if (currentPanelPage > totalPages) currentPanelPage = totalPages;
  if (currentPanelPage < 1) currentPanelPage = 1;

  const btnPrev = document.getElementById("pPrevBtn");
  const btnNext = document.getElementById("pNextBtn");
  const pInd = document.getElementById("pPageIndicator");

  if (btnPrev) btnPrev.disabled = currentPanelPage === 1;
  if (btnNext) btnNext.disabled = currentPanelPage === totalPages;
  if (pInd) pInd.textContent = `Halaman ${currentPanelPage} dari ${totalPages}`;

  const startIndex = (currentPanelPage - 1) * rowsPerPage;
  const items = filteredPanelLogs.slice(startIndex, startIndex + rowsPerPage);

  if (items.length === 0) {
    tbody.innerHTML = `<tr><td colspan="12" style="text-align:center; color:#94a3b8; padding:20px;">Belum ada data log.</td></tr>`;
    return;
  }

  const fragment = document.createDocumentFragment();
  items.forEach((log) => {
    const warnColor =
      log.keterangan === "TIDAK NORMAL"
        ? "color:#e74c3c; font-weight:bold;"
        : "";
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td><b>${log.timestamp}</b></td>
      <td>${log.fwd}</td>
      <td>${log.ref}</td>
      <td style="color:#e74c3c;">${log.vR}</td>
      <td style="color:#f1c40f; background:#fffdf0">${log.vS}</td>
      <td style="color:#2c3e50;">${log.vT}</td>
      <td style="color:#e74c3c;">${log.iR}</td>
      <td style="color:#f1c40f; background:#fffdf0">${log.iS}</td>
      <td style="color:#2c3e50;">${log.iT}</td>
      <td style="color:#e67e22; font-weight:bold;">${log.suhu || "-"} °C</td>
      <td style="${warnColor}">${log.keterangan}</td>
      <td><button class="btn btn-delete-row" onclick="triggerDeleteRow('panelLogs', ${log.originalIndex})">❌</button></td>
    `;
    fragment.appendChild(tr);
  });
  tbody.appendChild(fragment);
}

async function loadBbmData() {
  const tbody = document.querySelector("#bbmTable tbody");
  if (!tbody) return;

  const rawLogs = (await dbGetJSON("bbmLogs", [])) || [];
  tbody.innerHTML = "";
  let mappedLogs = rawLogs
    .map((item, idx) => ({ ...item, originalIndex: idx }))
    .reverse();

  const searchEl = document.getElementById("bSearch");
  const keyword = searchEl ? searchEl.value.toLowerCase() : "";
  filteredBbmLogs = mappedLogs.filter(
    (log) =>
      log.operator.toLowerCase().includes(keyword) ||
      log.genset.toLowerCase().includes(keyword) ||
      log.keterangan.toLowerCase().includes(keyword),
  );

  const totalPages = Math.ceil(filteredBbmLogs.length / rowsPerPage) || 1;
  if (currentBbmPage > totalPages) currentBbmPage = totalPages;
  if (currentBbmPage < 1) currentBbmPage = 1;

  const btnPrev = document.getElementById("bPrevBtn");
  const btnNext = document.getElementById("bNextBtn");
  const pInd = document.getElementById("bPageIndicator");

  if (btnPrev) btnPrev.disabled = currentBbmPage === 1;
  if (btnNext) btnNext.disabled = currentBbmPage === totalPages;
  if (pInd) pInd.textContent = `Halaman ${currentBbmPage} dari ${totalPages}`;

  const items = filteredBbmLogs.slice(
    (currentBbmPage - 1) * rowsPerPage,
    (currentBbmPage - 1) * rowsPerPage + rowsPerPage,
  );

  if (items.length === 0) {
    tbody.innerHTML = `<tr><td colspan="9" style="text-align:center; color:#94a3b8; padding:20px;">Belum ada data log.</td></tr>`;
    return;
  }

  const fragment = document.createDocumentFragment();
  items.forEach((log) => {
    const badgeClass = log.genset === "Genset AGG" ? "bg-g1" : "bg-g2";
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td><b>${log.timestamp}</b></td>
      <td><span class="badge ${badgeClass}">${log.genset}</span></td>
      <td>${log.jamOn}</td>
      <td>${log.jamOff}</td>
      <td style="font-weight:600; color:#27ae60;">${log.durasi}</td>
      <td style="font-weight:bold; color:#d35400;">${log.solar}%</td>
      <td style="text-align:left;">${log.keterangan}</td>
      <td><i>${log.operator}</i></td>
      <td><button class="btn btn-delete-row" onclick="triggerDeleteRow('bbmLogs', ${log.originalIndex})">❌</button></td>
    `;
    fragment.appendChild(tr);
  });
  tbody.appendChild(fragment);
}

async function loadGangguanData() {
  const tbody = document.querySelector("#gangguanTable tbody");
  if (!tbody) return;

  const rawLogs = (await dbGetJSON("gangguanLogs", [])) || [];
  tbody.innerHTML = "";
  let mappedLogs = rawLogs
    .map((item, idx) => ({ ...item, originalIndex: idx }))
    .reverse();

  const searchEl = document.getElementById("gSearch");
  const keyword = searchEl ? searchEl.value.toLowerCase() : "";
  filteredGangguanLogs = mappedLogs.filter(
    (log) =>
      log.jenis.toLowerCase().includes(keyword) ||
      log.penyebab.toLowerCase().includes(keyword) ||
      log.tindakan.toLowerCase().includes(keyword) ||
      log.tanggal.includes(keyword),
  );

  const totalPages = Math.ceil(filteredGangguanLogs.length / rowsPerPage) || 1;
  if (currentGangguanPage > totalPages) currentGangguanPage = totalPages;
  if (currentGangguanPage < 1) currentGangguanPage = 1;

  const btnPrev = document.getElementById("gPrevBtn");
  const btnNext = document.getElementById("gNextBtn");
  const pInd = document.getElementById("gPageIndicator");

  if (btnPrev) btnPrev.disabled = currentGangguanPage === 1;
  if (btnNext) btnNext.disabled = currentGangguanPage === totalPages;
  if (pInd)
    pInd.textContent = `Halaman ${currentGangguanPage} dari ${totalPages}`;

  const items = filteredGangguanLogs.slice(
    (currentGangguanPage - 1) * rowsPerPage,
    (currentGangguanPage - 1) * rowsPerPage + rowsPerPage,
  );

  if (items.length === 0) {
    tbody.innerHTML = `<tr><td colspan="5" style="text-align:center; color:#94a3b8; padding:20px;">Belum ada data gangguan.</td></tr>`;
    return;
  }

  const fragment = document.createDocumentFragment();
  items.forEach((log) => {
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td>${log.tanggal}</td>
      <td>${log.jenis}</td>
      <td>${log.penyebab}</td>
      <td>${log.tindakan}</td>
      <td><button class="btn btn-delete-row" onclick="triggerDeleteRow('gangguanLogs', ${log.originalIndex})">❌</button></td>
    `;
    fragment.appendChild(tr);
  });
  tbody.appendChild(fragment);
}

async function loadMaintenanceData() {
  const tbody = document.querySelector("#maintenanceTable tbody");
  if (!tbody) return;

  const rawLogs = (await dbGetJSON("maintenanceLogs", [])) || [];
  tbody.innerHTML = "";
  let mappedLogs = rawLogs
    .map((item, idx) => ({ ...item, originalIndex: idx }))
    .reverse();

  const searchEl = document.getElementById("mSearch");
  const keyword = searchEl ? searchEl.value.toLowerCase() : "";
  filteredMaintenanceLogs = mappedLogs.filter(
    (log) =>
      log.jenis.toLowerCase().includes(keyword) ||
      log.hasil.toLowerCase().includes(keyword) ||
      log.tanggal.includes(keyword),
  );

  const totalPages =
    Math.ceil(filteredMaintenanceLogs.length / rowsPerPage) || 1;
  if (currentMaintenancePage > totalPages) currentMaintenancePage = totalPages;
  if (currentMaintenancePage < 1) currentMaintenancePage = 1;

  const btnPrev = document.getElementById("mPrevBtn");
  const btnNext = document.getElementById("mNextBtn");
  const pInd = document.getElementById("mPageIndicator");

  if (btnPrev) btnPrev.disabled = currentMaintenancePage === 1;
  if (btnNext) btnNext.disabled = currentMaintenancePage === totalPages;
  if (pInd)
    pInd.textContent = `Halaman ${currentMaintenancePage} dari ${totalPages}`;

  const items = filteredMaintenanceLogs.slice(
    (currentMaintenancePage - 1) * rowsPerPage,
    (currentMaintenancePage - 1) * rowsPerPage + rowsPerPage,
  );

  if (items.length === 0) {
    tbody.innerHTML = `<tr><td colspan="4" style="text-align:center; color:#94a3b8; padding:20px;">Belum ada data maintenance.</td></tr>`;
    return;
  }

  const fragment = document.createDocumentFragment();
  items.forEach((log) => {
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td>${log.tanggal}</td>
      <td>${log.jenis}</td>
      <td>${log.hasil}</td>
      <td><button class="btn btn-delete-row" onclick="triggerDeleteRow('maintenanceLogs', ${log.originalIndex})">❌</button></td>
    `;
    fragment.appendChild(tr);
  });
  tbody.appendChild(fragment);
}

// ==========================================
// HANDLER SEARCH & PAGINATION
// ==========================================
function handlePanelSearch() {
  currentPanelPage = 1;
  loadPanelData();
}
function handleBbmSearch() {
  currentBbmPage = 1;
  loadBbmData();
}
function handleGangguanSearch() {
  currentGangguanPage = 1;
  loadGangguanData();
}
function handleMaintenanceSearch() {
  currentMaintenancePage = 1;
  loadMaintenanceData();
}
function changePanelPage(dir) {
  currentPanelPage += dir;
  loadPanelData();
}
function changeBbmPage(dir) {
  currentBbmPage += dir;
  loadBbmData();
}
function changeGangguanPage(dir) {
  currentGangguanPage += dir;
  loadGangguanData();
}
function changeMaintenancePage(dir) {
  currentMaintenancePage += dir;
  loadMaintenanceData();
}

// ==========================================
// SUBMIT FORM
// ==========================================
async function savePanelLog(entry, existingIndex, logs) {
  if (existingIndex > -1) {
    logs[existingIndex] = entry;
  } else {
    logs.push(entry);
  }
  logs.sort((a, b) => a.timestamp.localeCompare(b.timestamp));
  await dbSetJSON("panelLogs", logs);

  const form = document.getElementById("panelForm");
  form.reset();
  setNowTimestamps();
  await loadPanelData();
  evaluateShift();
  await bumpEntriesSinceBackup();

  showCustomModal({
    title: "Tersimpan!",
    message: "Data Parameter Harian Direkam.",
    icon: "✅",
    isAlertOnly: true,
  });
}

const panelForm = document.getElementById("panelForm");
if (panelForm) {
  panelForm.addEventListener("submit", async function (e) {
    e.preventDefault();
    const vR = parseFloat(document.getElementById("vR").value);
    const vS = parseFloat(document.getElementById("vS").value);
    const vT = parseFloat(document.getElementById("vT").value);

    const minVolt = 180,
      maxVolt = 260;
    if (
      vR < minVolt ||
      vR > maxVolt ||
      vS < minVolt ||
      vS > maxVolt ||
      vT < minVolt ||
      vT > maxVolt
    ) {
      showCustomModal({
        title: "Tegangan Tidak Wajar",
        message: `Nilai tegangan harus antara ${minVolt} V dan ${maxVolt} V. Periksa kembali input Anda.`,
        icon: "⚠️",
        isAlertOnly: true,
        isDanger: true,
      });
      return;
    }

    const entry = {
      timestamp: formatTgl(document.getElementById("pTimestamp").value),
      dateOnly: document.getElementById("pTimestamp").value.slice(0, 10),
      operator: document.getElementById("pOperatorPreview").value,
      suhu: document.getElementById("pSuhu").value,
      fwd: document.getElementById("pFwd").value,
      ref: document.getElementById("pRef").value,
      vR: vR,
      vS: vS,
      vT: vT,
      iR: document.getElementById("iR").value,
      iS: document.getElementById("iS").value,
      iT: document.getElementById("iT").value,
      keterangan: evaluateVoltage(vR, vS, vT),
    };

    let logs = (await dbGetJSON("panelLogs", [])) || [];
    const existingIndex = logs.findIndex((l) => l.dateOnly === entry.dateOnly);

    if (existingIndex > -1) {
      showCustomModal({
        title: "Data Sudah Ada",
        message: `Log untuk tanggal ${entry.dateOnly} sudah tersimpan. Timpa dengan data baru?`,
        icon: "⚠️",
        confirmText: "Timpa",
        isDanger: true,
        isAlertOnly: false,
        onConfirm: async () => {
          await savePanelLog(entry, existingIndex, logs);
        },
      });
    } else {
      await savePanelLog(entry, -1, logs);
    }
  });
}

const bbmForm = document.getElementById("bbmForm");
if (bbmForm) {
  bbmForm.addEventListener("submit", async function (e) {
    e.preventDefault();
    const jamOnValue = document.getElementById("bJamOn").value;
    const jamOffValue = document.getElementById("bJamOff").value;
    if (new Date(jamOffValue) < new Date(jamOnValue)) {
      showCustomModal({
        title: "Tidak Valid",
        message: "Jam OFF tidak boleh mendahului Jam ON!",
        icon: "⚠️",
        isAlertOnly: true,
        isDanger: true,
      });
      return;
    }
    const entry = {
      timestamp: formatTgl(document.getElementById("bTimestamp").value),
      operator: document.getElementById("bOperator").value,
      genset: document.getElementById("bGenset").value,
      jamOn: formatTgl(jamOnValue),
      jamOff: formatTgl(jamOffValue),
      durasi: hitungDurasi(jamOnValue, jamOffValue),
      solar: document.getElementById("bSolar").value,
      keterangan: document.getElementById("bKeterangan").value,
    };
    let logs = (await dbGetJSON("bbmLogs", [])) || [];
    logs.push(entry);
    logs.sort((a, b) => a.timestamp.localeCompare(b.timestamp));
    await dbSetJSON("bbmLogs", logs);
    showCustomModal({
      title: "Tersimpan!",
      message: "Log BBM Direkam.",
      icon: "✅",
      isAlertOnly: true,
    });
    this.reset();
    setNowTimestamps();
    await loadBbmData();
    await bumpEntriesSinceBackup();
  });
}

const gangguanForm = document.getElementById("gangguanForm");
if (gangguanForm) {
  gangguanForm.addEventListener("submit", async function (e) {
    e.preventDefault();
    const entry = {
      tanggal: document.getElementById("gTanggal").value,
      jenis: document.getElementById("gJenis").value,
      penyebab: document.getElementById("gPenyebab").value,
      tindakan: document.getElementById("gTindakan").value,
    };
    let logs = (await dbGetJSON("gangguanLogs", [])) || [];
    logs.push(entry);
    logs.sort((a, b) => a.tanggal.localeCompare(b.tanggal));
    await dbSetJSON("gangguanLogs", logs);
    this.reset();
    setNowTimestamps();
    await loadGangguanData();
    await bumpEntriesSinceBackup();
    showCustomModal({
      title: "Tersimpan",
      message: "Gangguan dicatat.",
      icon: "✅",
      isAlertOnly: true,
    });
  });
}

const mainForm = document.getElementById("mainForm");
if (mainForm) {
  mainForm.addEventListener("submit", async function (e) {
    e.preventDefault();
    const entry = {
      tanggal: document.getElementById("mTanggal").value,
      jenis: document.getElementById("mJenis").value,
      hasil: document.getElementById("mHasil").value,
    };
    let logs = (await dbGetJSON("maintenanceLogs", [])) || [];
    logs.push(entry);
    logs.sort((a, b) => a.tanggal.localeCompare(b.tanggal));
    await dbSetJSON("maintenanceLogs", logs);
    this.reset();
    setNowTimestamps();
    await loadMaintenanceData();
    await bumpEntriesSinceBackup();
    showCustomModal({
      title: "Tersimpan",
      message: "Maintenance dicatat.",
      icon: "✅",
      isAlertOnly: true,
    });
  });
}

// ==========================================
// HAPUS DATA
// ==========================================
async function triggerDeleteRow(storageKey, originalIndex) {
  showCustomModal({
    title: "Hapus Baris?",
    message: "Data baris ini akan dilenyapkan secara permanen.",
    icon: "🗑️",
    confirmText: "Ya, Hapus",
    isDanger: true,
    isAlertOnly: false,
    onConfirm: async () => {
      let logs = (await dbGetJSON(storageKey, [])) || [];
      logs.splice(originalIndex, 1);
      await dbSetJSON(storageKey, logs);
      if (storageKey === "panelLogs") await loadPanelData();
      else if (storageKey === "bbmLogs") await loadBbmData();
      else if (storageKey === "gangguanLogs") await loadGangguanData();
      else if (storageKey === "maintenanceLogs") await loadMaintenanceData();
    },
  });
}

async function triggerClearData(storageKey) {
  showCustomModal({
    title: "Kosongkan Semua Log?",
    message: "PERINGATAN: Menghapus SELURUH tabel ini di PC Anda.",
    icon: "⚠️",
    confirmText: "Hapus Semua",
    isDanger: true,
    isAlertOnly: false,
    onConfirm: async () => {
      await dbDelete(storageKey);
      if (storageKey === "panelLogs") {
        currentPanelPage = 1;
        await loadPanelData();
      } else if (storageKey === "bbmLogs") {
        currentBbmPage = 1;
        await loadBbmData();
      } else if (storageKey === "gangguanLogs") {
        currentGangguanPage = 1;
        await loadGangguanData();
      } else if (storageKey === "maintenanceLogs") {
        currentMaintenancePage = 1;
        await loadMaintenanceData();
      }
    },
  });
}

// ==========================================
// LAPORAN
// ==========================================
function getDaysInMonth(year, month) {
  return new Date(year, month, 0).getDate();
}

function getMonthName(monthNumber) {
  const months = [
    "JANUARI",
    "FEBRUARI",
    "MARET",
    "APRIL",
    "MEI",
    "JUNI",
    "JULI",
    "AGUSTUS",
    "SEPTEMBER",
    "OKTOBER",
    "NOVEMBER",
    "DESEMBER",
  ];
  return months[monthNumber - 1];
}

async function generateMonthlyReport() {
  const monthVal = document.getElementById("reportMonth").value;
  if (!monthVal) return;
  const year = parseInt(monthVal.slice(0, 4)),
    month = parseInt(monthVal.slice(5, 7));
  const daysCount = getDaysInMonth(year, month);

  const panelLogs = (await dbGetJSON("panelLogs", [])) || [];
  const monthlyGLogs = ((await dbGetJSON("gangguanLogs", [])) || []).filter(
    (l) => l.tanggal.startsWith(monthVal),
  );
  const monthlyMLogs = ((await dbGetJSON("maintenanceLogs", [])) || []).filter(
    (l) => l.tanggal.startsWith(monthVal),
  );
  const perangkatList = await getPerangkatList();

  // ... (sisa kode generateMonthlyReport sama seperti sebelumnya, gunakan variabel di atas)
  // Karena kode panjang, saya asumsikan Anda sudah memiliki fungsi generateMonthlyReport yang menggunakan
  // localStorage. Silakan ganti bagian pengambilan data dengan kode di atas dan sesuaikan pemanggilan.
  // Untuk mempermudah, saya sediakan potongan lengkapnya di bawah.
  // (Lihat lanjutan di bawah)
}

// Lanjutan generateMonthlyReport
async function generateMonthlyReport() {
  const monthVal = document.getElementById("reportMonth").value;
  if (!monthVal) return;
  const year = parseInt(monthVal.slice(0, 4)),
    month = parseInt(monthVal.slice(5, 7));
  const daysCount = getDaysInMonth(year, month);

  const panelLogs = (await dbGetJSON("panelLogs", [])) || [];
  const monthlyGLogs = ((await dbGetJSON("gangguanLogs", [])) || []).filter(
    (l) => l.tanggal.startsWith(monthVal),
  );
  const monthlyMLogs = ((await dbGetJSON("maintenanceLogs", [])) || []).filter(
    (l) => l.tanggal.startsWith(monthVal),
  );
  const perangkatList = await getPerangkatList();

  const G_CAPACITY = 14,
    M_CAPACITY = 14;
  const gOverflow = Math.max(0, monthlyGLogs.length - G_CAPACITY);
  const mOverflow = Math.max(0, monthlyMLogs.length - M_CAPACITY);
  let overflowWarningHTML = "";
  if (gOverflow > 0 || mOverflow > 0) {
    const parts = [];
    if (gOverflow > 0) parts.push(`${gOverflow} data Gangguan`);
    if (mOverflow > 0) parts.push(`${mOverflow} data Maintenance`);
    overflowWarningHTML = `
      <div class="no-print" style="background:#fff3cd;border:1px solid #ffc107;color:#856404;padding:12px 16px;border-radius:8px;margin-bottom:12px;font-size:0.9em;">
        ⚠️ <strong>Perhatian:</strong> ${parts.join(" dan ")} bulan ini melebihi kapasitas ${G_CAPACITY} baris pada form cetak, sehingga <strong>tidak ikut tercetak/terekspor</strong>. Data asli tetap tersimpan lengkap — cek di tab "Gangguan & Maintenance".
      </div>`;
  }

  const infoFields = [
    ["Satuan Transmisi", "OBEN"],
    ["Lokasi Pemancar", "Kab Kupang, Kec Nekamese Desa oben"],
    ["Frekuensi / Channel", "29"],
    ["Daya Pemancar (Power Output)", "5kw"],
    ["Jenis Pemancar / Merk", "ROHDE & SCHWARZ, THOMSON"],
    ["Periode Laporan (Bulan/Tahun)", `${getMonthName(month)} ${year}`],
    ["Petugas / Teknisi Penanggung Jawab", "JUNRODY ITO"],
    ["Daya PLN", "105000 VA"],
    ["Tinggi Menara", "100M"],
  ];
  let infoHTML = `
    <table class="info-table" style="width:100%; border-collapse:collapse; margin-bottom:15px; font-size:10pt;">
      <tbody>`;
  infoFields.forEach(([label, value]) => {
    infoHTML += `
      <tr>
        <td style="border:1px solid #000; padding:4px 8px; font-weight:bold; width:35%; background:#f2f2f2;">${label}</td>
        <td style="border:1px solid #000; padding:4px 8px;">${value}</td>
      </tr>`;
  });
  infoHTML += `</tbody></table>`;

  const headerKop = `
    <div class="print-header">
      <img src="logo.png" class="print-logo" alt="Logo TVRI" onerror="this.style.display='none'">
      <div class="print-title" id="reportTitleText">LAPORAN BULANAN SATUAN TRANSMISI<br>BULAN ${getMonthName(month)} ${year}</div>
    </div>`;

  let tableHTML = `
    ${overflowWarningHTML}
    ${headerKop}
    ${infoHTML}
    <table class="report-table" id="exportTable">
      <colgroup>
        <col style="width: 7%;">
        <col style="width: 5%;">
        <col style="width: 10%;">
        <col style="width: 8%;">
        <col style="width: 4%;">
        <col style="width: 9%;">
        <col style="width: 9%;">
        <col style="width: 3%;">
        <col style="width: 4%;">
        <col style="width: 4%;">
        <col style="width: 11%;">
        <col style="width: 11%;">
        <col style="width: 3%;">
        <col style="width: 4%;">
        <col style="width: 8%;">
      </colgroup>
      <thead>
        <tr>
          <th colspan="7" style="border:none; background:#ffffff;"></th>
          <th colspan="8" style="background-color:#c6e0b4; font-size:11pt; font-weight:bold; border: 1px solid #000;">OPERASIONAL PEMANCAR</th>
        </tr>
        <tr style="background-color:#bdd7ee;">
          <th>Perangkat</th>
          <th>Jml</th>
          <th>Merk Perangkat</th>
          <th>Kondisi</th>
          <th>Ket</th>
          <th style="background:#ffffff; border-left:none; border-right:none;"></th>
          <th style="background:#ffffff; border-left:none; border-right:none;"></th>
          <th>Tgl</th>
          <th>FWD Power</th>
          <th>REF Power</th>
          <th>Tegangan (V)</th>
          <th>Arus (A)</th>
          <th>Suhu (°C)</th>
          <th>Keterangan</th>
          <th>Operator</th>
        </tr>
      </thead>
      <tbody>`;

  for (let i = 1; i <= daysCount; i++) {
    let leftCells = "";

    if (i <= perangkatList.length) {
      const p = perangkatList[i - 1];
      leftCells = `
        <td>${p.p}</td>
        <td>${p.j}</td>
        <td>${p.m}</td>
        <td style="font-weight:bold;">${p.kon}</td>
        <td>${p.ket}</td>
        <td></td>
        <td></td>`;
    } else if (i === 15) {
      leftCells = `<td colspan="7" style="font-weight:bold; background-color:#e2efda; letter-spacing:1px; text-align:center;">GANGGUAN & MAINTENANCE</td>`;
    } else if (i === 16) {
      leftCells = `
        <td colspan="4" style="font-weight:bold; background-color:#fce4d6; text-align:center;">GANGGUAN</td>
        <td colspan="3" style="font-weight:bold; background-color:#ddebf7; text-align:center;">MAINTENANCE</td>`;
    } else if (i === 17) {
      leftCells = `
        <td style="background-color:#fce4d6; font-weight:bold;">Tanggal</td>
        <td style="background-color:#fce4d6; font-weight:bold;">Jenis Gangguan</td>
        <td style="background-color:#fce4d6; font-weight:bold;">Penyebab</td>
        <td style="background-color:#fce4d6; font-weight:bold;">Tindakan</td>
        <td style="background-color:#ddebf7; font-weight:bold;">Tanggal</td>
        <td style="background-color:#ddebf7; font-weight:bold;">Jenis Perawatan</td>
        <td style="background-color:#ddebf7; font-weight:bold;">Hasil / Catatan</td>`;
    } else if (i > 17 && i <= 31) {
      const gItem = monthlyGLogs[i - 18] || {
        tanggal: "",
        jenis: "",
        penyebab: "",
        tindakan: "",
      };
      const mItem = monthlyMLogs[i - 18] || {
        tanggal: "",
        jenis: "",
        hasil: "",
      };
      const gTanggal = gItem.tanggal
        ? gItem.tanggal.split("-").reverse().join("/")
        : "";
      const mTanggalOnly = mItem.tanggal
        ? mItem.tanggal.split("-").reverse().join("/")
        : "";
      leftCells = `
        <td>${gTanggal}</td>
        <td>${gItem.jenis}</td>
        <td>${gItem.penyebab}</td>
        <td>${gItem.tindakan}</td>
        <td>${mTanggalOnly}</td>
        <td>${mItem.jenis}</td>
        <td>${mItem.hasil}</td>`;
    } else {
      leftCells = `<td></td><td></td><td></td><td></td><td></td><td></td><td></td>`;
    }

    const dateStr = `${year}-${String(month).padStart(2, "0")}-${String(i).padStart(2, "0")}`;
    const dailyLog = panelLogs.find((l) => l.dateOnly === dateStr);

    let rightCells = `<td style="font-weight:bold;">${i}</td><td></td><td></td><td></td><td></td><td></td><td></td><td></td>`;
    if (dailyLog) {
      const fontColor =
        dailyLog.keterangan === "BAIK"
          ? "color:green; font-weight:bold;"
          : "color:red; font-weight:bold;";
      rightCells = `
        <td style="font-weight:bold;">${i}</td>
        <td>${dailyLog.fwd || "-"} kW</td>
        <td>${dailyLog.ref || "-"} W</td>
        <td>R.${dailyLog.vR}, S.${dailyLog.vS}, T.${dailyLog.vT}</td>
        <td>R.${dailyLog.iR}, S.${dailyLog.iS}, T.${dailyLog.iT}</td>
        <td>${dailyLog.suhu}°C</td>
        <td style="${fontColor}">${dailyLog.keterangan || "BAIK"}</td>
        <td style="text-align:center;">${dailyLog.operator}</td>`;
    }
    tableHTML += `<tr>${leftCells}${rightCells}</tr>`;
  }
  tableHTML += `</tbody></table>`;
  document.getElementById("printableReport").innerHTML = tableHTML;
}

// ==========================================
// EXPORT & PRINT
// ==========================================
function exportReportToExcel() {
  const report = document.getElementById("printableReport");
  if (!report || !report.innerHTML.trim()) {
    return showCustomModal({
      title: "Tabel Kosong",
      message: "Generate laporan terlebih dahulu!",
      isAlertOnly: true,
    });
  }

  const clone = report.cloneNode(true);
  clone.querySelectorAll(".no-print").forEach((el) => el.remove());
  const reportHTML = clone.innerHTML;

  const titleTextEl = document.getElementById("reportTitleText");
  const titleRaw = titleTextEl ? titleTextEl.innerText : "";
  const titleHtml = titleRaw.replace(/\n/g, " ");

  let html = `
    <html xmlns:v="urn:schemas-microsoft-com:vml"
          xmlns:o="urn:schemas-microsoft-com:office:office"
          xmlns:x="urn:schemas-microsoft-com:office:excel"
          xmlns="http://www.w3.org/TR/REC-html40">
    <head>
      <meta charset="utf-8">
      <!--[if gte mso 9]>
      <xml>
        <x:ExcelWorkbook>
          <x:ExcelWorksheets>
            <x:ExcelWorksheet>
              <x:Name>Laporan Oben</x:Name>
              <x:WorksheetOptions>
                <x:Print>
                  <x:ValidPrinterInfo/>
                  <x:PaperSizeIndex>9</x:PaperSizeIndex>
                  <x:HorizontalResolution>600</x:HorizontalResolution>
                  <x:VerticalResolution>600</x:VerticalResolution>
                </x:Print>
                <x:FitToPage/>
                <x:FitWidth>1</x:FitWidth>
                <x:FitHeight>1</x:FitHeight>
                <x:Selected/>
              </x:WorksheetOptions>
            </x:ExcelWorksheet>
          </x:ExcelWorksheets>
        </x:ExcelWorkbook>
      </xml>
      <![endif]-->
      <style>
        @page { 
          mso-page-orientation: landscape;
          margin: 0.3in 0.1in 0.3in 0.1in; 
        }
        table { 
          border-collapse: collapse; 
          font-family: 'Calibri', sans-serif; 
          font-size: 8pt; 
          table-layout: fixed; 
        }
        td, th { 
          border: 1pt solid #000000; 
          padding: 3px 2px; 
          text-align: center; 
          vertical-align: middle; 
          word-wrap: break-word;
        }
        .title-row { 
          font-size: 14pt; 
          font-weight: bold; 
          text-align: center; 
          color: #002855;
        }
      </style>
    </head>
    <body>
      ${reportHTML}
    </body>
    </html>`;

  const blob = new Blob(["\ufeff" + html], {
    type: "application/vnd.ms-excel",
  });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `Laporan_Transmisi_${titleRaw.replace(/\s+/g, "_")}.xls`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

function printReport() {
  const report = document.getElementById("printableReport");
  const table = document.getElementById("exportTable");
  if (!report || !table || !report.innerHTML.trim()) {
    return showCustomModal({
      title: "Laporan Kosong",
      message:
        "Pilih bulan laporan dan generate data terlebih dahulu sebelum mencetak!",
      isAlertOnly: true,
    });
  }

  document.body.style.zoom = "";

  const MM_TO_PX = 96 / 25.4;
  const PAGE_W_MM = 297,
    PAGE_H_MM = 210;
  const MARGIN_TB_MM = 5,
    MARGIN_LR_MM = 5;
  const printAreaWidthPx = (PAGE_W_MM - MARGIN_LR_MM * 2) * MM_TO_PX;
  const printAreaHeightPx = (PAGE_H_MM - MARGIN_TB_MM * 2) * MM_TO_PX;

  const prevWidth = report.style.width;
  const prevMaxWidth = report.style.maxWidth;
  report.style.width = printAreaWidthPx + "px";
  report.style.maxWidth = printAreaWidthPx + "px";

  const noPrintEls = report.querySelectorAll(".no-print");
  const prevDisplays = [];
  noPrintEls.forEach((el, i) => {
    prevDisplays[i] = el.style.display;
    el.style.display = "none";
  });

  report.offsetHeight;
  const naturalHeightPx = report.scrollHeight;

  noPrintEls.forEach((el, i) => {
    el.style.display = prevDisplays[i];
  });
  report.style.width = prevWidth;
  report.style.maxWidth = prevMaxWidth;

  const SAFETY_MARGIN = 0.985;
  const MIN_SCALE = 0.55;
  let scale = (printAreaHeightPx / naturalHeightPx) * SAFETY_MARGIN;
  scale = Math.min(1, scale);
  scale = Math.max(scale, MIN_SCALE);

  document.body.style.zoom = scale;
  window.print();
}

window.addEventListener("afterprint", () => {
  document.body.style.zoom = "";
});

// ==========================================
// UTILITAS
// ==========================================
function showCustomModal(options) {
  const modal = document.getElementById("customModal");
  document.getElementById("modalTitle").textContent =
    options.title || "Konfirmasi";
  document.getElementById("modalMessage").textContent = options.message || "";
  document.getElementById("modalIcon").textContent = options.icon || "🔔";
  const btnConfirm = document.getElementById("modalBtnConfirm");
  const btnCancel = document.getElementById("modalBtnCancel");
  btnConfirm.textContent = options.confirmText || "OK";
  btnConfirm.style.backgroundColor = options.isDanger ? "#e74c3c" : "#0275d8";
  btnCancel.style.display = options.isAlertOnly ? "none" : "inline-block";
  modalConfirmCallback = options.onConfirm || null;
  modal.classList.add("show");
}

function closeCustomModal() {
  document.getElementById("customModal").classList.remove("show");
}

const btnModConfirm = document.getElementById("modalBtnConfirm");
if (btnModConfirm) {
  btnModConfirm.addEventListener("click", () => {
    if (modalConfirmCallback) modalConfirmCallback();
    closeCustomModal();
  });
}

const btnModCancel = document.getElementById("modalBtnCancel");
if (btnModCancel) {
  btnModCancel.addEventListener("click", closeCustomModal);
}

function switchTab(buttonElement, tabId) {
  const contents = document.getElementsByClassName("tab-content");
  for (let i = 0; i < contents.length; i++)
    contents[i].classList.remove("active");
  const buttons = document.getElementsByClassName("tab-btn");
  for (let i = 0; i < buttons.length; i++)
    buttons[i].classList.remove("active");
  document.getElementById(tabId).classList.add("active");
  buttonElement.classList.add("active");
}

function setNowTimestamps() {
  const now = new Date();
  const localISOTime = new Date(now - now.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16);
  document.querySelectorAll(".current-time-set").forEach((input) => {
    input.value = localISOTime;
  });

  const bJamOn = document.getElementById("bJamOn");
  const bJamOff = document.getElementById("bJamOff");
  if (bJamOn) bJamOn.value = localISOTime;
  if (bJamOff) bJamOff.value = localISOTime;

  const dateOnly = localISOTime.slice(0, 10);
  const gTanggal = document.getElementById("gTanggal");
  const mTanggal = document.getElementById("mTanggal");
  if (gTanggal) gTanggal.value = dateOnly;
  if (mTanggal) mTanggal.value = dateOnly;
}

function hitungDurasi(onStr, offStr) {
  if (!onStr || !offStr) return "-";
  const selisihMs = new Date(offStr) - new Date(onStr);
  if (selisihMs < 0) return "Waktu Off keliru";
  return `${Math.floor(selisihMs / 3600000)} Jam ${Math.floor((selisihMs % 3600000) / 60000)} Menit`;
}

function formatTgl(isoStr) {
  return isoStr ? isoStr.replace("T", " ") : "-";
}
