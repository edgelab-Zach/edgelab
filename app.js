/* ============================================================
   EdgeLab Pullback Allocator
   Position-sizing companion for the EdgeLab indicator.
   ============================================================ */

/* ============================================================
   STATIC DATA — Top 20 S&P 500 by weight (April 2026 snapshot)
   Update quarterly OR replace with /api/top20 fetch (Vercel)
   ============================================================ */
const SP500_TOP20 = [
  { rank:1,  sym:"NVDA", name:"NVIDIA Corporation",        weight:7.0,  defaultATH:185 },
  { rank:2,  sym:"AAPL", name:"Apple Inc.",                weight:6.3,  defaultATH:260 },
  { rank:3,  sym:"MSFT", name:"Microsoft Corporation",     weight:4.6,  defaultATH:475 },
  { rank:4,  sym:"AMZN", name:"Amazon.com Inc.",           weight:3.9,  defaultATH:240 },
  { rank:5,  sym:"GOOGL",name:"Alphabet Inc. (Class A)",   weight:2.5,  defaultATH:387 },
  { rank:6,  sym:"META", name:"Meta Platforms Inc.",       weight:2.4,  defaultATH:740 },
  { rank:7,  sym:"GOOG", name:"Alphabet Inc. (Class C)",   weight:2.1,  defaultATH:390 },
  { rank:8,  sym:"BRK.B",name:"Berkshire Hathaway",        weight:1.8,  defaultATH:485 },
  { rank:9,  sym:"AVGO", name:"Broadcom Inc.",             weight:1.7,  defaultATH:1850 },
  { rank:10, sym:"TSLA", name:"Tesla Inc.",                weight:1.6,  defaultATH:415 },
  { rank:11, sym:"LLY",  name:"Eli Lilly & Co.",           weight:1.4,  defaultATH:970 },
  { rank:12, sym:"JPM",  name:"JPMorgan Chase",            weight:1.3,  defaultATH:265 },
  { rank:13, sym:"WMT",  name:"Walmart Inc.",              weight:1.2,  defaultATH:108 },
  { rank:14, sym:"V",    name:"Visa Inc.",                 weight:1.0,  defaultATH:355 },
  { rank:15, sym:"UNH",  name:"UnitedHealth Group",        weight:1.0,  defaultATH:625 },
  { rank:16, sym:"XOM",  name:"Exxon Mobil",               weight:0.9,  defaultATH:128 },
  { rank:17, sym:"MA",   name:"Mastercard Inc.",           weight:0.9,  defaultATH:580 },
  { rank:18, sym:"COST", name:"Costco Wholesale",          weight:0.9,  defaultATH:1075 },
  { rank:19, sym:"JNJ",  name:"Johnson & Johnson",         weight:0.8,  defaultATH:185 },
  { rank:20, sym:"HD",   name:"The Home Depot",            weight:0.8,  defaultATH:445 },
];

const DEFAULT_ENTRY_TIERS = [
  { drop:10, alloc:10 },
  { drop:15, alloc:15 },
  { drop:20, alloc:20 },
  { drop:30, alloc:25 },
  { drop:40, alloc:30 },
];

/* ============================================================
   STATE  (persisted to localStorage)
   ============================================================ */
const state = {
  totalCapital: 100000,
  slots: [null, null, null, null, null],
  // each slot: { sym, name, ath, entryTiers, filledTiers:[indices already bought] }
  pickerSlot: null,
  tierEditorSlot: null,
};

const STORAGE_KEY = "edgelab_state_v1";

function saveState(){
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({
      totalCapital: state.totalCapital,
      slots: state.slots,
    }));
  } catch(e) { /* localStorage may be disabled — that's fine */ }
}

function loadState(){
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw);
    if (parsed.totalCapital) state.totalCapital = parsed.totalCapital;
    if (Array.isArray(parsed.slots) && parsed.slots.length === 5) state.slots = parsed.slots;
  } catch(e) { /* corrupt state — ignore */ }
}

/* ============================================================
   FORMATTERS
   ============================================================ */
const fmtUSD = n => "$" + (Math.round(n)).toLocaleString("en-US");
const fmtUSDdec = n => "$" + (n).toLocaleString("en-US", {maximumFractionDigits:2, minimumFractionDigits:2});
const fmtNum = n => (n).toLocaleString("en-US", {maximumFractionDigits:2});

