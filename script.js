// Import Firebase SDK modules (v13.4.0)
import { initializeApp } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";
import { getAnalytics } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-analytics.js";
import {
  getDatabase,
  ref,
  push,
  set,
  onValue,
  remove,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-database.js";

// =========================================
// Firebase Configuration & Initialization
// Reads from window.ENV provided by config.js (gitignored)
// =========================================
const env = window.ENV || {};
const firebaseConfig = {
  apiKey: env.FIREBASE_API_KEY || "",
  authDomain: env.FIREBASE_AUTH_DOMAIN || "",
  databaseURL: env.FIREBASE_DATABASE_URL || "",
  projectId: env.FIREBASE_PROJECT_ID || "",
  storageBucket: env.FIREBASE_STORAGE_BUCKET || "",
  messagingSenderId: env.FIREBASE_MESSAGING_SENDER_ID || "",
  appId: env.FIREBASE_APP_ID || "",
  measurementId: env.FIREBASE_MEASUREMENT_ID || ""
};

const hasFirebaseConfig = Boolean(
  firebaseConfig.apiKey &&
  firebaseConfig.databaseURL &&
  firebaseConfig.projectId
);

let app = null;
let database = null;
let webLinkRef = null;

if (hasFirebaseConfig) {
  app = initializeApp(firebaseConfig);

  // Safely initialize Analytics (avoids blocking app in unsupported environments)
  if (firebaseConfig.measurementId) {
    try {
      getAnalytics(app);
    } catch (err) {
      console.warn("Firebase Analytics 未啟用：", err.message);
    }
  }

  // Initialize Realtime Database and point to the "webLink" branch
  database = getDatabase(app);
  webLinkRef = ref(database, "webLink");
} else {
  console.warn("未偵測到完整的 window.ENV Firebase 設定，雲端儲存功能暫時停用。");
}

// =========================================
// Application State
// =========================================
const CORRECTION_LABELS = {
  L: "等級 L (低 7%)",
  M: "等級 M (中 15%)",
  Q: "等級 Q (中高 25%)",
  H: "等級 H (最高 30%)"
};

const state = {
  text: "https://www.google.com",
  style: "classic", // 'classic' | 'dots'
  size: 260,
  margin: 16,
  colorDark: "#000000",
  colorLight: "#ffffff",
  correctLevel: QRCode.CorrectLevel.H,
  logoType: null, // 'image' | 'emoji' | null
  logoImg: null,
  logoEmoji: null
};

// =========================================
// DOM Elements
// =========================================
const qrInput = document.getElementById("qrInput");
const urlNoteInput = document.getElementById("urlNoteInput");
const saveLinkBtn = document.getElementById("saveLinkBtn");
const clearBtn = document.getElementById("clearBtn");
const fgColor = document.getElementById("fgColor");
const fgColorCode = document.getElementById("fgColorCode");
const bgColor = document.getElementById("bgColor");
const bgColorCode = document.getElementById("bgColorCode");
const sizeRange = document.getElementById("sizeRange");
const sizeValue = document.getElementById("sizeValue");
const marginRange = document.getElementById("marginRange");
const marginValue = document.getElementById("marginValue");
const outputDimText = document.getElementById("outputDimText");
const correctionLevel = document.getElementById("correctionLevel");
const correctionText = document.getElementById("correctionText");
const headerExportBtn = document.getElementById("headerExportBtn");
const headerSystemStatus = document.getElementById("headerSystemStatus");
const telemetryStyle = document.getElementById("telemetryStyle");
const telemetryDim = document.getElementById("telemetryDim");
const telemetryEcc = document.getElementById("telemetryEcc");
const telemetryRecords = document.getElementById("telemetryRecords");
const statusTag = document.getElementById("statusTag");
const liveClockTick = document.getElementById("liveClockTick");
const bgTelemetryCanvas = document.getElementById("bgTelemetryCanvas");
const glassPanels = document.querySelectorAll(".bp-glass-panel");
const bootLoader = document.getElementById("bootLoader");
const bootPercent = document.getElementById("bootPercent");
const bootBarFill = document.getElementById("bootBarFill");
const bootStatusText = document.getElementById("bootStatusText");
const rawQrcodeDiv = document.getElementById("rawQrcode");
const finalCanvas = document.getElementById("finalCanvas");
const emptyPlaceholder = document.getElementById("emptyPlaceholder");
const downloadBtn = document.getElementById("downloadBtn");
const copyBtn = document.getElementById("copyBtn");
const resetOptionsBtn = document.getElementById("resetOptionsBtn");
const logoUpload = document.getElementById("logoUpload");
const uploadLabel = document.getElementById("uploadLabel");
const clearLogoBtn = document.getElementById("clearLogoBtn");
const toast = document.getElementById("toast");
const toastMsg = document.getElementById("toastMsg");
const toastIcon = document.getElementById("toastIcon");
const historyList = document.getElementById("historyList");
const historyCount = document.getElementById("historyCount");
const dbStatusBadge = document.getElementById("dbStatusBadge");
const presetBtns = document.querySelectorAll(".preset-btn");
const styleOptionBtns = document.querySelectorAll(".style-option-btn");
const emojiBtns = document.querySelectorAll(".emoji-btn");
const navScrollLinks = document.querySelectorAll(".nav-scroll-link");

let qrCodeInstance = null;
let toastTimer = null;

// =========================================
// Utility Helpers
// =========================================
function showToast(message, isError = false) {
  toastMsg.textContent = message;
  toastIcon.className = isError
    ? "fa-solid fa-circle-exclamation text-[#D98282] text-sm"
    : "fa-solid fa-circle-check text-[#67D5C4] text-sm";
  toast.style.borderColor = isError
    ? "rgba(217, 130, 130, 0.55)"
    : "rgba(103, 213, 196, 0.5)";

  toast.classList.remove("translate-y-16", "opacity-0", "pointer-events-none");
  toast.classList.add("translate-y-0", "opacity-100");

  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toast.classList.add("translate-y-16", "opacity-0", "pointer-events-none");
    toast.classList.remove("translate-y-0", "opacity-100");
  }, 2600);
}

