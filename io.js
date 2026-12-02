// Import, Export (JSON / CSV / Excel), Backup & Reset Management (io.js)

let pendingImportItems = [];
let pendingDoubleSafeAction = null;

function getTodayDateSlug() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function downloadBlobFile(content, filename, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// --- Unified Data Menu Modal ---
function openDataMenuModal() {
  const modal = document.getElementById("data-menu-modal");
  if (modal) {
    modal.classList.remove("hidden");
  }
}

function closeDataMenuModal() {
  document.getElementById("data-menu-modal")?.classList.add("hidden");
}

// --- Export Modal & Format Handlers ---
function openExportModal(defaultFormat = null) {
  pendingExportFormat = defaultFormat;
  const modal = document.getElementById("export-modal");
  if (modal) {
    modal.classList.remove("hidden");
  } else if (defaultFormat) {
    executeExport(defaultFormat);
  } else {
    openDataMenuModal();
  }
}

function closeExportModal() {
  pendingExportFormat = null;
  document.getElementById("export-modal")?.classList.add("hidden");
}

function getSortedCollectionForExport() {
  const byCountry = {};
  collection.forEach(item => {
    if (!byCountry[item.country]) byCountry[item.country] = [];
    byCountry[item.country].push(item);
  });

  const sortedCountries = Object.keys(byCountry).sort((a, b) => hebrewCollator.compare(a, b));
  const result = [];
  sortedCountries.forEach(cName => {
    result.push(...sortCountryItems(byCountry[cName], cName));
  });
  return result;
}

function executeExport(format) {
  if (!collection.length) {
    showToast("האוסף ריק — אין פריטים לייצוא");
    closeExportModal();
    closeDataMenuModal();
    return;
  }

  const fmt = (format || pendingExportFormat || "json").toLowerCase();
  if (fmt === "json") {
    exportCollectionJSON();
  } else if (fmt === "csv") {
    exportCollectionCSV();
  } else if (fmt === "excel" || fmt === "xls" || fmt === "xlsx") {
    exportCollectionExcel();
  }
  closeExportModal();
  closeDataMenuModal();
}

function exportCollectionJSON() {
  if (!collection.length) {
    showToast("האוסף ריק — אין פריטים לייצוא");
    return;
  }

  const sortedItems = getSortedCollectionForExport().map(item => ({
    id: item.id,
    type: item.type,
    country: item.country,
    currency: item.currency,
    value: Number(item.value),
    year: normalizeYear(item.year),
    quantity: Number(item.quantity) || 1,
    location: normalizeLocation(item.location),
    notes: normalizeNotes(item.notes)
  }));

  const payload = {
    app: "World Coin & Banknote Collection",
    version: 1,
    exportedAt: new Date().toISOString(),
    totalRecords: sortedItems.length,
    totalItems: sortedItems.reduce((s, x) => s + x.quantity, 0),
    items: sortedItems
  };

  const jsonStr = JSON.stringify(payload, null, 2);
  downloadBlobFile(jsonStr, `coin-collection-${getTodayDateSlug()}.json`, "application/json;charset=utf-8");
  showToast("קובץ הגיבוי (JSON) יוצא בהצלחה");
}

function escapeCsvCell(val) {
  const str = val === null || val === undefined ? "" : String(val);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function exportCollectionCSV() {
  if (!collection.length) {
    showToast("האוסף ריק — אין פריטים לייצוא");
    return;
  }

  const sortedItems = getSortedCollectionForExport();
  const headers = ["סוג", "מדינה", "יבשת", "מטבע", "ערך נקוב", "שנת הנפקה", "כמות", "מיקום", "הערות"];

  const rows = sortedItems.map(item => {
    const meta = getCountryMeta(item.country);
    return [
      item.type === "coin" ? "מטבע" : "שטר",
      item.country,
      meta.continent || "אחר",
      item.currency,
      item.value,
      hasValidYear(item.year) ? item.year : "ללא שנה",
      Number(item.quantity) || 1,
      normalizeLocation(item.location),
      normalizeNotes(item.notes)
    ].map(escapeCsvCell).join(",");
  });

  const csvContent = "\uFEFF" + [headers.map(escapeCsvCell).join(","), ...rows].join("\r\n");
  downloadBlobFile(csvContent, `coin-collection-${getTodayDateSlug()}.csv`, "text/csv;charset=utf-8");
  showToast("קובץ ה-CSV יוצא בהצלחה");
}

function escapeXmlHtml(val) {
  return String(val ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function exportCollectionExcel() {
  if (!collection.length) {
    showToast("האוסף ריק — אין פריטים לייצוא");
    return;
  }

  const sortedItems = getSortedCollectionForExport();
  const headers = ["סוג", "מדינה", "יבשת", "מטבע", "ערך נקוב", "שנת הנפקה", "כמות", "מיקום", "הערות"];

  const tableRowsHtml = sortedItems.map(item => {
    const meta = getCountryMeta(item.country);
    const typeLabel = item.type === "coin" ? "מטבע" : "שטר";
    const yearLabel = hasValidYear(item.year) ? item.year : "ללא שנה";
    const qty = Number(item.quantity) || 1;
    const loc = normalizeLocation(item.location);
    const notes = normalizeNotes(item.notes);

    return `
      <tr>
        <td>${escapeXmlHtml(typeLabel)}</td>
        <td>${escapeXmlHtml(item.country)}</td>
        <td>${escapeXmlHtml(meta.continent || "אחר")}</td>
        <td>${escapeXmlHtml(item.currency)}</td>
        <td style="mso-number-format:'#,##0.####';">${escapeXmlHtml(item.value)}</td>
        <td>${escapeXmlHtml(yearLabel)}</td>
        <td style="mso-number-format:'0';">${escapeXmlHtml(qty)}</td>
        <td>${escapeXmlHtml(loc)}</td>
        <td>${escapeXmlHtml(notes)}</td>
      </tr>
    `;
  }).join("");

  const htmlWorkbook = `
    <html xmlns:o="urn:schemas-microsoft-com:office:office"
          xmlns:x="urn:schemas-microsoft-com:office:excel"
          xmlns="http://www.w3.org/TR/REC-html40" dir="rtl">
    <head>
      <meta charset="UTF-8">
      <style>
        table { border-collapse: collapse; direction: rtl; font-family: Arial, sans-serif; font-size: 11pt; }
        th { background-color: #4f46e5; color: #ffffff; font-weight: bold; border: 1px solid #cbd5e1; padding: 6px 10px; text-align: right; }
        td { border: 1px solid #cbd5e1; padding: 5px 10px; text-align: right; }
      </style>
    </head>
    <body>
      <table>
        <thead>
          <tr>${headers.map(h => `<th>${escapeXmlHtml(h)}</th>`).join("")}</tr>
        </thead>
        <tbody>
          ${tableRowsHtml}
        </tbody>
      </table>
    </body>
    </html>
  `;

  downloadBlobFile("\uFEFF" + htmlWorkbook, `coin-collection-${getTodayDateSlug()}.xls`, "application/vnd.ms-excel;charset=utf-8");
  showToast("קובץ ה-Excel יוצא בהצלחה");
}

// --- Import Handlers (JSON & CSV) ---
function triggerImportFile() {
  const input = document.getElementById("import-file-input");
  if (!input) return;
  input.value = "";
  input.click();
}

function handleImportFile(event) {
  const file = event?.target?.files?.[0];
  if (!file) return;

  const reader = new FileReader();
  reader.onload = (e) => {
    try {
      const rawText = String(e.target?.result || "");
      const fileName = file.name.toLowerCase();
      let parsedItems = [];

      if (fileName.endsWith(".json") || rawText.trim().startsWith("{") || rawText.trim().startsWith("[")) {
        parsedItems = parseImportedJSON(rawText);
      } else if (fileName.endsWith(".csv")) {
        parsedItems = parseImportedCSV(rawText);
      } else {
        throw new Error("פורמט קובץ לא נתמך. יש לבחור קובץ JSON או CSV.");
      }

      if (!parsedItems.length) {
        showToast("לא נמצאו פריטים תקינים בקובץ");
        return;
      }

      pendingImportItems = parsedItems;
      closeDataMenuModal();
      openImportConfirmModal(parsedItems);
    } catch (err) {
      showToast(err?.message || "שגיאה בקריאת הקובץ");
    }
  };
  reader.onerror = () => showToast("שגיאה בטעינת הקובץ");
  reader.readAsText(file, "UTF-8");
}

function normalizeImportedType(rawType) {
  const t = String(rawType || "").trim().toLowerCase();
  if (t === "banknote" || t === "note" || t === "notes" || t === "שטר" || t === "שטרות") {
    return "banknote";
  }
  return "coin";
}

function normalizeImportedItem(raw, index = 0) {
  if (!raw || typeof raw !== "object") return null;

  const country = String(raw.country || "").trim();
  const currency = String(raw.currency || "").trim();
  const value = parseDenomination(raw.value);

  if (!country || !currency || isNaN(value) || value <= 0) {
    return null;
  }

  const rawYearStr = raw.year === null || raw.year === undefined ? "" : String(raw.year).trim();
  const year = rawYearStr === "" || rawYearStr === "ללא שנה" ? null : normalizeYear(rawYearStr);
  const quantity = Math.max(1, parseInt(raw.quantity, 10) || 1);
  const location = normalizeLocation(raw.location);
  const notes = normalizeNotes(raw.notes);

  return {
    id: raw.id ? String(raw.id) : `${Date.now()}_${index}_${Math.random().toString(36).slice(2, 6)}`,
    type: normalizeImportedType(raw.type),
    country,
    currency,
    value,
    year,
    quantity,
    location,
    notes
  };
}

function parseImportedJSON(text) {
  const clean = text.replace(/^\uFEFF/, "").trim();
  const data = JSON.parse(clean);
  const rawList = Array.isArray(data) ? data : (Array.isArray(data?.items) ? data.items : null);
  if (!rawList) {
    throw new Error("מבנה קובץ ה-JSON אינו תקין");
  }
  return rawList
    .map((entry, idx) => normalizeImportedItem(entry, idx))
    .filter(Boolean);
}

function parseCsvRows(text) {
  const clean = text.replace(/^\uFEFF/, "");
  const rows = [];
  let row = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    const next = clean[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === ",") {
        row.push(field);
        field = "";
      } else if (ch === "\r" && next === "\n") {
        row.push(field);
        rows.push(row);
        row = [];
        field = "";
        i++;
      } else if (ch === "\n" || ch === "\r") {
        row.push(field);
        rows.push(row);
        row = [];
        field = "";
      } else {
        field += ch;
      }
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter(r => r.some(cell => cell.trim() !== ""));
}

function parseImportedCSV(text) {
  const rows = parseCsvRows(text);
  if (rows.length < 2) {
    throw new Error("קובץ ה-CSV ריק או חסר שורות נתונים");
  }

  const headerMap = {
    "סוג": "type",
    "type": "type",
    "מדינה": "country",
    "country": "country",
    "מטבע": "currency",
    "currency": "currency",
    "ערך": "value",
    "ערך נקוב": "value",
    "value": "value",
    "שנה": "year",
    "שנת הנפקה": "year",
    "year": "year",
    "כמות": "quantity",
    "quantity": "quantity",
    "מיקום": "location",
    "location": "location",
    "הערות": "notes",
    "הערה": "notes",
    "notes": "notes",
    "note": "notes"
  };

  const headers = rows[0].map(h => headerMap[h.trim().toLowerCase()] || null);
  const items = [];

  for (let r = 1; r < rows.length; r++) {
    const obj = {};
    rows[r].forEach((cell, cIdx) => {
      const key = headers[cIdx];
      if (key) obj[key] = cell;
    });
    const normalized = normalizeImportedItem(obj, r);
    if (normalized) items.push(normalized);
  }

  return items;
}

// --- Import Confirmation Modal (Merge vs. Replace) ---
function openImportConfirmModal(items) {
  const modal = document.getElementById("import-modal");
  if (!modal) {
    confirmImportMerge();
    return;
  }

  const totalUnits = items.reduce((s, x) => s + (Number(x.quantity) || 1), 0);
  const descEl = document.getElementById("import-modal-desc");
  if (descEl) {
    descEl.textContent = `נמצאו ${formatDenomination(items.length)} רשומות (${formatDenomination(totalUnits)} פריטים). כיצד תרצה לייבא אותן?`;
  }
  modal.classList.remove("hidden");
}

function closeImportConfirmModal() {
  pendingImportItems = [];
  document.getElementById("import-modal")?.classList.add("hidden");
}

function confirmImportMerge() {
  if (!pendingImportItems.length) return;
  let mergedCount = 0;
  let addedCount = 0;

  pendingImportItems.forEach((incoming, idx) => {
    const existing = collection.find(x => isSameItemIdentity(x, incoming));
    if (existing) {
      existing.quantity = (Number(existing.quantity) || 1) + (Number(incoming.quantity) || 1);
      if (!normalizeLocation(existing.location) && normalizeLocation(incoming.location)) {
        existing.location = normalizeLocation(incoming.location);
      }
      if (!normalizeNotes(existing.notes) && normalizeNotes(incoming.notes)) {
        existing.notes = normalizeNotes(incoming.notes);
      }
      mergedCount++;
    } else {
      const uniqueId = collection.some(x => x.id === incoming.id)
        ? `${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 6)}`
        : incoming.id;
      collection.push({ ...incoming, id: uniqueId });
      addedCount++;
    }
  });

  closeImportConfirmModal();
  closeDataMenuModal();
  finalizeCollectionMutation(`הייבוא הושלם: ${addedCount} נוספו, ${mergedCount} אוחדו`, "");
}

function confirmImportReplace() {
  if (!pendingImportItems.length) return;
  const seenIds = new Set();
  collection = pendingImportItems.map((item, idx) => {
    let id = item.id;
    if (!id || seenIds.has(id)) {
      id = `${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 6)}`;
    }
    seenIds.add(id);
    return { ...item, id };
  });

  closeImportConfirmModal();
  closeDataMenuModal();
  finalizeCollectionMutation(`האוסף הוחלף (${formatDenomination(collection.length)} רשומות)`, "");
}

// --- Double-Safe Reset / Restore Sample Collection ---
function renderDoubleSafeModal() {
  const modal = document.getElementById("reset-modal");
  if (!modal || !pendingDoubleSafeAction) return;

  const badgeEl = document.getElementById("double-safe-step-badge");
  const titleEl = document.getElementById("double-safe-title");
  const descEl = document.getElementById("double-safe-desc");
  const confirmBtn = document.getElementById("double-safe-confirm-btn");

  const isReset = pendingDoubleSafeAction.action === "reset";
  const step = pendingDoubleSafeAction.step;

  if (badgeEl) {
    badgeEl.textContent = step === 1 ? "שלב 1 מתוך 2" : "שלב 2 מתוך 2 — אישור סופי";
    badgeEl.className = step === 1
      ? "inline-block px-2 py-0.5 rounded-md text-[11px] font-bold bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300 mb-1"
      : "inline-block px-2 py-0.5 rounded-md text-[11px] font-bold bg-rose-100 dark:bg-rose-950/70 text-rose-800 dark:text-rose-300 mb-1";
  }

  if (isReset) {
    if (titleEl) titleEl.textContent = "ריקון האוסף לחלוטין";
    if (descEl) {
      descEl.textContent = step === 1
        ? "פעולה זו תמחק את כל הפריטים באוסף הנוכחי. מומלץ לייצא גיבוי JSON לפני כן. האם להמשיך לשלב האישור השני?"
        : "אזהרה סופית: כל הפריטים באוסף יימחקו לצמיתות ולא ניתן יהיה לשחזר ללא קובץ גיבוי. ללחוץ לריקון האוסף?";
    }
    if (confirmBtn) {
      confirmBtn.textContent = step === 1 ? "המשך לשלב 2" : "כן, רוקן לחלוטין";
    }
  } else {
    if (titleEl) titleEl.textContent = "טעינת נתוני דוגמה מחדש";
    if (descEl) {
      descEl.textContent = step === 1
        ? "פעולה זו תחליף את האוסף הנוכחי בפריטי הדוגמה המובנים. מומלץ לגבות קודם. האם להמשיך לשלב האישור השני?"
        : "אישור סופי: האוסף הנוכחי יוחלף בנתוני הדוגמה. ללחוץ לטעינת נתוני הדוגמה עכשיו?";
    }
    if (confirmBtn) {
      confirmBtn.textContent = step === 1 ? "המשך לשלב 2" : "כן, טען דוגמה";
    }
  }

  modal.classList.remove("hidden");
}

function requestResetCollectionStep1() {
  closeDataMenuModal();
  pendingDoubleSafeAction = { action: "reset", step: 1 };
  renderDoubleSafeModal();
}

function requestSampleRestoreStep1() {
  closeDataMenuModal();
  pendingDoubleSafeAction = { action: "sample", step: 1 };
  renderDoubleSafeModal();
}

function advanceDoubleSafeAction() {
  if (!pendingDoubleSafeAction) return;
  if (pendingDoubleSafeAction.step === 1) {
    pendingDoubleSafeAction.step = 2;
    renderDoubleSafeModal();
    return;
  }

  const action = pendingDoubleSafeAction.action;
  pendingDoubleSafeAction = null;
  document.getElementById("reset-modal")?.classList.add("hidden");

  if (action === "reset") {
    confirmResetCollection();
  } else if (action === "sample") {
    restoreSampleCollection();
  }
}

function cancelDoubleSafeAction() {
  pendingDoubleSafeAction = null;
  document.getElementById("reset-modal")?.classList.add("hidden");
}

function openResetModal() {
  requestResetCollectionStep1();
}

function closeResetModal() {
  cancelDoubleSafeAction();
}

function confirmResetCollection() {
  collection = [];
  pendingDoubleSafeAction = null;
  document.getElementById("reset-modal")?.classList.add("hidden");
  closeDataMenuModal();
  finalizeCollectionMutation("האוסף נוקה לחלוטין", "");
}

function restoreSampleCollection() {
  collection = SAMPLE_DATA.map(item => ({
    ...item,
    location: normalizeLocation(item.location),
    notes: normalizeNotes(item.notes)
  }));
  pendingDoubleSafeAction = null;
  document.getElementById("reset-modal")?.classList.add("hidden");
  closeDataMenuModal();
  finalizeCollectionMutation("נטענו נתוני הדוגמה מחדש", "");
}