document.getElementById("dateLabel").textContent = new Date().toLocaleDateString("en-US",{month:"short",day:"numeric",year:"numeric"});

/* ============================================================
   RENDER: TOP 20 LIST
   ============================================================ */
function renderTickers(){
  const container = document.getElementById("tickers");
  container.innerHTML = SP500_TOP20.map(s => {
    const isSelected = state.slots.some(slot => slot && slot.sym === s.sym);
    return `
      <div class="ticker ${isSelected?'selected':''}" data-sym="${s.sym}">
        <span class="rank">${String(s.rank).padStart(2,'0')}</span>
        <div class="ticker-info">
          <div class="sym">${s.sym}</div>
          <div class="name">${s.name}</div>
        </div>
        <span class="weight">${s.weight.toFixed(1)}%</span>
      </div>
    `;
  }).join("");
  container.querySelectorAll(".ticker").forEach(el => {
    el.addEventListener("click", () => {
      const sym = el.dataset.sym;
      if (state.slots.some(slot => slot && slot.sym === sym)) {
        const idx = state.slots.findIndex(s => s && s.sym === sym);
        state.slots[idx] = null;
        saveAndRender();
      } else {
        const emptyIdx = state.slots.findIndex(s => s === null);
        if (emptyIdx === -1) {
          alert("All 5 slots filled. Remove one first.");
          return;
        }
        addStockToSlot(emptyIdx, sym);
      }
    });
  });
}

function addStockToSlot(slotIdx, sym){
  const stockData = SP500_TOP20.find(s => s.sym === sym);
  if (!stockData) return;
  state.slots[slotIdx] = {
    sym: sym,
    name: stockData.name,
    ath: stockData.defaultATH,
    entryTiers: JSON.parse(JSON.stringify(DEFAULT_ENTRY_TIERS)),
    filledTiers: [],
  };
  saveAndRender();
}

/* ============================================================
   RENDER: CALCULATOR SLOTS
   ============================================================ */
function getPerStockBudget(){
  const filledCount = state.slots.filter(s => s !== null).length;
  if (filledCount === 0) return state.totalCapital / 5;
  return state.totalCapital / filledCount;
}