function scrollToSection(id) {
  const el = document.getElementById(id);
  if (el) el.scrollIntoView({ behavior: "smooth" });
}

function isValidHttpUrl(value) {
  try {
    const parsed = new URL(value);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

function updateDbStatus(statusType, text) {
  dbStatusBadge.innerHTML = "";
  const dot = document.createElement("span");
  dot.className = `status-dot ${statusType}`;
  const label = document.createElement("span");
  label.textContent = text;
  dbStatusBadge.append(dot, label);

  if (headerSystemStatus) {
    if (statusType === "connected") {
      headerSystemStatus.textContent = "ONLINE";
      headerSystemStatus.className = "text-[#67D5C4]";
    } else if (statusType === "loading") {
      headerSystemStatus.textContent = "SYNCING";
      headerSystemStatus.className = "text-[#D9B574]";
    } else {
      headerSystemStatus.textContent = "OFFLINE";
      headerSystemStatus.className = "text-[#D98282]";
    }
  }
}

function drawRoundedRectPath(ctx, x, y, width, height, radius) {
  if (typeof ctx.roundRect === "function") {
    ctx.roundRect(x, y, width, height, radius);
    return;
  }
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + width - radius, y);
  ctx.quadraticCurveTo(x + width, y, x + width, y + radius);
  ctx.lineTo(x + width, y + height - radius);
  ctx.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
  ctx.lineTo(x + radius, y + height);
  ctx.quadraticCurveTo(x, y + height, x, y + height - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function setActiveEmojiButton(selectedEmoji) {
  emojiBtns.forEach((btn) => {
    const isMatch = selectedEmoji && btn.getAttribute("data-emoji") === selectedEmoji;
    btn.classList.toggle("is-active", Boolean(isMatch));
  });
}

function setActiveStyleButton(selectedStyle) {
  styleOptionBtns.forEach((btn) => {
    const isMatch = btn.getAttribute("data-style") === selectedStyle;
    btn.classList.toggle("is-active", isMatch);
    btn.setAttribute("aria-pressed", String(isMatch));
  });
}

// =========================================
// QR Code Rendering
// =========================================
function renderCompositeQRCode() {
  const trimmed = state.text.trim();

  if (!trimmed) {
    finalCanvas.classList.add("hidden");
    emptyPlaceholder.classList.remove("hidden");
    if (outputDimText) outputDimText.textContent = "";
    return;
  }

  emptyPlaceholder.classList.add("hidden");
  finalCanvas.classList.remove("hidden");

  // Clear internal container
  rawQrcodeDiv.innerHTML = "";

  // Generate QR Code model via qrcode.js
  try {
    qrCodeInstance = new QRCode(rawQrcodeDiv, {
      text: state.text,
      width: state.size,
      height: state.size,
      colorDark: state.colorDark,
      colorLight: state.colorLight,
      correctLevel: state.correctLevel
    });
  } catch (err) {
    console.error("建立 QR Code 模型失敗：", err);
    showToast("內容過長或格式不支援，請縮短內容或調整容錯率", true);
    return;
  }

  const margin = state.margin;
  const totalSize = state.size + margin * 2;
  if (outputDimText) {
    outputDimText.textContent = `輸出尺寸 ${totalSize} × ${totalSize} px · 白邊 ${margin} px`;
  }
  if (telemetryDim) {
    telemetryDim.textContent = `${totalSize}×${totalSize} px`;
  }
  if (telemetryStyle) {
    telemetryStyle.textContent = state.style === "dots" ? "圓點款" : "基本款";
  }
  if (statusTag) {
    statusTag.classList.remove("bp-sync-flash");
    void statusTag.offsetWidth;
    statusTag.classList.add("bp-sync-flash");
  }

  finalCanvas.width = totalSize;
  finalCanvas.height = totalSize;
  const ctx = finalCanvas.getContext("2d");
  ctx.clearRect(0, 0, totalSize, totalSize);

  // Fill entire canvas (including white border / quiet zone) with background color
  ctx.fillStyle = state.colorLight;
  ctx.fillRect(0, 0, totalSize, totalSize);

  const drawCenterOverlay = () => {
    if (state.logoType === "image" && state.logoImg) {
      const iconSize = state.size * 0.22;
      const x = (totalSize - iconSize) / 2;
      const y = (totalSize - iconSize) / 2;
      const pad = 4;

      ctx.fillStyle = state.colorLight;
      ctx.beginPath();
      drawRoundedRectPath(ctx, x - pad, y - pad, iconSize + pad * 2, iconSize + pad * 2, 8);
      ctx.fill();
      ctx.lineWidth = 1;
      ctx.strokeStyle = "rgba(0,0,0,0.08)";
      ctx.stroke();

      ctx.save();
      ctx.beginPath();
      drawRoundedRectPath(ctx, x, y, iconSize, iconSize, 6);
      ctx.clip();
      ctx.drawImage(state.logoImg, x, y, iconSize, iconSize);
      ctx.restore();
    } else if (state.logoType === "emoji" && state.logoEmoji) {
      const iconSize = state.size * 0.22;
      const cx = totalSize / 2;
      const cy = totalSize / 2;
      const radius = iconSize / 1.7;

      ctx.fillStyle = state.colorLight;
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.lineWidth = 1;
      ctx.strokeStyle = "rgba(0,0,0,0.1)";
      ctx.stroke();

      ctx.font = `${Math.floor(iconSize * 0.65)}px sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(state.logoEmoji, cx, cy + 2);
    }
  };

  // Draw directly from QRCodeModel matrix for crisp classic & dots styles
  const qrModel = qrCodeInstance && qrCodeInstance._oQRCode;
  if (qrModel && typeof qrModel.getModuleCount === "function") {
    const moduleCount = qrModel.getModuleCount();
    const cellSize = state.size / moduleCount;
    ctx.fillStyle = state.colorDark;

    if (state.style === "dots") {
      const dotRadius = cellSize * 0.44;
      for (let row = 0; row < moduleCount; row++) {
        for (let col = 0; col < moduleCount; col++) {
          if (qrModel.isDark(row, col)) {
            const cx = margin + (col + 0.5) * cellSize;
            const cy = margin + (row + 0.5) * cellSize;
            ctx.beginPath();
            ctx.arc(cx, cy, dotRadius, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }
    } else {
      for (let row = 0; row < moduleCount; row++) {
        for (let col = 0; col < moduleCount; col++) {
          if (qrModel.isDark(row, col)) {
            const x = Math.floor(margin + col * cellSize);
            const y = Math.floor(margin + row * cellSize);
            const w = Math.ceil(margin + (col + 1) * cellSize) - x;
            const h = Math.ceil(margin + (row + 1) * cellSize) - y;
            ctx.fillRect(x, y, w, h);
          }
        }
      }
    }

    drawCenterOverlay();
    return;
  }

  // Fallback if internal model is unavailable
  setTimeout(() => {
    try {
      const rawCanvas = rawQrcodeDiv.querySelector("canvas");
      const rawImg = rawQrcodeDiv.querySelector("img");
      if (rawCanvas) {
        ctx.drawImage(rawCanvas, margin, margin, state.size, state.size);
        drawCenterOverlay();
      } else if (rawImg && rawImg.src) {
        const temp = new Image();
        temp.onload = () => {
          ctx.drawImage(temp, margin, margin, state.size, state.size);
          drawCenterOverlay();
        };
        temp.src = rawImg.src;
      }
    } catch (err) {
      console.error("Rendering QR Code failed: ", err);
    }
  }, 50);
}

// =========================================
// Firebase Realtime Database (webLink)
// =========================================
async function saveUrlToDatabase() {
  if (!webLinkRef) {
    showToast("尚未設定 Firebase 環境變數，請檢查 config.js 或 Vercel 設定", true);
    return;
  }

  const urlText = state.text.trim();
  const noteText = urlNoteInput.value.trim();

  if (!urlText) {
    showToast("請先輸入網址或內容再上傳儲存", true);
    qrInput.focus();
    return;
  }

  saveLinkBtn.disabled = true;
  const originalHtml = saveLinkBtn.innerHTML;
  saveLinkBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i><span>儲存中...</span>';

  try {
    const newLinkRef = push(webLinkRef);
    await set(newLinkRef, {
      url: urlText,
      note: noteText,
      createdAt: new Date().toLocaleString("zh-TW", { hour12: false }),
      timestamp: serverTimestamp()
    });

    urlNoteInput.value = "";
    showToast("已成功儲存至資料庫 (webLink)");
  } catch (err) {
    console.error("儲存至 Firebase 失敗：", err);
    if (err.code === "PERMISSION_DENIED") {
      showToast("寫入失敗：請檢查 Firebase Realtime Database 讀寫規則", true);
    } else {
      showToast("儲存失敗，請確認網路連線或資料庫設定", true);
    }
  } finally {
    saveLinkBtn.disabled = false;
    saveLinkBtn.innerHTML = originalHtml;
  }
}

async function deleteWebLink(key) {
  if (!database) {
    showToast("尚未連線至 Firebase 資料庫", true);
    return;
  }

  try {
    await remove(ref(database, `webLink/${key}`));
    showToast("已從資料庫移除該筆網址");
  } catch (err) {
    console.error("刪除 Firebase 資料失敗：", err);
    showToast("刪除失敗，請檢查資料庫權限設定", true);
  }
}

function renderWebLinkList(items) {
  historyCount.textContent = `${items.length} 筆`;
  if (telemetryRecords) {
    telemetryRecords.textContent = `${items.length} 筆`;
  }
  historyList.innerHTML = "";

  if (items.length === 0) {
    const emptyBox = document.createElement("div");
    emptyBox.className = "text-center py-10 px-4 border border-dashed border-[#A8D0EC]/18 bg-[#050E18]/45";
    emptyBox.innerHTML = `
      <i class="fa-regular fa-folder-open text-base text-[#5D768D] mb-2 block"></i>
      <p class="text-xs text-[#9BB1C4]">尚無已儲存的網址</p>
      <p class="text-[11px] text-[#5D768D] mt-1">輸入網址並點擊上傳即可同步至 /webLink</p>
    `;
    historyList.appendChild(emptyBox);
    return;
  }

  items.forEach(({ key, url, note, createdAt }, index) => {
    const row = document.createElement("div");
    row.className = "history-item group flex items-start justify-between gap-2.5 p-3 border border-[#A8D0EC]/14 bg-[#050E18]/50 hover:border-[#67D5C4]/45 hover:bg-[#0B2034]/70 transition-all";

    const infoWrap = document.createElement("div");
    infoWrap.className = "min-w-0 flex-grow space-y-1";

    if (note) {
      const noteEl = document.createElement("p");
      noteEl.className = "text-xs font-medium text-[#F1F6FA] truncate";
      noteEl.textContent = note;
      infoWrap.appendChild(noteEl);
    }

    const urlEl = document.createElement("p");
    urlEl.className = "bp-mono text-[11px] text-[#9BB1C4] break-all line-clamp-2";
    urlEl.textContent = url || "";
    infoWrap.appendChild(urlEl);

    const timeEl = document.createElement("p");
    timeEl.className = "bp-mono text-[10px] text-[#5D768D]";
    timeEl.textContent = `#${String(index + 1).padStart(2, "0")} · ${createdAt || "剛剛"}`;
    infoWrap.appendChild(timeEl);

    const actionsWrap = document.createElement("div");
    actionsWrap.className = "shrink-0 flex items-center gap-1";

    const applyBtn = document.createElement("button");
    applyBtn.type = "button";
    applyBtn.title = "套用此網址產生 QR Code";
    applyBtn.className = "px-2 py-1.5 border border-[#67D5C4]/35 bg-[#67D5C4]/10 hover:bg-[#67D5C4] text-[#67D5C4] hover:text-[#06101B] text-[11px] font-medium transition-colors flex items-center gap-1";
    applyBtn.innerHTML = '<i class="fa-solid fa-qrcode"></i><span class="hidden xl:inline">套用</span>';
    applyBtn.addEventListener("click", () => {
      qrInput.value = url;
      state.text = url;
      renderCompositeQRCode();
      showToast("已套用雲端網址並更新 QR Code");
      window.scrollTo({ top: 0, behavior: "smooth" });
    });
    actionsWrap.appendChild(applyBtn);

    if (isValidHttpUrl(url)) {
      const openLink = document.createElement("a");
      openLink.href = url;
      openLink.target = "_blank";
      openLink.rel = "noopener noreferrer";
      openLink.title = "在新分頁開啟網址";
      openLink.className = "p-1.5 border border-[#A8D0EC]/20 bg-[#071523]/70 hover:border-[#F1F6FA]/60 text-[#9BB1C4] hover:text-[#F1F6FA] text-[11px] transition-colors";
      openLink.innerHTML = '<i class="fa-solid fa-arrow-up-right-from-square"></i>';
      actionsWrap.appendChild(openLink);
    }

    const deleteBtn = document.createElement("button");
    deleteBtn.type = "button";
    deleteBtn.title = "從資料庫刪除";
    deleteBtn.className = "p-1.5 border border-[#A8D0EC]/18 bg-[#071523]/70 hover:border-[#D98282]/55 hover:bg-[#D98282]/15 text-[#5D768D] hover:text-[#D98282] text-[11px] transition-colors";
    deleteBtn.innerHTML = '<i class="fa-solid fa-trash-can"></i>';
    deleteBtn.addEventListener("click", () => deleteWebLink(key));
    actionsWrap.appendChild(deleteBtn);

    row.append(infoWrap, actionsWrap);
    historyList.appendChild(row);
  });
}

function subscribeWebLinks() {
  if (!webLinkRef) {
    updateDbStatus("error", "未設定");
    historyList.innerHTML = `
      <div class="text-center py-6 px-4 border border-[#D9B574]/35 bg-[#D9B574]/10 text-xs text-[#D9B574] space-y-1">
        <p class="font-medium">尚未載入 Firebase 設定</p>
        <p class="text-[11px] opacity-80">本機請確認 config.js 存在，或於 Vercel 設定 FIREBASE_* 環境變數。</p>
      </div>
    `;
    return;
  }

  updateDbStatus("loading", "連線中");

  onValue(
    webLinkRef,
    (snapshot) => {
      updateDbStatus("connected", "已連線");
      const data = snapshot.val();

      if (!data) {
        renderWebLinkList([]);
        return;
      }

      const items = Object.entries(data)
        .map(([key, value]) => ({
          key,
          url: typeof value === "string" ? value : (value?.url || ""),
          note: typeof value === "object" && value ? (value.note || "") : "",
          createdAt: typeof value === "object" && value ? (value.createdAt || "") : "",
          timestamp: typeof value === "object" && value ? (value.timestamp || 0) : 0
        }))
        .sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));

      renderWebLinkList(items);
    },
    (error) => {
      console.error("讀取 Firebase webLink 失敗：", error);
      updateDbStatus("error", "受限");
      historyList.innerHTML = `
        <div class="text-center py-6 px-4 border border-[#D98282]/35 bg-[#D98282]/10 text-xs text-[#D98282] space-y-1">
          <p class="font-medium">無法讀取資料庫 (/webLink)</p>
          <p class="text-[11px] opacity-80">請檢查 Firebase Realtime Database 安全性規則。</p>
        </div>
      `;
    }
  );
}

// =========================================
// Event Listeners
// =========================================

// Smooth navigation scroll links
navScrollLinks.forEach((link) => {
  link.addEventListener("click", (e) => {
    const targetId = link.getAttribute("data-scroll-target");
    if (targetId) {
      e.preventDefault();
      scrollToSection(targetId);
    }
  });
});

// Text Input Listener
qrInput.value = state.text;
qrInput.addEventListener("input", (e) => {
  state.text = e.target.value;
  renderCompositeQRCode();
});

// Save URL to Firebase button
saveLinkBtn.addEventListener("click", saveUrlToDatabase);

// Allow pressing Enter inside note input to trigger save
urlNoteInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter") {
    e.preventDefault();
    saveUrlToDatabase();
  }
});

// Clear Text button
clearBtn.addEventListener("click", () => {
  qrInput.value = "";
  urlNoteInput.value = "";
  state.text = "";
  renderCompositeQRCode();
  qrInput.focus();
});

// Preset buttons
presetBtns.forEach((btn) => {
  btn.addEventListener("click", () => {
    const text = btn.getAttribute("data-content");
    qrInput.value = text;
    state.text = text;
    renderCompositeQRCode();
    showToast("已載入範例內容");
  });
});

// Color pickers
fgColor.addEventListener("input", (e) => {
  state.colorDark = e.target.value;
  fgColorCode.textContent = e.target.value;
  renderCompositeQRCode();
});

bgColor.addEventListener("input", (e) => {
  state.colorLight = e.target.value;
  bgColorCode.textContent = e.target.value;
  renderCompositeQRCode();
});

// QR Code Style Selector
styleOptionBtns.forEach((btn) => {
  btn.addEventListener("click", () => {
    const selectedStyle = btn.getAttribute("data-style");
    if (!selectedStyle || selectedStyle === state.style) return;
    state.style = selectedStyle;
    setActiveStyleButton(selectedStyle);
    renderCompositeQRCode();
    showToast(selectedStyle === "dots" ? "已切換為圓點款樣式" : "已切換為基本款樣式");
  });
});