function renderSlots(){
  const grid = document.getElementById("calcGrid");
  const perStock = getPerStockBudget();
  grid.innerHTML = state.slots.map((slot, idx) => {
    if (!slot) {
      return `<div class="slot empty" data-slot="${idx}">
        <div class="slot-empty-text">
          <span class="plus">+</span>
          <div>Add stock to slot ${idx+1}</div>
        </div>
      </div>`;
    }

    const ath = slot.ath;
    const sortedTiers = [...slot.entryTiers].sort((a,b) => a.drop - b.drop);
    const maxAlloc = Math.max(...sortedTiers.map(t => t.alloc));
    const filledSet = new Set(slot.filledTiers || []);

    // Find next unfilled tier
    let nextTierIdx = -1;
    for (let i=0; i<sortedTiers.length; i++){
      if (!filledSet.has(i)) { nextTierIdx = i; break; }
    }

    // ---- NEXT ALERT BANNER ----
    let nextAlertHTML;
    if (nextTierIdx === -1) {
      nextAlertHTML = `
        <div class="next-alert complete">
          <div class="next-alert-label"><span class="pulse-dot"></span>ALL TIERS DEPLOYED</div>
          <div class="next-alert-amount">Position fully built</div>
          <div class="next-alert-detail">Wait for indicator's sell alerts to take profit.</div>
        </div>
      `;
    } else {
      const t = sortedTiers[nextTierIdx];
      const dropPrice = ath * (1 - t.drop/100);
      const dollarAmt = perStock * (t.alloc/100);
      const shares = dollarAmt / dropPrice;
      nextAlertHTML = `
        <div class="next-alert">
          <div class="next-alert-label"><span class="pulse-dot"></span>NEXT ALERT · L${nextTierIdx+1} · −${t.drop}%</div>
          <div class="next-alert-amount">
            ${fmtUSD(dollarAmt)}
            <span class="shares">≈ ${fmtNum(shares)} sh @ $${fmtNum(dropPrice)}</span>
          </div>
          <div class="next-alert-detail">When EdgeLab fires the L${nextTierIdx+1} buy signal, deploy this much.</div>
        </div>
      `;
    }

    // ---- TIER LADDER ----
    const tierRows = sortedTiers.map((t, i) => {
      const dropPrice = ath * (1 - t.drop/100);
      const dollarAmt = perStock * (t.alloc/100);
      const shares = dollarAmt / dropPrice;
      const barWidth = (t.alloc / maxAlloc) * 100;
      const isFilled = filledSet.has(i);
      const isNext = i === nextTierIdx;

      const checkSvg = `<svg width="11" height="11" viewBox="0 0 11 11" fill="none"><path d="M2 5.5L4.5 8L9 3" stroke="#0a0a0a" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

      return `
        <div class="tier-row ${isFilled?'filled':''} ${isNext?'next':''}" data-slot="${idx}" data-tier="${i}">
          <div class="tier-check">${checkSvg}</div>
          <div class="tier-label">
            <span class="lvl">L${i+1}</span>
            <span class="drop">−${t.drop}%</span>
            <span style="color:var(--ink-faint)">@ $${fmtNum(dropPrice)}</span>
          </div>
          <div class="tier-mid">
            <span class="tier-bar"><span class="tier-bar-fill" style="width:${barWidth}%"></span></span>
            <span>${t.alloc}%</span>
          </div>
          <div class="tier-amt">
            <div class="tier-amt-main">${fmtUSD(dollarAmt)}</div>
            <span class="tier-amt-sub">${fmtNum(shares)} sh</span>
          </div>
        </div>
      `;
    }).join("");

    // ---- SUMMARY ----
    const totalDeployed = sortedTiers.reduce((sum, t, i) => {
      if (filledSet.has(i)) return sum + perStock * (t.alloc/100);
      return sum;
    }, 0);
    const totalEntry = sortedTiers.reduce((sum,t) => sum + t.alloc, 0);
    const maxDeploy = perStock * (totalEntry/100);
    const stockData = SP500_TOP20.find(s => s.sym === slot.sym);

    return `
      <div class="slot" data-slot="${idx}">
        <div class="slot-head">
          <div>
            <div class="slot-stock-pick" data-pick="${idx}">
              <span class="slot-sym">${slot.sym}</span>
              <span style="color:var(--ink-faint);font-size:13px">▾</span>
            </div>
            <div class="slot-meta">${stockData?.name || ""} · ${stockData?.weight.toFixed(1)}% weight</div>
          </div>
          <button class="slot-close" data-remove="${idx}" title="Remove from slot">×</button>
        </div>

        ${nextAlertHTML}

        <div class="ath-field">
          <label>All-Time High (from your indicator)</label>
          <div class="ath-input-wrap">
            <span class="prefix">$</span>
            <input type="number" step="0.01" value="${slot.ath}" data-ath="${idx}" />
          </div>
        </div>

        <div class="tiers">
          <div class="tiers-head">
            <span class="tiers-title">Entry Ladder · click to mark filled</span>
            <button class="tier-edit-btn" data-edit-tiers="${idx}">customize</button>
          </div>
          ${tierRows}
        </div>

        <div class="slot-summary">
          <div class="summary-cell">
            <div class="lbl">Deployed</div>
            <div class="val">${fmtUSD(totalDeployed)}</div>
          </div>
          <div class="summary-cell">
            <div class="lbl">Max if Fully Filled</div>
            <div class="val edge">${fmtUSD(maxDeploy)}</div>
          </div>
        </div>

        ${slot.filledTiers && slot.filledTiers.length > 0 ?
          `<button class="reset-btn" data-reset-fills="${idx}">Reset filled tiers</button>` : ""}
      </div>
    `;
  }).join("");

  // ---- BIND EVENTS ----
  grid.querySelectorAll(".slot.empty").forEach(el => {
    el.addEventListener("click", () => openPicker(parseInt(el.dataset.slot)));
  });
  grid.querySelectorAll("[data-pick]").forEach(el => {
    el.addEventListener("click", () => openPicker(parseInt(el.dataset.pick)));
  });
  grid.querySelectorAll("[data-remove]").forEach(el => {
    el.addEventListener("click", e => {
      e.stopPropagation();
      const i = parseInt(el.dataset.remove);
      state.slots[i] = null;
      saveAndRender();
    });
  });
  grid.querySelectorAll("[data-ath]").forEach(el => {
    el.addEventListener("input", e => {
      const i = parseInt(el.dataset.ath);
      state.slots[i].ath = parseFloat(el.value) || 0;
      saveState();
      renderSlots();
    });
  });
  grid.querySelectorAll("[data-edit-tiers]").forEach(el => {
    el.addEventListener("click", () => openTierEditor(parseInt(el.dataset.editTiers)));
  });
  grid.querySelectorAll(".tier-row").forEach(el => {
    el.addEventListener("click", () => {
      const slotIdx = parseInt(el.dataset.slot);
      const tierIdx = parseInt(el.dataset.tier);
      const slot = state.slots[slotIdx];
      const filled = slot.filledTiers || [];
      if (filled.includes(tierIdx)) {
        slot.filledTiers = filled.filter(i => i !== tierIdx);
      } else {
        slot.filledTiers = [...filled, tierIdx];
      }
      saveAndRender();
    });
  });
  grid.querySelectorAll("[data-reset-fills]").forEach(el => {
    el.addEventListener("click", () => {
      const i = parseInt(el.dataset.resetFills);
      state.slots[i].filledTiers = [];
      saveAndRender();
    });
  });
}

/* ============================================================
   RENDER: CAPITAL BAR
   ============================================================ */
function renderCapitalBar(){
  const filled = state.slots.filter(s => s !== null).length;
  const perStock = getPerStockBudget();
  document.getElementById("slotsFilled").textContent = `${filled} / 5`;
  document.getElementById("perStock").textContent = fmtUSD(perStock);

  let totalDeployed = 0;
  state.slots.forEach(slot => {
    if (slot && slot.filledTiers) {
      const sortedTiers = [...slot.entryTiers].sort((a,b) => a.drop - b.drop);
      slot.filledTiers.forEach(idx => {
        if (sortedTiers[idx]) {
          totalDeployed += perStock * (sortedTiers[idx].alloc / 100);
        }
      });
    }
  });
  document.getElementById("totalAllocated").textContent = fmtUSD(totalDeployed);
  document.getElementById("cashReserve").textContent = fmtUSD(state.totalCapital - totalDeployed);
}

/* ============================================================
   PICKER MODAL
   ============================================================ */
function openPicker(slotIdx){
  state.pickerSlot = slotIdx;
  document.getElementById("pickerModal").classList.add("show");
  document.getElementById("modalSearch").value = "";
  renderModalList("");
  setTimeout(() => document.getElementById("modalSearch").focus(), 50);
}
function closePicker(){
  document.getElementById("pickerModal").classList.remove("show");
  state.pickerSlot = null;
}
function renderModalList(filter){
  const list = document.getElementById("modalList");
  const f = filter.toLowerCase();
  const items = SP500_TOP20.filter(s => s.sym.toLowerCase().includes(f) || s.name.toLowerCase().includes(f));
  list.innerHTML = items.map(s => {
    const used = state.slots.some((slot,i) => slot && slot.sym === s.sym && i !== state.pickerSlot);
    return `<div class="modal-item ${used?'disabled':''}" data-sym="${s.sym}">
      <div class="rk">${String(s.rank).padStart(2,'0')}</div>
      <div class="sm">${s.sym}</div>
      <div class="nm">${s.name}</div>
      <div class="wt">${s.weight.toFixed(1)}%</div>
    </div>`;
  }).join("");
  list.querySelectorAll(".modal-item:not(.disabled)").forEach(el => {
    el.addEventListener("click", () => {
      addStockToSlot(state.pickerSlot, el.dataset.sym);
      closePicker();
    });
  });
}
document.getElementById("modalClose").addEventListener("click", closePicker);
document.getElementById("pickerModal").addEventListener("click", e => {
  if (e.target.id === "pickerModal") closePicker();
});
document.getElementById("modalSearch").addEventListener("input", e => renderModalList(e.target.value));

/* ============================================================
   TIER EDITOR
   ============================================================ */
function openTierEditor(slotIdx){
  state.tierEditorSlot = slotIdx;
  const slot = state.slots[slotIdx];
  document.getElementById("tierEditorTitle").textContent = `Customize ${slot.sym} Tiers`;
  document.getElementById("tierEditorSub").textContent = `${slot.name} · per-stock budget ${fmtUSD(getPerStockBudget())}`;
  renderTierEditor();
  document.getElementById("tierEditor").classList.add("show");
}
function closeTierEditor(){
  document.getElementById("tierEditor").classList.remove("show");
  state.tierEditorSlot = null;
}
function renderTierEditor(){
  const slot = state.slots[state.tierEditorSlot];
  const entryRows = document.getElementById("entryTierRows");
  entryRows.innerHTML = slot.entryTiers.map((t,i) => `
    <div class="tier-editor-row">
      <input type="number" class="small-input" value="${t.drop}" data-entry-drop="${i}" placeholder="Drop %" />
      <input type="number" class="small-input" value="${t.alloc}" data-entry-alloc="${i}" placeholder="Alloc %" />
      <button class="del-tier" data-del-entry="${i}">×</button>
    </div>
  `).join("");

  const entrySum = slot.entryTiers.reduce((s,t) => s + (parseFloat(t.alloc)||0), 0);
  document.getElementById("entrySum").textContent =
    entrySum > 100 ? `⚠ Total alloc ${entrySum}% exceeds 100% — over-allocates capital` :
    entrySum < 100 ? `Total alloc ${entrySum}% — ${100-entrySum}% will stay as cash reserve` :
    `Total alloc ${entrySum}% — fully deployed at max drawdown`;

  entryRows.querySelectorAll("[data-entry-drop]").forEach(el => {
    el.addEventListener("input", e => {
      slot.entryTiers[parseInt(el.dataset.entryDrop)].drop = parseFloat(el.value)||0;
      renderTierEditor();
    });
  });
  entryRows.querySelectorAll("[data-entry-alloc]").forEach(el => {
    el.addEventListener("input", e => {
      slot.entryTiers[parseInt(el.dataset.entryAlloc)].alloc = parseFloat(el.value)||0;
      renderTierEditor();
    });
  });
  entryRows.querySelectorAll("[data-del-entry]").forEach(el => {
    el.addEventListener("click", () => {
      slot.entryTiers.splice(parseInt(el.dataset.delEntry), 1);
      renderTierEditor();
    });
  });
}
document.getElementById("addEntryTier").addEventListener("click", () => {
  const slot = state.slots[state.tierEditorSlot];
  slot.entryTiers.push({ drop:50, alloc:10 });
  renderTierEditor();
});
document.getElementById("resetTiers").addEventListener("click", () => {
  const slot = state.slots[state.tierEditorSlot];
  slot.entryTiers = JSON.parse(JSON.stringify(DEFAULT_ENTRY_TIERS));
  slot.filledTiers = [];
  renderTierEditor();
});
document.getElementById("saveTiers").addEventListener("click", () => {
  const slot = state.slots[state.tierEditorSlot];
  slot.entryTiers.sort((a,b) => a.drop - b.drop);
  // If filledTiers references indices that no longer exist, prune them
  if (slot.filledTiers) {
    slot.filledTiers = slot.filledTiers.filter(i => i < slot.entryTiers.length);
  }
  closeTierEditor();
  saveAndRender();
});
document.getElementById("tierEditorClose").addEventListener("click", closeTierEditor);
document.getElementById("tierEditor").addEventListener("click", e => {
  if (e.target.id === "tierEditor") closeTierEditor();
});

/* ============================================================
   CAPITAL INPUT
   ============================================================ */
const capInput = document.getElementById("totalCapital");
capInput.addEventListener("input", e => {
  let raw = e.target.value.replace(/[^0-9.]/g, "");
  const num = parseFloat(raw) || 0;
  state.totalCapital = num;
  e.target.value = num.toLocaleString("en-US");
  setTimeout(() => e.target.setSelectionRange(e.target.value.length, e.target.value.length), 0);
  saveState();
  renderSlots();
  renderCapitalBar();
});

/* ============================================================
   MASTER RENDER
   ============================================================ */
function saveAndRender(){
  saveState();
  renderAll();
}
function renderAll(){
  renderTickers();
  renderSlots();
  renderCapitalBar();
}

/* ============================================================
   INIT
   ============================================================ */
loadState();

// If first visit (no saved state), pre-fill 3 demo slots
if (state.slots.every(s => s === null)) {
  addStockToSlot(0, "NVDA");
  addStockToSlot(1, "AAPL");
  addStockToSlot(2, "GOOGL");
} else {
  // Rehydrate UI from saved state
  document.getElementById("totalCapital").value = state.totalCapital.toLocaleString("en-US");
  renderAll();
}