function updateSliderTrack(slider) {
  if (!slider) return;
  const min = parseFloat(slider.min) || 0;
  const max = parseFloat(slider.max) || 100;
  const val = parseFloat(slider.value) || 0;
  const pct = max > min ? ((val - min) / (max - min)) * 100 : 0;
  slider.style.setProperty("--range-pct", `${pct.toFixed(1)}%`);
}

// Size Slider
sizeRange.addEventListener("input", (e) => {
  const val = parseInt(e.target.value, 10);
  state.size = val;
  sizeValue.textContent = `${val} px`;
  updateSliderTrack(sizeRange);
  renderCompositeQRCode();
});

// White Border / Margin Slider
marginRange.addEventListener("input", (e) => {
  const val = parseInt(e.target.value, 10);
  state.margin = val;
  marginValue.textContent = `${val} px`;
  updateSliderTrack(marginRange);
  renderCompositeQRCode();
});

// Correction Level Select
const TELEMETRY_ECC = { L: "L 7%", M: "M 15%", Q: "Q 25%", H: "H 30%" };
correctionLevel.addEventListener("change", (e) => {
  const val = e.target.value;
  if (val === "L") state.correctLevel = QRCode.CorrectLevel.L;
  if (val === "M") state.correctLevel = QRCode.CorrectLevel.M;
  if (val === "Q") state.correctLevel = QRCode.CorrectLevel.Q;
  if (val === "H") state.correctLevel = QRCode.CorrectLevel.H;
  correctionText.textContent = CORRECTION_LABELS[val] || CORRECTION_LABELS.H;
  if (telemetryEcc) telemetryEcc.textContent = TELEMETRY_ECC[val] || TELEMETRY_ECC.H;
  renderCompositeQRCode();
});

// Reset options
resetOptionsBtn.addEventListener("click", () => {
  state.style = "classic";
  state.colorDark = "#000000";
  state.colorLight = "#ffffff";
  state.size = 260;
  state.margin = 16;
  state.correctLevel = QRCode.CorrectLevel.H;
  state.logoType = null;
  state.logoImg = null;
  state.logoEmoji = null;

  setActiveStyleButton("classic");
  fgColor.value = "#000000";
  fgColorCode.textContent = "#000000";
  bgColor.value = "#ffffff";
  bgColorCode.textContent = "#ffffff";
  sizeRange.value = 260;
  sizeValue.textContent = "260 px";
  marginRange.value = 16;
  marginValue.textContent = "16 px";
  updateSliderTrack(sizeRange);
  updateSliderTrack(marginRange);
  correctionLevel.value = "H";
  correctionText.textContent = CORRECTION_LABELS.H;
  if (telemetryEcc) telemetryEcc.textContent = TELEMETRY_ECC.H;
  uploadLabel.textContent = "上傳圖檔";
  logoUpload.value = "";
  clearLogoBtn.classList.add("hidden");
  setActiveEmojiButton(null);

  renderCompositeQRCode();
  showToast("已恢復外觀預設值");
});

// File upload handler
logoUpload.addEventListener("change", (e) => {
  const file = e.target.files[0];
  if (!file) return;

  if (!file.type.startsWith("image/")) {
    showToast("請選擇有效的圖檔格式", true);
    return;
  }

  const reader = new FileReader();
  reader.onload = (event) => {
    const img = new Image();
    img.onload = () => {
      state.logoType = "image";
      state.logoImg = img;
      state.logoEmoji = null;
      uploadLabel.textContent = file.name.length > 14 ? `${file.name.substring(0, 11)}...` : file.name;
      clearLogoBtn.classList.remove("hidden");
      setActiveEmojiButton(null);
      renderCompositeQRCode();
      showToast("已置入中央圖示");
    };
    img.src = event.target.result;
  };
  reader.readAsDataURL(file);
});

// Emoji preset click handler
emojiBtns.forEach((btn) => {
  btn.addEventListener("click", () => {
    const emoji = btn.getAttribute("data-emoji");
    state.logoType = "emoji";
    state.logoEmoji = emoji;
    state.logoImg = null;
    uploadLabel.textContent = "上傳圖檔";
    logoUpload.value = "";
    clearLogoBtn.classList.remove("hidden");
    setActiveEmojiButton(emoji);
    renderCompositeQRCode();
    showToast(`已套用中心圖示 ${emoji}`);
  });
});

// Clear center logo button
clearLogoBtn.addEventListener("click", () => {
  state.logoType = null;
  state.logoImg = null;
  state.logoEmoji = null;
  logoUpload.value = "";
  uploadLabel.textContent = "上傳圖檔";
  clearLogoBtn.classList.add("hidden");
  setActiveEmojiButton(null);
  renderCompositeQRCode();
  showToast("已移除中心圖示");
});

// Download image handler
function handleDownloadQRCode() {
  if (!state.text.trim()) {
    showToast("請先輸入內容再下載", true);
    return;
  }

  try {
    const link = document.createElement("a");
    link.download = `QRCode_${Date.now()}.png`;
    link.href = finalCanvas.toDataURL("image/png");
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast("QR Code 已成功下載");
  } catch (err) {
    console.error(err);
    showToast("下載失敗，請稍後再試", true);
  }
}

downloadBtn.addEventListener("click", handleDownloadQRCode);
if (headerExportBtn) {
  headerExportBtn.addEventListener("click", handleDownloadQRCode);
}

// Copy image to clipboard
copyBtn.addEventListener("click", () => {
  if (!state.text.trim()) {
    showToast("請先輸入內容再複製", true);
    return;
  }

  if (navigator.clipboard && window.ClipboardItem) {
    finalCanvas.toBlob((blob) => {
      if (!blob) {
        showToast("圖片轉換失敗", true);
        return;
      }
      const item = new ClipboardItem({ "image/png": blob });
      navigator.clipboard
        .write([item])
        .then(() => {
          showToast("QR Code 圖片已複製至剪貼簿！");
        })
        .catch((err) => {
          console.warn("Clipboard API write failed, fallback", err);
          showToast("無法直接複製圖片，建議使用下載按鈕", true);
        });
    }, "image/png");
  } else {
    showToast("您的瀏覽器暫不支援複製圖片，請直接點選下載", true);
  }
});

// =========================================
// Subtle Background Telemetry & Glass Sheen
// =========================================
function initGlassSheenEffect() {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  glassPanels.forEach((panel) => {
    panel.addEventListener("pointermove", (e) => {
      const rect = panel.getBoundingClientRect();
      const x = ((e.clientX - rect.left) / rect.width) * 100;
      const y = ((e.clientY - rect.top) / rect.height) * 100;
      panel.style.setProperty("--mx", `${x.toFixed(1)}%`);
      panel.style.setProperty("--my", `${y.toFixed(1)}%`);
      panel.style.setProperty("--sheen-opacity", "1");
    });

    panel.addEventListener("pointerleave", () => {
      panel.style.setProperty("--sheen-opacity", "0");
    });
  });
}

function initLiveClockTicker() {
  if (!liveClockTick) return;
  const updateClock = () => {
    const now = new Date();
    const hh = String(now.getHours()).padStart(2, "0");
    const mm = String(now.getMinutes()).padStart(2, "0");
    const ss = String(now.getSeconds()).padStart(2, "0");
    liveClockTick.textContent = `${hh}:${mm}:${ss}`;
  };
  updateClock();
  setInterval(updateClock, 1000);
}

function initBackgroundTelemetry() {
  if (!bgTelemetryCanvas) return;
  const ctx = bgTelemetryCanvas.getContext("2d");
  if (!ctx) return;

  const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const GRID = 40;

  const CODE_SNIPPETS = [
    () => `0x${Math.floor(Math.random() * 0xffff).toString(16).toUpperCase().padStart(4, "0")}`,
    () => `XY(${String(Math.floor(Math.random() * 64)).padStart(2, "0")},${String(Math.floor(Math.random() * 36)).padStart(2, "0")})`,
    () => `ECC::${["L", "M", "Q", "H"][Math.floor(Math.random() * 4)]}`,
    () => `SYNC:${(8 + Math.floor(Math.random() * 16))}ms`,
    () => `${(Math.floor(Math.random() * 256)).toString(2).padStart(8, "0")}`,
    () => `NODE[${String(Math.floor(Math.random() * 24)).padStart(2, "0")}]`,
    () => `MTX:${(21 + Math.floor(Math.random() * 5) * 4)}x${(21 + Math.floor(Math.random() * 5) * 4)}`,
    () => `ref("/webLink")`,
    () => `QR.encode(${Math.floor(100 + Math.random() * 899)})`,
    () => `CRC:${Math.floor(Math.random() * 0xffff).toString(16).toUpperCase().padStart(4, "0")}`,
    () => `SCALE:${(0.8 + Math.random() * 0.4).toFixed(2)}`
  ];

  let nodes = [];
  let width = 0;
  let height = 0;
  let rafId = null;

  function makeNode(now) {
    const cols = Math.max(4, Math.floor(width / GRID));
    const rows = Math.max(4, Math.floor(height / GRID));
    const gx = Math.floor(Math.random() * Math.max(1, cols - 2)) + 1;
    const gy = Math.floor(Math.random() * Math.max(1, rows - 2)) + 1;
    const generator = CODE_SNIPPETS[Math.floor(Math.random() * CODE_SNIPPETS.length)];
    return {
      x: gx * GRID + 6,
      y: gy * GRID - 6,
      gx: gx * GRID,
      gy: gy * GRID,
      generator,
      text: generator(),
      isAccent: Math.random() < 0.34,
      hasBracket: Math.random() < 0.45,
      baseAlpha: 0.26 + Math.random() * 0.22,
      phase: Math.random() * Math.PI * 2,
      speed: 0.0009 + Math.random() * 0.0009,
      flashUntil: now + 380,
      nextTick: now + 650 + Math.random() * 1450
    };
  }

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = window.innerWidth;
    height = window.innerHeight;
    bgTelemetryCanvas.width = Math.floor(width * dpr);
    bgTelemetryCanvas.height = Math.floor(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const count = Math.max(22, Math.min(46, Math.floor((width * height) / 36000)));
    const now = performance.now();
    nodes = Array.from({ length: count }, () => makeNode(now));
  }

  function drawFrame(now) {
    ctx.clearRect(0, 0, width, height);
    ctx.font = '500 11px "JetBrains Mono", monospace';
    ctx.textBaseline = "bottom";

    for (let i = 0; i < nodes.length; i++) {
      const n = nodes[i];

      if (!prefersReducedMotion && now >= n.nextTick) {
        if (Math.random() < 0.22) {
          nodes[i] = makeNode(now);
          continue;
        }
        n.text = n.generator();
        n.flashUntil = now + 360;
        n.nextTick = now + 650 + Math.random() * 1450;
      }

      const wave = prefersReducedMotion
        ? 0.9
        : 0.58 + 0.42 * Math.sin(now * n.speed + n.phase);
      const flashBoost = !prefersReducedMotion && now < n.flashUntil
        ? ((n.flashUntil - now) / 360) * 0.26
        : 0;
      const alpha = Math.min(0.75, n.baseAlpha * wave + flashBoost);

      // Crisp crosshair mark at 40px grid intersection
      ctx.strokeStyle = n.isAccent
        ? `rgba(103, 213, 196, ${Math.min(0.68, alpha * 1.08).toFixed(3)})`
        : `rgba(168, 208, 236, ${(alpha * 0.8).toFixed(3)})`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(n.gx - 3.5, n.gy);
      ctx.lineTo(n.gx + 3.5, n.gy);
      ctx.moveTo(n.gx, n.gy - 3.5);
      ctx.lineTo(n.gx, n.gy + 3.5);
      if (n.hasBracket) {
        ctx.moveTo(n.gx, n.gy);
        ctx.lineTo(n.gx + 14, n.gy);
      }
      ctx.stroke();

      // Small ticking telemetry code/number text
      ctx.fillStyle = n.isAccent
        ? `rgba(103, 213, 196, ${Math.min(0.74, alpha * 1.15).toFixed(3)})`
        : `rgba(178, 210, 234, ${alpha.toFixed(3)})`;
      ctx.fillText(n.text, n.x, n.y);
    }

    if (!prefersReducedMotion && !document.hidden) {
      rafId = requestAnimationFrame(drawFrame);
    }
  }

  resize();
  drawFrame(performance.now());

  window.addEventListener("resize", () => {
    resize();
    if (prefersReducedMotion) drawFrame(performance.now());
  });

  document.addEventListener("visibilitychange", () => {
    if (document.hidden && rafId) {
      cancelAnimationFrame(rafId);
      rafId = null;
    } else if (!document.hidden && !prefersReducedMotion && !rafId) {
      rafId = requestAnimationFrame(drawFrame);
    }
  });
}

// =========================================
// CAD Boot Preloader Sequence
// =========================================
function initBootLoader() {
  if (!bootLoader) {
    document.body.classList.remove("bp-loading");
    return;
  }

  let dismissed = false;
  let rafId = null;

  const dismissLoader = () => {
    if (dismissed) return;
    dismissed = true;
    if (rafId) cancelAnimationFrame(rafId);

    if (bootPercent) bootPercent.textContent = "100%";
    if (bootBarFill) bootBarFill.style.width = "100%";
    if (bootStatusText) bootStatusText.textContent = "READY";

    document.body.classList.remove("bp-loading");
    bootLoader.classList.add("is-done");

    setTimeout(() => {
      bootLoader.remove();
    }, 560);
  };

  // Allow instant click to skip
  bootLoader.addEventListener("click", dismissLoader, { once: true });

  // Respect reduced motion preference
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    dismissLoader();
    return;
  }

  const DURATION_MS = 1080;
  const startTime = performance.now();

  const STAGES = [
    { threshold: 0,  label: "INITIALIZING ENGINE" },
    { threshold: 45, label: "SYNCING /WEBLINK" },
    { threshold: 85, label: "READY" }
  ];

  const step = (now) => {
    if (dismissed) return;
    const elapsed = now - startTime;
    const t = Math.min(1, elapsed / DURATION_MS);
    // Smooth architectural cubic ease-out with crisp finish
    const eased = 1 - Math.pow(1 - t, 3);
    const pct = Math.min(100, Math.round(eased * 100));

    if (bootPercent) bootPercent.textContent = `${String(pct).padStart(2, "0")}%`;
    if (bootBarFill) bootBarFill.style.width = `${pct}%`;

    if (bootStatusText) {
      let currentLabel = STAGES[0].label;
      for (let i = 0; i < STAGES.length; i++) {
        if (pct >= STAGES[i].threshold) currentLabel = STAGES[i].label;
      }
      bootStatusText.textContent = currentLabel;
    }

    if (t < 1) {
      rafId = requestAnimationFrame(step);
    } else {
      setTimeout(dismissLoader, 160);
    }
  };

  rafId = requestAnimationFrame(step);
}

// =========================================
// Initialize App
// =========================================
function init() {
  initBootLoader();
  updateSliderTrack(sizeRange);
  updateSliderTrack(marginRange);
  renderCompositeQRCode();
  subscribeWebLinks();
  initGlassSheenEffect();
  initLiveClockTicker();
  initBackgroundTelemetry();
}

if (document.readyState === "loading") {
  window.addEventListener("DOMContentLoaded", init);
} else {
  init();
}
