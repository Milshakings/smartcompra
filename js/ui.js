(function () {
  window.AppModules = window.AppModules || {};
  const { store, finance, inventory } = window.AppModules;
  const geoReceipt = window.AppModules.geoReceipt || null;
  const calendarMod = window.AppModules.calendar || null;
  const fmtCLP = (store && store.fmtCLP) || ((n) => '$' + Number(n || 0).toLocaleString('es-CL'));

  const GMAPS_KEY_STORAGE = 'smartfinanzas_gmaps_key';
  const PURCHASE_DRAFT_KEY = 'smartfinanzas_purchase_draft_v1';
  const now = new Date();

  let currentCart = [];
  let currentReceipt = null;
  let currentGeo = null;
  let activeTab = 'cuentas';
  let activeTxMode = 'GASTO_RAPIDO';
  let editingAccountId = null;
  let editingProductId = null;
  let calYear = now.getFullYear();
  let calMonth = now.getMonth();
  let selectedDate = calendarMod ? calendarMod.getTodayISO() : now.toISOString().split('T')[0];

  function $(id) {
    return document.getElementById(id);
  }

  function on(id, evt, fn) {
    const el = $(id);
    if (el) el.addEventListener(evt, fn);
  }

  function showNotice(msg, isError) {
    let banner = $('app-notice-banner');
    if (!banner) {
      banner = document.createElement('div');
      banner.id = 'app-notice-banner';
      banner.className = 'fixed top-16 inset-x-0 mx-auto max-w-md px-3.5 z-50 pointer-events-none';
      document.body.appendChild(banner);
    }
    const tone = isError
      ? 'bg-rose-900 text-white border-rose-700'
      : 'bg-slate-900 text-white border-slate-700';
    banner.innerHTML = `<div class="rounded-xl border px-3 py-2 text-xs font-semibold shadow-lg ${tone}">${msg}</div>`;
    clearTimeout(window.__noticeTimer);
    window.__noticeTimer = setTimeout(() => {
      if (banner) banner.innerHTML = '';
    }, 2600);
  }

  function savePurchaseDraft() {
    try {
      const draft = {
        activeTab,
        activeTxMode,
        accountId: $('shop-account')?.value || '',
        storeName: $('shop-store')?.value || '',
        date: $('shop-date')?.value || selectedDate,
        season: $('shop-season')?.value || 'COMUN',
        subtotal: $('shop-subtotal')?.value || '',
        discount: $('shop-discount')?.value || '0',
        itemMode: $('item-mode')?.value || 'CONSUMO_RECURRENTE',
        itemName: $('item-name')?.value || '',
        itemQty: $('item-qty')?.value || '1',
        itemPrice: $('item-price')?.value || '',
        itemContent: $('item-content')?.value || '1000',
        itemUnit: $('item-unit')?.value || 'g',
        quickAmount: $('quick-exp-amount')?.value || '',
        quickNote: $('quick-exp-note')?.value || '',
        cart: currentCart,
        geo: currentGeo,
        receipt: currentReceipt
      };
      localStorage.setItem(PURCHASE_DRAFT_KEY, JSON.stringify(draft));
    } catch (_) {}
  }

  function clearPurchaseDraft() {
    try {
      localStorage.removeItem(PURCHASE_DRAFT_KEY);
    } catch (_) {}
  }

  function restorePurchaseDraft() {
    try {
      const raw = localStorage.getItem(PURCHASE_DRAFT_KEY);
      if (!raw) return;
      const d = JSON.parse(raw);
      if (!d) return;

      if (Array.isArray(d.cart)) currentCart = d.cart;
      if (d.geo) currentGeo = d.geo;
      if (d.receipt) currentReceipt = d.receipt;

      if (d.accountId && $('shop-account')) {
        const sel = $('shop-account');
        if (Array.from(sel.options).some((o) => o.value === d.accountId)) sel.value = d.accountId;
      }
      if (d.storeName && $('shop-store')) $('shop-store').value = d.storeName;
      if (d.date && $('shop-date')) $('shop-date').value = d.date;
      if (d.season && $('shop-season')) $('shop-season').value = d.season;
      if (d.subtotal !== undefined && $('shop-subtotal')) $('shop-subtotal').value = d.subtotal;
      if (d.discount !== undefined && $('shop-discount')) $('shop-discount').value = d.discount;

      if (d.itemMode && $('item-mode')) $('item-mode').value = d.itemMode;
      if (d.itemName && $('item-name')) $('item-name').value = d.itemName;
      if (d.itemQty && $('item-qty')) $('item-qty').value = d.itemQty;
      if (d.itemPrice && $('item-price')) $('item-price').value = d.itemPrice;
      if (d.itemContent && $('item-content')) $('item-content').value = d.itemContent;
      if (d.itemUnit && $('item-unit')) $('item-unit').value = d.itemUnit;

      if (d.quickAmount && $('quick-exp-amount')) $('quick-exp-amount').value = d.quickAmount;
      if (d.quickNote && $('quick-exp-note')) $('quick-exp-note').value = d.quickNote;

      if (currentGeo && currentGeo.address && $('shop-geo-label')) {
        const geoEl = $('shop-geo-label');
        geoEl.textContent = `📍 ${currentGeo.address}`;
        geoEl.classList.remove('hidden');
      }
      if (currentReceipt) {
        const msg = `📎 ${currentReceipt.name || 'Boleta adjunta'}`;
        if ($('receipt-file-status')) $('receipt-file-status').textContent = msg;
        if ($('quick-receipt-status')) $('quick-receipt-status').textContent = msg;
      }

      if (d.activeTab) activeTab = d.activeTab;
      if (d.activeTxMode) activeTxMode = d.activeTxMode;
    } catch (_) {}
  }

  function ensurePantryGuideStyles() {
    if ($('pantry-guide-styles')) return;
    const style = document.createElement('style');
    style.id = 'pantry-guide-styles';
    style.textContent = `
      @keyframes pantryBarReveal {
        0% { opacity: 0; transform: translateY(6px) scaleX(0.92); }
        100% { opacity: 1; transform: translateY(0) scaleX(1); }
      }
      .pantry-reveal-card {
        transform-origin: left center;
        animation: pantryBarReveal 0.42s cubic-bezier(0.22, 1, 0.36, 1) both;
      }
      @media (prefers-reduced-motion: reduce) {
        .pantry-reveal-card { animation: none; }
      }
    `;
    document.head.appendChild(style);
  }

  function renderPantryGuideAndChart(recurrents) {
    ensurePantryGuideStyles();
    const pantrySec = $('view-despensa');
    if (!pantrySec) return;

    let box = $('pantry-guide-chart-card');
    if (!box) {
      box = document.createElement('div');
      box.id = 'pantry-guide-chart-card';
      box.className = 'bg-white rounded-2xl p-3.5 border border-slate-200 card-shadow space-y-3';
      pantrySec.prepend(box);
    }

    const total = recurrents.length;
    const critical = recurrents.filter((p) => Number(p.stockCurrent || 0) <= Number(p.stockMin || 0)).length;
    const medium = recurrents.filter((p) => {
      const cur = Number(p.stockCurrent || 0);
      const min = Number(p.stockMin || 0);
      const net = Math.max(1, Number(p.netContent || 1));
      return cur > min && (cur / net) <= 0.5;
    }).length;
    const healthy = Math.max(0, total - critical - medium);

    let guideEmoji = '🧑‍🍳';
    let guideTitle = 'Despensa bajo control';
    let guideMsg = 'Todo está en rangos sanos. Solo anota tus gastos y usa el pop-up al guardar.';
    let guideBadgeCls = 'bg-emerald-100 text-emerald-900 border-emerald-300';

    if (total === 0) {
      guideEmoji = '🧭';
      guideTitle = 'Empecemos tu mapa';
      guideMsg = 'Guarda un gasto con el pop-up o añade un producto para ver el gráfico vivo.';
      guideBadgeCls = 'bg-sky-100 text-sky-900 border-sky-300';
    } else if (critical > 0) {
      guideEmoji = '🚨';
      guideTitle = `Atención: ${critical} por reponer`;
      guideMsg = 'Prioriza los ítems en rojo/ámbar en tu próxima compra; el resto puede esperar.';
      guideBadgeCls = 'bg-rose-100 text-rose-900 border-rose-300';
    } else if (medium > 0) {
      guideEmoji = '⚡';
      guideTitle = `${medium} a mitad de camino`;
      guideMsg = 'Buen margen todavía. No hace falta correr al supermercado hoy.';
      guideBadgeCls = 'bg-amber-100 text-amber-900 border-amber-300';
    }

    const pctHealthy = total ? Math.round((healthy / total) * 100) : 0;
    const pctMedium = total ? Math.round((medium / total) * 100) : 0;
    const pctCritical = total ? Math.max(0, 100 - pctHealthy - pctMedium) : 0;

    const topBars = recurrents.slice(0, 5).map((p, idx) => {
      const net = Math.max(1, Number(p.netContent || 1));
      const pct = Math.min(100, Math.max(6, Math.round((Number(p.stockCurrent || 0) / net) * 100)));
      const isCrit = Number(p.stockCurrent || 0) <= Number(p.stockMin || 0);
      const barGrad = isCrit
        ? 'from-rose-500 to-orange-400'
        : (pct <= 50 ? 'from-amber-400 to-yellow-300' : 'from-emerald-500 to-teal-400');

      return `
        <div class="pantry-reveal-card space-y-1" style="animation-delay: ${idx * 75}ms;">
          <div class="flex justify-between text-[11px] font-bold">
            <span class="text-slate-800 truncate pr-2">${p.name}</span>
            <span class="${isCrit ? 'text-rose-600' : 'text-slate-600'} shrink-0">${pct}%</span>
          </div>
          <div class="w-full h-2.5 rounded-full bg-slate-100 overflow-hidden">
            <div class="h-full rounded-full bg-gradient-to-r ${barGrad} transition-all duration-500" style="width: ${pct}%"></div>
          </div>
        </div>
      `;
    }).join('');

    box.innerHTML = `
      <div class="flex items-start gap-3 pantry-reveal-card" style="animation-delay: 0ms;">
        <div class="w-12 h-12 rounded-2xl border ${guideBadgeCls} flex items-center justify-center text-2xl shrink-0 shadow-sm">
          ${guideEmoji}
        </div>
        <div class="min-w-0 flex-1">
          <div class="flex items-center justify-between gap-2">
            <h3 class="text-xs font-extrabold uppercase tracking-wider text-slate-900 truncate">${guideTitle}</h3>
            <span class="text-[10px] font-bold px-2 py-0.5 rounded-full ${guideBadgeCls} shrink-0">${total} ítems</span>
          </div>
          <p class="text-[11px] text-slate-600 mt-0.5 leading-snug">${guideMsg}</p>
        </div>
      </div>

      <div class="space-y-1.5 pantry-reveal-card" style="animation-delay: 70ms;">
        <div class="flex justify-between text-[10px] font-bold text-slate-500">
          <span>🟢 Sano ${pctHealthy}%</span>
          <span>🟡 Medio ${pctMedium}%</span>
          <span>🔴 Reponer ${pctCritical}%</span>
        </div>
        <div class="w-full h-3 rounded-full bg-slate-100 overflow-hidden flex">
          <div class="bg-emerald-500 h-full transition-all duration-500" style="width: ${pctHealthy}%"></div>
          <div class="bg-amber-400 h-full transition-all duration-500" style="width: ${pctMedium}%"></div>
          <div class="bg-rose-500 h-full transition-all duration-500" style="width: ${pctCritical}%"></div>
        </div>
      </div>

      <div class="space-y-2 pt-1 border-t border-slate-100">
        <div class="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">Cobertura visual (top 5)</div>
        ${topBars || '<div class="text-xs text-slate-400">Sin datos todavía.</div>'}
      </div>
    `;
  }

  function ensurePantryPopupModal() {
    if ($('modal-pantry-popup')) return;
    const div = document.createElement('div');
    div.innerHTML = `
      <div id="modal-pantry-popup" class="hidden fixed inset-0 z-50 bg-slate-900/60 flex items-end sm:items-center justify-center p-3">
        <div class="bg-white rounded-2xl w-full max-w-md p-4 space-y-3 shadow-2xl border border-slate-200">
          <div class="flex items-start justify-between gap-2">
            <div>
              <h3 class="text-sm font-extrabold text-slate-900">✅ Anotado</h3>
              <p id="pantry-popup-subtitle" class="text-xs text-slate-600 mt-0.5">¿Algo de esta compra va a tu despensa?</p>
            </div>
            <button type="button" id="btn-close-pantry-popup" class="text-xs font-bold text-slate-500 bg-slate-100 px-2.5 py-1 rounded-lg">Saltar</button>
          </div>

          <div class="space-y-1.5">
            <div class="text-[11px] font-bold uppercase tracking-wider text-slate-400">Toca para reponer (+1)</div>
            <div id="pantry-popup-chips" class="flex flex-wrap gap-1.5"></div>
          </div>

          <div class="flex gap-1.5 pt-1">
            <input type="text" id="pantry-popup-new-item" placeholder="Otro producto (ej. Pan, Café)" class="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-xs bg-white" />
            <button type="button" id="btn-pantry-popup-add-new" class="px-3 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold shrink-0">+ Añadir</button>
          </div>

          <button type="button" id="btn-pantry-popup-done" class="w-full py-2.5 btn-accent rounded-xl text-xs font-extrabold">
            Listo
          </button>
        </div>
      </div>
    `;
    document.body.appendChild(div);
  }

  function renderPantryPopupChips() {
    const box = $('pantry-popup-chips');
    if (!box || !store) return;
    const products = (store.getState().products || []).filter((p) => p.mode === 'CONSUMO_RECURRENTE');
    if (!products.length) {
      box.innerHTML = `<span class="text-xs text-slate-400">Aún no tienes ítems en despensa. Escribe uno abajo.</span>`;
      return;
    }
    box.innerHTML = products.slice(0, 12).map((p) => {
      const isLow = p.stockCurrent <= p.stockMin;
      const cls = isLow
        ? 'bg-amber-50 border-amber-300 text-amber-900'
        : 'bg-slate-50 border-slate-200 text-slate-800';
      return `
        <button type="button" data-popup-restock="${p.id}" class="px-2.5 py-1.5 rounded-xl border text-xs font-bold ${cls}">
          + ${p.name}
        </button>
      `;
    }).join('');
  }

  function openPantryPopup(summaryText) {
    ensurePantryPopupModal();
    if ($('pantry-popup-subtitle')) {
      $('pantry-popup-subtitle').textContent = summaryText
        ? `${summaryText} ¿Algo va a despensa?`
        : '¿Algo de esta compra va a tu despensa?';
    }
    if ($('pantry-popup-new-item')) $('pantry-popup-new-item').value = '';
    renderPantryPopupChips();
    toggleModal('modal-pantry-popup', true);
  }

  function quickRestockOrCreate(prodId, newName) {
    if (!store) return;
    const st = store.getState();
    if (prodId) {
      const prod = (st.products || []).find((p) => p.id === prodId);
      if (!prod) return;
      const step = prod.unit === 'un' ? 1 : Math.max(100, Math.round((prod.netContent || 1000) * 0.5));
      prod.stockCurrent = Number(prod.stockCurrent || 0) + step;
      if (prod.stockCurrent > prod.netContent) prod.netContent = prod.stockCurrent;
      store.commit();
      showNotice(`+ ${prod.name} actualizado en despensa.`);
      renderPantryPopupChips();
      return;
    }

    const cleanName = (newName || '').trim();
    if (!cleanName) return;
    let existing = (st.products || []).find(
      (p) => p.mode === 'CONSUMO_RECURRENTE' && p.name.toLowerCase() === cleanName.toLowerCase()
    );
    if (existing) {
      existing.stockCurrent = Number(existing.stockCurrent || 0) + 1;
      if (existing.stockCurrent > existing.netContent) existing.netContent = existing.stockCurrent;
    } else {
      st.products.push({
        id: 'prod_' + Date.now(),
        name: cleanName,
        mode: 'CONSUMO_RECURRENTE',
        unit: 'un',
        netContent: 1,
        stockCurrent: 1,
        stockMin: 1,
        dailyRate: 1,
        monthlyPurchases: 1,
        priceHistory: [],
        consumptionLog: []
      });
    }
    store.commit();
    if ($('pantry-popup-new-item')) $('pantry-popup-new-item').value = '';
    showNotice(`"${cleanName}" agregado a despensa.`);
    renderPantryPopupChips();
  }

  function ensureQuickReceiptInFastExpense() {
    const form = $('form-GASTO_RAPIDO');
    if (!form || $('quick-receipt-box')) return;
    const saveBtn = $('btn-save-expense');
    const box = document.createElement('div');
    box.id = 'quick-receipt-box';
    box.className = 'space-y-1';
    box.innerHTML = `
      <label class="block text-xs font-semibold text-slate-600">Foto de Boleta (opcional)</label>
      <div class="flex gap-2">
        <label class="flex-1 py-2 px-2.5 rounded-xl bg-slate-50 border border-slate-300 text-xs font-bold text-slate-700 text-center cursor-pointer">
          📷 Sacar Foto
          <input type="file" id="quick-receipt-camera" accept="image/*" capture="environment" class="hidden" />
        </label>
        <label class="flex-1 py-2 px-2.5 rounded-xl bg-slate-50 border border-slate-300 text-xs font-bold text-slate-700 text-center cursor-pointer">
          📎 Subir Archivo
          <input type="file" id="quick-receipt-file" accept="image/*,.pdf" class="hidden" />
        </label>
      </div>
      <div id="quick-receipt-status" class="text-[11px] text-emerald-700 font-semibold"></div>
    `;
    if (saveBtn && saveBtn.parentElement === form) {
      form.insertBefore(box, saveBtn);
    } else {
      form.appendChild(box);
    }
  }

  function ensureQuantityAndDateInRegister() {
    const purchaseForm = $('form-COMPRA_DETALLADA');
    if (purchaseForm && !$('shop-date')) {
      const storeInput = $('shop-store');
      const anchor = storeInput?.parentElement?.parentElement || purchaseForm;
      const dateWrap = document.createElement('div');
      dateWrap.innerHTML = `
        <label class="block text-xs font-semibold text-slate-600 mb-1">Fecha de Compra</label>
        <input type="date" id="shop-date" value="${selectedDate}" class="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs bg-white" />
      `;
      anchor.appendChild(dateWrap);
    }

    const priceInput = $('item-price');
    if (priceInput && !$('item-qty')) {
      const grid = priceInput.closest('.grid');
      if (grid) {
        grid.className = 'grid grid-cols-2 gap-2';
        const qtyWrap = document.createElement('div');
        qtyWrap.innerHTML = `
          <label class="block text-[11px] font-semibold text-slate-600 mb-1">Cantidad (un/cajas)</label>
          <input type="number" id="item-qty" value="1" min="1" step="1" class="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs bg-white" />
        `;
        grid.insertBefore(qtyWrap, priceInput.parentElement);

        const contentLabel = document.querySelector('#field-net-content label');
        if (contentLabel) contentLabel.textContent = 'Contenido c/u';
      }
    }

    [
      { formId: 'form-GASTO_RAPIDO', inputId: 'quick-exp-date', btnId: 'btn-save-expense' },
      { formId: 'form-INGRESO', inputId: 'inc-date', btnId: 'btn-save-income' },
      { formId: 'form-TRANSFERENCIA', inputId: 'trf-date', btnId: 'btn-execute-transfer' }
    ].forEach(({ formId, inputId, btnId }) => {
      const form = $(formId);
      if (form && !$(inputId)) {
        const wrap = document.createElement('div');
        wrap.innerHTML = `
          <label class="block text-xs font-semibold text-slate-600 mb-1">Fecha del Movimiento</label>
          <input type="date" id="${inputId}" value="${selectedDate}" class="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs bg-white" />
        `;
        const saveBtn = $(btnId);
        if (saveBtn && saveBtn.parentElement === form) {
          form.insertBefore(wrap, saveBtn);
        } else {
          form.appendChild(wrap);
        }
      }
    });
  }

  function syncRegisterDates(isoDate) {
    ['shop-date', 'quick-exp-date', 'inc-date', 'trf-date'].forEach((id) => {
      const el = $(id);
      if (el) el.value = isoDate;
    });
    savePurchaseDraft();
  }

  function ensureCalendarTabAndSection() {
    const navGrid = document.querySelector('nav .grid');
    if (navGrid && !$('nav-calendario')) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.setAttribute('data-tab', 'calendario');
      btn.id = 'nav-calendario';
      btn.className = 'tab-inactive flex flex-col items-center justify-center gap-0.5';
      btn.innerHTML = `<span class="text-base leading-none">📅</span><span>Calendario</span>`;
      const cloudNav = $('nav-cloud');
      navGrid.insertBefore(btn, cloudNav || null);
      const count = navGrid.children.length;
      navGrid.className = `grid grid-cols-${Math.min(Math.max(count, 1), 6)} text-center text-[10px] py-1`;
    }

    const main = document.querySelector('main');
    if (main && !$('view-calendario')) {
      const sec = document.createElement('section');
      sec.id = 'view-calendario';
      sec.className = 'hidden space-y-3.5';
      sec.innerHTML = `
        <div class="bg-white rounded-2xl p-3.5 border border-slate-200 card-shadow space-y-3">
          <div class="flex items-center justify-between">
            <button type="button" id="btn-cal-prev" class="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-800 text-xs font-bold">◀</button>
            <h3 id="cal-month-title" class="text-xs font-extrabold uppercase tracking-wider text-slate-800"></h3>
            <button type="button" id="btn-cal-next" class="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-800 text-xs font-bold">▶</button>
          </div>
          <div class="grid grid-cols-7 gap-1 text-center text-[10px] font-bold text-slate-400">
            <div>L</div><div>M</div><div>X</div><div>J</div><div>V</div><div>S</div><div>D</div>
          </div>
          <div id="cal-days-grid" class="grid grid-cols-7 gap-1 text-center"></div>
        </div>

        <div class="bg-white rounded-2xl p-3.5 border border-slate-200 card-shadow space-y-3">
          <div class="flex items-center justify-between border-b border-slate-100 pb-2">
            <div>
              <h3 class="text-xs font-extrabold uppercase tracking-wider text-slate-700">Movimientos del Día</h3>
              <p id="cal-selected-date-label" class="text-[11px] font-semibold text-slate-500"></p>
            </div>
            <div class="flex items-center gap-2">
              <span id="cal-day-expense-badge" class="text-xs font-extrabold text-rose-600">-$0</span>
              <button type="button" id="btn-cal-go-register" class="px-2.5 py-1 rounded-lg btn-accent text-[11px] font-bold">
                + Registrar
              </button>
            </div>
          </div>
          <div id="cal-day-tx-list" class="divide-y divide-slate-100"></div>
        </div>

        <div class="bg-white rounded-2xl p-3.5 border border-slate-200 card-shadow space-y-3">
          <div class="border-b border-slate-100 pb-2">
            <h3 class="text-xs font-extrabold uppercase tracking-wider text-slate-700">📊 Totales y Comparación Temporal</h3>
            <p id="cal-comp-subtitle" class="text-[11px] text-slate-500"></p>
          </div>
          <div id="cal-comparative-cards" class="space-y-2.5"></div>
        </div>
      `;
      const cloudSec = $('view-cloud');
      main.insertBefore(sec, cloudSec || null);
    }
  }

  function ensureEditModals() {
    if ($('modal-edit-account')) return;

    const container = document.createElement('div');
    container.innerHTML = `
      <div id="modal-edit-account" class="hidden fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
        <div class="bg-white rounded-2xl w-full max-w-sm p-4 space-y-3.5 shadow-xl">
          <div class="flex justify-between items-center border-b border-slate-100 pb-2">
            <h3 class="font-bold text-slate-800 text-sm">Editar Cuenta</h3>
            <button type="button" id="btn-close-edit-account" class="text-slate-400 hover:text-slate-700 font-bold px-2">✕</button>
          </div>
          <div class="space-y-3">
            <div>
              <label class="block text-xs font-semibold text-slate-600 mb-1">Nombre</label>
              <input type="text" id="edit-acc-name" class="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs" />
            </div>
            <div class="grid grid-cols-2 gap-2.5">
              <div>
                <label class="block text-xs font-semibold text-slate-600 mb-1">Entidad</label>
                <select id="edit-acc-entity" class="w-full rounded-xl border border-slate-300 px-2.5 py-2 text-xs bg-white">
                  <option value="PERSONAL">👤 Personal</option>
                  <option value="EMPRESA">🏢 Empresa</option>
                </select>
              </div>
              <div>
                <label class="block text-xs font-semibold text-slate-600 mb-1">Saldo ($)</label>
                <input type="number" id="edit-acc-balance" class="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs" />
              </div>
            </div>
            <button type="button" id="btn-save-edit-account" class="w-full py-2.5 btn-accent rounded-xl text-xs font-bold">
              Guardar Cambios
            </button>
          </div>
        </div>
      </div>

      <div id="modal-edit-product" class="hidden fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
        <div class="bg-white rounded-2xl w-full max-w-sm p-4 space-y-3.5 shadow-xl">
          <div class="flex justify-between items-center border-b border-slate-100 pb-2">
            <h3 class="font-bold text-slate-800 text-sm">Editar Producto</h3>
            <button type="button" id="btn-close-edit-product" class="text-slate-400 hover:text-slate-700 font-bold px-2">✕</button>
          </div>
          <div class="space-y-3">
            <div>
              <label class="block text-xs font-semibold text-slate-600 mb-1">Nombre</label>
              <input type="text" id="edit-prod-name" class="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs" />
            </div>
            <div id="edit-prod-recurrent-fields" class="grid grid-cols-3 gap-2">
              <div>
                <label class="block text-[11px] font-semibold text-slate-600 mb-1">Stock actual</label>
                <input type="number" id="edit-prod-stock" class="w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs" />
              </div>
              <div>
                <label class="block text-[11px] font-semibold text-slate-600 mb-1">Mínimo</label>
                <input type="number" id="edit-prod-min" class="w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs" />
              </div>
              <div>
                <label class="block text-[11px] font-semibold text-slate-600 mb-1">Uso/día</label>
                <input type="number" id="edit-prod-rate" class="w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs" />
              </div>
            </div>
            <div id="edit-prod-wear-fields" class="hidden grid grid-cols-2 gap-2.5">
              <div>
                <label class="block text-[11px] font-semibold text-slate-600 mb-1">Precio compra ($)</label>
                <input type="number" id="edit-prod-price" class="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs" />
              </div>
              <div>
                <label class="block text-[11px] font-semibold text-slate-600 mb-1">Usos acumulados</label>
                <input type="number" id="edit-prod-uses" class="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs" />
              </div>
            </div>
            <button type="button" id="btn-save-edit-product" class="w-full py-2.5 btn-accent rounded-xl text-xs font-bold">
              Guardar Producto
            </button>
          </div>
        </div>
      </div>

      <div id="modal-receipt-preview" class="hidden fixed inset-0 z-50 bg-slate-900/75 flex items-center justify-center p-4">
        <div class="bg-white rounded-2xl w-full max-w-sm p-4 space-y-3 shadow-xl">
          <div class="flex justify-between items-center border-b border-slate-100 pb-2">
            <h3 class="font-bold text-slate-800 text-sm">Boleta Adjunta</h3>
            <button type="button" id="btn-close-receipt-preview" class="text-slate-400 hover:text-slate-700 font-bold px-2">✕</button>
          </div>
          <div id="receipt-modal-body" class="text-xs text-slate-700 max-h-96 overflow-auto space-y-2"></div>
        </div>
      </div>
    `;
    document.body.appendChild(container);
  }

  function ensurePurchaseExtras() {
    const purchaseForm = $('form-COMPRA_DETALLADA');
    if (!purchaseForm || $('purchase-season-discount-box')) return;

    const saveBtn = $('btn-save-purchase');
    const extraBox = document.createElement('div');
    extraBox.id = 'purchase-season-discount-box';
    extraBox.className = 'bg-slate-50 p-3 rounded-xl border border-slate-200 space-y-2.5';
    extraBox.innerHTML = `
      <div class="grid grid-cols-2 gap-2">
        <div>
          <label class="block text-[11px] font-semibold text-slate-600 mb-1">Temporada</label>
          <select id="shop-season" class="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs bg-white font-semibold">
            <option value="COMUN">🏷️ Temporada Común</option>
            <option value="OFERTA">🔥 Temporada de Ofertas</option>
          </select>
        </div>
        <div>
          <label class="block text-[11px] font-semibold text-slate-600 mb-1">Ubicación Google</label>
          <button type="button" id="btn-locate-store" class="w-full py-1.5 px-2 rounded-lg bg-white border border-slate-300 text-xs font-bold text-slate-800 truncate">
            📍 Detectar Lugar
          </button>
        </div>
      </div>
      <div id="shop-geo-label" class="hidden text-[11px] text-slate-600 bg-white px-2.5 py-1.5 rounded-lg border border-slate-200 truncate"></div>

      <div class="grid grid-cols-2 gap-2">
        <div>
          <label class="block text-[11px] font-semibold text-slate-600 mb-1">Subtotal ($)</label>
          <input type="number" id="shop-subtotal" placeholder="Auto (ítems)" class="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs bg-white" />
        </div>
        <div>
          <label class="block text-[11px] font-semibold text-slate-600 mb-1">Descuento Promo ($)</label>
          <input type="number" id="shop-discount" value="0" min="0" class="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs bg-white" />
        </div>
      </div>

      <div class="space-y-1.5">
        <label class="block text-[11px] font-semibold text-slate-600">Foto o Archivo de Boleta</label>
        <div class="flex gap-2">
          <label class="flex-1 py-1.5 px-2.5 rounded-lg bg-white border border-slate-300 text-xs font-bold text-slate-700 text-center cursor-pointer">
            📷 Foto Boleta
            <input type="file" id="receipt-camera-input" accept="image/*" capture="environment" class="hidden" />
          </label>
          <label class="flex-1 py-1.5 px-2.5 rounded-lg bg-white border border-slate-300 text-xs font-bold text-slate-700 text-center cursor-pointer">
            📎 Archivo
            <input type="file" id="receipt-file-input" accept="image/*,.pdf" class="hidden" />
          </label>
        </div>
        <div id="receipt-file-status" class="text-[11px] text-slate-500"></div>
      </div>
    `;

    if (saveBtn && saveBtn.parentElement === purchaseForm) {
      purchaseForm.insertBefore(extraBox, saveBtn);
    } else {
      purchaseForm.appendChild(extraBox);
    }
  }

  function ensureGoogleMapsSettingsCard() {
    const cloudSection = $('view-cloud');
    if (!cloudSection || $('gmaps-api-card')) return;

    const card = document.createElement('div');
    card.id = 'gmaps-api-card';
    card.className = 'bg-white rounded-2xl p-3.5 border border-slate-200 card-shadow space-y-2.5';
    card.innerHTML = `
      <h3 class="text-xs font-extrabold uppercase tracking-wider text-slate-700">📍 Google Maps Georreferencia</h3>
      <p class="text-[11px] text-slate-500">Guarda tu clave de Google Maps (Geocoding / Places) para georreferenciar locales al comprar.</p>
      <input type="password" id="gmaps-key-input" placeholder="AIzaSy..." class="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-mono" />
      <button type="button" id="btn-save-gmaps-key" class="w-full py-2.5 btn-accent rounded-xl text-xs font-bold">
        Guardar Clave Google Maps
      </button>
      <div id="gmaps-key-status" class="text-[11px] font-semibold text-slate-600"></div>
    `;
    cloudSection.appendChild(card);

    const savedKey = localStorage.getItem(GMAPS_KEY_STORAGE);
    if (savedKey && $('gmaps-key-input') && $('gmaps-key-status')) {
      $('gmaps-key-input').value = savedKey;
      $('gmaps-key-status').textContent = '✅ Clave de Google Maps configurada.';
    }
  }

  function ensureInvestCategoryOption() {
    const sel = $('quick-exp-category');
    if (!sel) return;
    const exists = Array.from(sel.options).some((o) => o.value === 'Invertir en Bolsa');
    if (!exists) {
      const opt = document.createElement('option');
      opt.value = 'Invertir en Bolsa';
      opt.textContent = '📈 Invertir en Bolsa';
      sel.appendChild(opt);
    }
  }

  function toggleModal(id, show) {
    const modal = $(id);
    if (modal) modal.classList.toggle('hidden', !show);
  }

  function openEditAccountModal(accId) {
    if (!store) return;
    const acc = store.getState().accounts.find((a) => a.id === accId);
    if (!acc) return;
    editingAccountId = accId;
    if ($('edit-acc-name')) $('edit-acc-name').value = acc.name;
    if ($('edit-acc-entity')) $('edit-acc-entity').value = acc.entity;
    if ($('edit-acc-balance')) $('edit-acc-balance').value = acc.balance;
    toggleModal('modal-edit-account', true);
  }

  function openEditProductModal(prodId) {
    if (!store) return;
    const prod = store.getState().products.find((p) => p.id === prodId);
    if (!prod) return;
    editingProductId = prodId;
    if ($('edit-prod-name')) $('edit-prod-name').value = prod.name;

    const isWear = prod.mode === 'DESGASTE_USO';
    $('edit-prod-recurrent-fields')?.classList.toggle('hidden', isWear);
    $('edit-prod-wear-fields')?.classList.toggle('hidden', !isWear);

    if (isWear) {
      if ($('edit-prod-price')) $('edit-prod-price').value = prod.purchasePrice || 0;
      if ($('edit-prod-uses')) $('edit-prod-uses').value = prod.usesCount || 1;
    } else {
      if ($('edit-prod-stock')) $('edit-prod-stock').value = prod.stockCurrent || 0;
      if ($('edit-prod-min')) $('edit-prod-min').value = prod.stockMin || 0;
      if ($('edit-prod-rate')) $('edit-prod-rate').value = prod.dailyRate || 1;
    }

    toggleModal('modal-edit-product', true);
  }

  function openReceiptPreview(txId) {
    if (!store) return;
    const tx = store.getState().transactions.find((t) => t.id === txId);
    if (!tx || !tx.receipt) return;
    const body = $('receipt-modal-body');
    if (!body) return;
    if (tx.receipt.dataUrl) {
      body.innerHTML = `<img src="${tx.receipt.dataUrl}" alt="Boleta" class="w-full rounded-xl border border-slate-200" /><div class="text-[11px] text-slate-500">${tx.receipt.name || 'Boleta'}</div>`;
    } else {
      body.innerHTML = `<div class="p-3 bg-slate-50 rounded-xl border border-slate-200">Archivo adjunto: <strong>${tx.receipt.name || 'Documento'}</strong> (${tx.receipt.mimeType || 'archivo'})</div>`;
    }
    toggleModal('modal-receipt-preview', true);
  }

  function switchTab(tab) {
    activeTab = tab;
    ['cuentas', 'registrar', 'despensa', 'ropa', 'calendario', 'cloud'].forEach((t) => {
      const view = $('view-' + t);
      const nav = $('nav-' + t);
      if (view) view.classList.toggle('hidden', t !== tab);
      if (nav) nav.className = (t === tab ? 'tab-active' : 'tab-inactive') + ' flex flex-col items-center justify-center gap-0.5';
    });
    savePurchaseDraft();
  }

  function setTxMode(mode) {
    activeTxMode = mode;
    ['COMPRA_DETALLADA', 'GASTO_RAPIDO', 'INGRESO', 'TRANSFERENCIA'].forEach((m) => {
      const form = $('form-' + m);
      const btn = $('mode-' + m);
      if (form) form.classList.toggle('hidden', m !== mode);
      if (btn) {
        btn.className = (m === mode)
          ? 'py-2 px-2 rounded-xl btn-accent text-center'
          : 'py-2 px-2 rounded-xl text-slate-600 text-center';
      }
    });
    savePurchaseDraft();
  }

  function toggleItemFields() {
    const modeEl = $('item-mode');
    if (!modeEl || !inventory) return;
    const hideNet = modeEl.value !== 'CONSUMO_RECURRENTE';
    $('field-net-content')?.classList.toggle('hidden', hideNet);
    $('field-unit')?.classList.toggle('hidden', hideNet);
    updateAdvisor();
    savePurchaseDraft();
  }

  function updateAdvisor() {
    const advisor = $('live-price-advisor');
    if (!advisor || !inventory) return;
    const res = inventory.evaluateItem({
      mode: $('item-mode')?.value || 'CONSUMO_RECURRENTE',
      name: $('item-name')?.value || '',
      storeName: $('shop-store')?.value || '',
      price: $('item-price')?.value || '',
      quantity: $('item-qty')?.value || 1,
      netContent: $('item-content')?.value || 1000,
      unit: $('item-unit')?.value || 'g',
      season: $('shop-season')?.value || 'COMUN'
    });

    if (!res || !res.show) {
      advisor.classList.add('hidden');
      return;
    }

    const styles = {
      best: 'bg-emerald-50 border-emerald-300 text-emerald-900',
      warn: 'bg-amber-50 border-amber-300 text-amber-900',
      new: 'bg-sky-50 border-sky-200 text-sky-900',
      neutral: 'bg-slate-100 border-slate-300 text-slate-800'
    };

    advisor.className = 'rounded-xl p-2.5 text-xs border space-y-1 ' + (styles[res.variant] || styles.neutral);
    advisor.innerHTML = res.html;
    advisor.classList.remove('hidden');
  }

  function renderCart() {
    const list = $('cart-items-list');
    if (!list) return;
    const itemsSum = currentCart.reduce((acc, i) => acc + Number(i.price || 0), 0);
    const subInput = $('shop-subtotal');
    const discInput = $('shop-discount');
    const subtotal = subInput && subInput.value !== '' ? Number(subInput.value) : itemsSum;
    const discount = discInput ? Math.max(0, Number(discInput.value) || 0) : 0;
    const finalTotal = Math.max(0, subtotal - discount);

    if ($('cart-count')) $('cart-count').textContent = currentCart.length;
    if ($('cart-total')) $('cart-total').textContent = fmtCLP(finalTotal);

    list.innerHTML = currentCart.map((item, idx) => {
      const qtyTag = item.quantity > 1 ? `${item.quantity} × ` : '';
      const detail = item.mode === 'CONSUMO_RECURRENTE'
        ? `(${qtyTag}${item.netContent}${item.unit})`
        : (item.quantity > 1 ? `(${item.quantity} un)` : '(Uso/Otro)');
      return `
        <div class="flex items-center justify-between bg-slate-50 px-3 py-2 rounded-xl border border-slate-200 text-xs">
          <div>
            <span class="font-bold text-slate-800">${item.name}</span>
            <span class="text-slate-500 ml-1">${detail}</span>
          </div>
          <div class="flex items-center gap-2">
            <span class="font-bold text-slate-900">${fmtCLP(item.price)}</span>
            <button type="button" data-remove-cart="${idx}" class="text-rose-600 font-bold px-1">✕</button>
          </div>
        </div>
      `;
    }).join('');
  }

  function renderCalendarSection(state) {
    if (!calendarMod || !$('cal-days-grid')) return;
    const gridData = calendarMod.buildMonthGrid(calYear, calMonth, state.transactions, state.entityFilter, state.accounts);
    if ($('cal-month-title')) $('cal-month-title').textContent = gridData.monthLabel;

    $('cal-days-grid').innerHTML = gridData.cells.map((c) => {
      if (c.empty) return `<div class="h-11 rounded-lg bg-slate-50/40"></div>`;
      const isSelected = c.iso === selectedDate;
      const borderCls = isSelected
        ? 'border-slate-900 ring-1 ring-slate-900 bg-slate-100'
        : (c.count > 0 ? 'border-emerald-200 bg-emerald-50/40' : 'border-slate-100 bg-white');
      const subText = c.expense > 0
        ? `<span class="text-[9px] font-bold text-rose-600 leading-none truncate">-${calendarMod.fmtShortCLP(c.expense)}</span>`
        : (c.income > 0
          ? `<span class="text-[9px] font-bold text-emerald-600 leading-none truncate">+${calendarMod.fmtShortCLP(c.income)}</span>`
          : `<span class="text-[9px] text-slate-300 leading-none">·</span>`);
      return `
        <button type="button" data-cal-day="${c.iso}" class="h-11 rounded-lg border px-1 py-1 flex flex-col items-center justify-between ${borderCls}">
          <span class="text-[11px] font-bold text-slate-800 leading-none">${c.day}</span>
          ${subText}
        </button>
      `;
    }).join('');

    const dayTxs = calendarMod.getDayTransactions(selectedDate, state.transactions, state.entityFilter, state.accounts);
    const dayExpense = dayTxs.filter((t) => t.type === 'GASTO').reduce((s, t) => s + Number(t.amount || 0), 0);

    if ($('cal-selected-date-label')) $('cal-selected-date-label').textContent = `Fecha: ${selectedDate}`;
    if ($('cal-day-expense-badge')) $('cal-day-expense-badge').textContent = `-${fmtCLP(dayExpense)}`;

    if ($('cal-day-tx-list')) {
      $('cal-day-tx-list').innerHTML = dayTxs.length
        ? dayTxs.map((t) => {
            const isInc = t.type === 'INGRESO';
            const color = isInc ? 'text-emerald-600' : 'text-rose-600';
            const sign = isInc ? '+' : '-';
            return `
              <div class="py-2 flex items-center justify-between text-xs gap-2">
                <div class="min-w-0">
                  <div class="font-bold text-slate-800 truncate">${t.note}</div>
                  <div class="text-[10px] text-slate-400">${t.category || t.type}</div>
                </div>
                <div class="font-extrabold text-xs shrink-0 ${color}">${sign}${fmtCLP(t.amount)}</div>
              </div>
            `;
          }).join('')
        : `<div class="py-2 text-xs text-slate-400">Sin movimientos registrados en esta fecha.</div>`;
    }

    const comp = calendarMod.getComparativeStats(selectedDate, calYear, calMonth, state.transactions, state.entityFilter, state.accounts);
    if ($('cal-comp-subtitle')) $('cal-comp-subtitle').textContent = `Corte comparativo al día ${comp.refDay} de cada período`;

    if ($('cal-comparative-cards')) {
      $('cal-comparative-cards').innerHTML = `
        <div class="bg-slate-50 border border-slate-200 rounded-xl p-2.5 space-y-1">
          <div class="flex justify-between items-center text-xs">
            <span class="font-bold text-slate-800">Total ${comp.currentMonthLabel}</span>
            <span class="font-extrabold text-slate-900">Neto ${fmtCLP(comp.currentMonthFull.net)}</span>
          </div>
          <div class="flex justify-between text-[11px] text-slate-600">
            <span>Ingresos: <strong class="text-emerald-700">+${fmtCLP(comp.currentMonthFull.income)}</strong></span>
            <span>Gastos: <strong class="text-rose-700">-${fmtCLP(comp.currentMonthFull.expense)}</strong></span>
          </div>
        </div>

        <div class="grid grid-cols-2 gap-2">
          <div class="border border-slate-200 rounded-xl p-2.5 space-y-1">
            <div class="text-[10px] font-bold uppercase text-slate-400">Al día ${comp.refDay} vs Mes Ant.</div>
            <div class="text-xs font-extrabold text-slate-800">-${fmtCLP(comp.currentMonthToDay.expense)}</div>
            <div class="text-[10px] text-slate-500">${comp.prevMonthLabel}: -${fmtCLP(comp.prevMonthToDay.expense)} (${comp.vsPrevMonthToDayPct})</div>
            <div class="text-[10px] text-slate-400">Mes ant. completo: -${fmtCLP(comp.prevMonthFull.expense)}</div>
          </div>

          <div class="border border-slate-200 rounded-xl p-2.5 space-y-1">
            <div class="text-[10px] font-bold uppercase text-slate-400">Al día ${comp.refDay} vs Año Ant.</div>
            <div class="text-xs font-extrabold text-slate-800">-${fmtCLP(comp.currentMonthToDay.expense)}</div>
            <div class="text-[10px] text-slate-500">${comp.prevYearMonthLabel}: -${fmtCLP(comp.prevYearSameMonthToDay.expense)} (${comp.vsPrevYearMonthToDayPct})</div>
            <div class="text-[10px] text-slate-400">Año ant. total: -${fmtCLP(comp.prevYearFull.expense)}</div>
          </div>
        </div>
      `;
    }
  }

  function renderAll() {
    if (!store || typeof store.getState !== 'function') return;
    const state = store.getState();
    const f = state.entityFilter || 'ALL';

    ['ALL', 'PERSONAL', 'EMPRESA'].forEach((flt) => {
      const btn = $('filter-' + flt);
      if (btn) {
        btn.className = (flt === f)
          ? 'px-2 py-1 rounded-lg bg-white text-slate-900 shadow-sm'
          : 'px-2 py-1 rounded-lg text-slate-300';
      }
    });

    const filteredAccounts = (state.accounts || []).filter((a) => f === 'ALL' || a.entity === f);
    const totalBal = filteredAccounts.reduce((acc, a) => acc + Number(a.balance || 0), 0);

    if ($('summary-scope-label')) {
      $('summary-scope-label').textContent =
        f === 'ALL' ? 'Patrimonio Consolidado' : (f === 'PERSONAL' ? 'Patrimonio Personal' : 'Capital Empresa');
    }
    if ($('total-balance-display')) $('total-balance-display').textContent = fmtCLP(totalBal);

    const filteredTx = (state.transactions || []).filter((t) => {
      if (f === 'ALL') return true;
      if (t.type === 'TRANSFERENCIA') {
        const from = (state.accounts || []).find((a) => a.id === t.fromAccountId);
        const to = (state.accounts || []).find((a) => a.id === t.toAccountId);
        return (from && from.entity === f) || (to && to.entity === f);
      }
      return t.entity === f;
    });

    const incMonth = filteredTx.filter((t) => t.type === 'INGRESO').reduce((s, t) => s + Number(t.amount || 0), 0);
    const expMonth = filteredTx.filter((t) => t.type === 'GASTO').reduce((s, t) => s + Number(t.amount || 0), 0);
    if ($('month-income-display')) $('month-income-display').textContent = '+' + fmtCLP(incMonth);
    if ($('month-expense-display')) $('month-expense-display').textContent = '-' + fmtCLP(expMonth);
    if ($('month-net-display')) $('month-net-display').textContent = fmtCLP(incMonth - expMonth);

    if ($('accounts-list')) {
      $('accounts-list').innerHTML = filteredAccounts.map((acc) => `
        <div class="bg-white p-3 rounded-2xl border border-slate-200 card-shadow flex items-center justify-between gap-2">
          <div class="min-w-0">
            <span class="text-[10px] font-extrabold px-2 py-0.5 rounded-md ${acc.entity === 'EMPRESA' ? 'bg-indigo-100 text-indigo-800' : 'badge-accent'}">
              ${acc.entity}
            </span>
            <div class="font-bold text-slate-800 text-xs mt-1 truncate">${acc.name}</div>
          </div>
          <div class="flex items-center gap-2 shrink-0">
            <div class="text-right font-extrabold text-sm ${acc.balance < 0 ? 'text-rose-600' : 'text-slate-900'}">
              ${fmtCLP(acc.balance)}
            </div>
            <button type="button" data-edit-acc="${acc.id}" title="Editar cuenta" class="px-2 py-1 rounded-lg bg-slate-100 text-slate-700 text-[11px] font-bold">✎</button>
            <button type="button" data-del-acc="${acc.id}" title="Borrar cuenta" class="px-2 py-1 rounded-lg bg-rose-50 text-rose-600 text-[11px] font-bold">🗑</button>
          </div>
        </div>
      `).join('');
    }

    const accOptions = (state.accounts || []).map((a) => `<option value="${a.id}">[${a.entity}] ${a.name} (${fmtCLP(a.balance)})</option>`).join('');
    ['shop-account', 'quick-exp-account', 'inc-account', 'trf-from', 'trf-to'].forEach((selId) => {
      const el = $(selId);
      if (!el) return;
      const prevVal = el.value;
      el.innerHTML = accOptions;
      if (prevVal && Array.from(el.options).some((o) => o.value === prevVal)) {
        el.value = prevVal;
      }
    });

    if ($('budgets-list')) {
      const filteredBudgets = (state.budgets || []).filter((b) => f === 'ALL' || b.entity === f);
      $('budgets-list').innerHTML = filteredBudgets.map((b) => {
        const spent = filteredTx.filter((t) => t.type === 'GASTO' && t.category === b.category).reduce((s, t) => s + Number(t.amount || 0), 0);
        const pct = Math.min(100, Math.round((spent / b.limit) * 100));
        const barColor = pct >= 90 ? 'bg-rose-500' : (pct >= 70 ? 'bg-amber-500' : 'bg-emerald-500');
        return `
          <div>
            <div class="flex justify-between text-[11px] mb-1">
              <span class="font-bold text-slate-700">${b.category} <span class="text-[10px] text-slate-400">(${b.entity})</span></span>
              <span class="font-semibold text-slate-600">${fmtCLP(spent)} / ${fmtCLP(b.limit)}</span>
            </div>
            <div class="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
              <div class="${barColor} h-full rounded-full" style="width: ${pct}%"></div>
            </div>
          </div>
        `;
      }).join('');
    }

    if ($('tx-count-badge')) $('tx-count-badge').textContent = filteredTx.length;
    if ($('transactions-list')) {
      $('transactions-list').innerHTML = filteredTx.slice(0, 15).map((t) => {
        const isTrf = t.type === 'TRANSFERENCIA';
        const isInc = t.type === 'INGRESO';
        const color = isTrf ? 'text-indigo-600' : (isInc ? 'text-emerald-600' : 'text-rose-600');
        const sign = isTrf ? '🔄 ' : (isInc ? '+' : '-');
        const receiptBtn = t.receipt
          ? `<button type="button" data-view-receipt="${t.id}" class="mt-1 inline-block text-[10px] font-bold bg-slate-100 text-slate-700 px-2 py-0.5 rounded-md">🧾 Boleta</button>`
          : '';
        return `
          <div class="py-2 flex items-center justify-between text-xs gap-2">
            <div class="min-w-0">
              <div class="font-bold text-slate-800 truncate">${t.note}</div>
              <div class="text-[10px] text-slate-400">${t.date} · ${isTrf ? 'Transferencia' : t.category}</div>
              ${receiptBtn}
            </div>
            <div class="font-extrabold text-xs shrink-0 ${color}">${sign}${fmtCLP(t.amount)}</div>
          </div>
        `;
      }).join('');
    }

    const products = state.products || [];
    const recurrents = products.filter((p) => p.mode === 'CONSUMO_RECURRENTE');
    renderPantryGuideAndChart(recurrents);

    if ($('products-datalist')) {
      $('products-datalist').innerHTML = products.map((p) => `<option value="${p.name}">`).join('');
    }

    if ($('bulk-suggestions-list')) {
      const bulkCandidates = recurrents.filter((p) => (p.monthlyPurchases || 0) >= 3);
      $('bulk-suggestions-list').innerHTML = bulkCandidates.length
        ? bulkCandidates.map((p) => `<div>• <strong>${p.name}</strong> (~${p.monthlyPurchases}x/mes): conviene formato mayorista para ahorrar viajes.</div>`).join('')
        : '<div>Registra más compras recurrentes para sugerir compras por mayor.</div>';
    }

    const lowStock = recurrents.filter((p) => p.stockCurrent <= p.stockMin);
    const replaceWear = products.filter((p) => p.mode === 'DESGASTE_USO' && p.status === 'REEMPLAZAR');
    const smartItems = [
      ...lowStock.map((p) => {
        const best = (p.priceHistory || []).slice().sort((a, b) => a.unitPrice - b.unitPrice)[0];
        return { name: p.name, reason: `Queda ${p.stockCurrent}${p.unit}`, bestStore: best ? `Mejor: ${best.store}` : 'Sin historial' };
      }),
      ...replaceWear.map((p) => ({ name: p.name, reason: `Reemplazo (${p.usesCount} usos)`, bestStore: `Antes: ${p.store}` }))
    ];

    if ($('smart-list-badge')) $('smart-list-badge').textContent = `${smartItems.length} ítems`;
    if ($('smart-shopping-list')) {
      $('smart-shopping-list').innerHTML = smartItems.length
        ? smartItems.map((i) => `
            <div class="flex items-center justify-between bg-slate-50 border border-slate-200 px-3 py-2 rounded-xl text-xs gap-2">
              <div>
                <div class="font-bold text-slate-800">${i.name}</div>
                <div class="text-[10px] text-slate-500">${i.reason}</div>
              </div>
              <span class="badge-accent font-bold px-2 py-1 rounded-lg text-[10px] shrink-0">🏆 ${i.bestStore}</span>
            </div>
          `).join('')
        : '<div class="text-xs text-slate-400">Todo abastecido.</div>';
    }

    if ($('pantry-stock-list')) {
      $('pantry-stock-list').innerHTML = recurrents.map((p) => {
        const pct = Math.min(100, Math.round((p.stockCurrent / Math.max(1, p.netContent)) * 100));
        const daysLeft = p.dailyRate ? Math.floor(p.stockCurrent / p.dailyRate) : '?';
        const barColor = pct <= 25 ? 'bg-rose-500' : (pct <= 50 ? 'bg-amber-500' : 'bg-emerald-500');
        const defaultConsume = p.dailyRate || (p.unit === 'un' ? 1 : 100);
        const lastLog = (p.consumptionLog && p.consumptionLog[0])
          ? `Último: -${p.consumptionLog[0].amount}${p.unit} (${p.consumptionLog[0].date})`
          : '';

        return `
          <div class="border border-slate-100 rounded-xl p-2.5 bg-slate-50/60 space-y-2">
            <div class="flex justify-between items-center text-xs gap-2">
              <div class="min-w-0">
                <span class="font-bold text-slate-800">${p.name}</span>
                <span class="text-[11px] text-slate-500 block">${p.stockCurrent}/${p.netContent}${p.unit} · ~${daysLeft} días</span>
                ${lastLog ? `<span class="text-[10px] text-slate-400 block">${lastLog}</span>` : ''}
              </div>
              <div class="flex items-center gap-1.5 shrink-0">
                <button type="button" data-sim-prod="${p.id}" class="bg-white border border-slate-300 px-2 py-1 rounded-lg font-bold text-[11px]">-1 día</button>
                <button type="button" data-edit-prod="${p.id}" title="Editar producto" class="bg-slate-100 text-slate-700 px-2 py-1 rounded-lg font-bold text-[11px]">✎</button>
                <button type="button" data-del-prod="${p.id}" title="Borrar producto" class="bg-rose-50 text-rose-600 px-2 py-1 rounded-lg font-bold text-[11px]">🗑</button>
              </div>
            </div>

            <div class="w-full h-2 bg-slate-200 rounded-full overflow-hidden">
              <div class="${barColor} h-full rounded-full" style="width: ${pct}%"></div>
            </div>

            <div class="flex items-center gap-1.5 pt-1">
              <input type="number" id="consume-qty-${p.id}" value="${defaultConsume}" min="0.1" step="any" class="w-20 rounded-lg border border-slate-300 px-2 py-1 text-xs bg-white" />
              <span class="text-[11px] text-slate-500 font-semibold">${p.unit}</span>
              <input type="date" id="consume-date-${p.id}" value="${selectedDate}" class="flex-1 rounded-lg border border-slate-300 px-2 py-1 text-[11px] bg-white" />
              <button type="button" data-consume-prod="${p.id}" class="px-2.5 py-1 rounded-lg bg-slate-900 text-white text-[11px] font-bold shrink-0">
                Consumir
              </button>
            </div>
          </div>
        `;
      }).join('');
    }

    if ($('wearables-list')) {
      const wearables = products.filter((p) => p.mode === 'DESGASTE_USO');
      $('wearables-list').innerHTML = wearables.length
        ? wearables.map((w) => {
            const cpw = Math.round((w.purchasePrice || 0) / Math.max(1, w.usesCount || 1));
            const isRep = w.status === 'REEMPLAZAR';
            return `
              <div class="border border-slate-200 rounded-xl p-3 space-y-2">
                <div class="flex justify-between items-start gap-2">
                  <div>
                    <div class="font-bold text-xs text-slate-800">${w.name}</div>
                    <div class="text-[10px] text-slate-500">${w.store} (${fmtCLP(w.purchasePrice)}) · ${w.usesCount} usos</div>
                  </div>
                  <div class="flex items-center gap-1.5 shrink-0">
                    <span class="text-[11px] font-extrabold px-2 py-1 rounded-lg ${isRep ? 'bg-rose-100 text-rose-800' : 'bg-slate-100 text-slate-800'}">
                      ${fmtCLP(cpw)}/uso
                    </span>
                    <button type="button" data-edit-prod="${w.id}" title="Editar" class="bg-slate-100 text-slate-700 px-2 py-1 rounded-lg font-bold text-[11px]">✎</button>
                    <button type="button" data-del-prod="${w.id}" title="Borrar" class="bg-rose-50 text-rose-600 px-2 py-1 rounded-lg font-bold text-[11px]">🗑</button>
                  </div>
                </div>
                <div class="flex gap-2">
                  <button type="button" data-wear-use="${w.id}" class="flex-1 py-1.5 bg-slate-900 text-white rounded-lg text-xs font-bold">
                    +1 Uso
                  </button>
                  <button type="button" data-wear-rep="${w.id}" class="py-1.5 px-3 rounded-lg text-xs font-bold border ${isRep ? 'bg-rose-600 text-white border-rose-600' : 'bg-white text-slate-700 border-slate-300'}">
                    ${isRep ? 'En Lista' : 'Reemplazar'}
                  </button>
                </div>
              </div>
            `;
          }).join('')
        : '<div class="text-xs text-slate-400">Sin artículos por uso registrados.</div>';
    }

    renderCalendarSection(state);
  }

  function bindEvents() {
    try { ensureCalendarTabAndSection(); } catch (_) {}
    try { ensureQuantityAndDateInRegister(); } catch (_) {}
    try { ensureQuickReceiptInFastExpense(); } catch (_) {}
    try { ensurePantryPopupModal(); } catch (_) {}
    try { ensureEditModals(); } catch (_) {}
    try { ensurePurchaseExtras(); } catch (_) {}
    try { ensureGoogleMapsSettingsCard(); } catch (_) {}
    try { ensureInvestCategoryOption(); } catch (_) {}

    document.querySelectorAll('[data-filter]').forEach((btn) => {
      btn.addEventListener('click', () => store?.setEntityFilter(btn.getAttribute('data-filter')));
    });
    document.querySelectorAll('[data-tab]').forEach((btn) => {
      btn.addEventListener('click', () => switchTab(btn.getAttribute('data-tab')));
    });
    document.querySelectorAll('[data-txmode]').forEach((btn) => {
      btn.addEventListener('click', () => setTxMode(btn.getAttribute('data-txmode')));
    });

    on('btn-close-pantry-popup', 'click', () => toggleModal('modal-pantry-popup', false));
    on('btn-pantry-popup-done', 'click', () => {
      toggleModal('modal-pantry-popup', false);
      switchTab('cuentas');
    });
    on('pantry-popup-chips', 'click', (e) => {
      const chip = e.target.closest('[data-popup-restock]');
      if (!chip) return;
      quickRestockOrCreate(chip.getAttribute('data-popup-restock'), null);
    });
    on('btn-pantry-popup-add-new', 'click', () => {
      const val = $('pantry-popup-new-item')?.value || '';
      quickRestockOrCreate(null, val);
    });

    on('btn-open-new-account', 'click', () => toggleModal('modal-new-account', true));
    on('btn-close-new-account', 'click', () => toggleModal('modal-new-account', false));
    on('btn-save-new-account', 'click', () => {
      if (!finance) return;
      const res = finance.createAccount(
        $('new-acc-name')?.value,
        $('new-acc-entity')?.value,
        $('new-acc-balance')?.value
      );
      if (!res.ok) return showNotice(res.message, true);
      if ($('new-acc-name')) $('new-acc-name').value = '';
      toggleModal('modal-new-account', false);
      showNotice('Cuenta creada.');
    });

    on('accounts-list', 'click', (e) => {
      const editBtn = e.target.closest('[data-edit-acc]');
      if (editBtn) return openEditAccountModal(editBtn.getAttribute('data-edit-acc'));

      const delBtn = e.target.closest('[data-del-acc]');
      if (delBtn && finance) {
        const res = finance.deleteAccount(delBtn.getAttribute('data-del-acc'));
        showNotice(res.ok ? 'Cuenta eliminada.' : res.message, !res.ok);
      }
    });

    on('btn-cal-prev', 'click', () => {
      calMonth -= 1;
      if (calMonth < 0) { calMonth = 11; calYear -= 1; }
      renderAll();
    });

    on('btn-cal-next', 'click', () => {
      calMonth += 1;
      if (calMonth > 11) { calMonth = 0; calYear += 1; }
      renderAll();
    });

    on('cal-days-grid', 'click', (e) => {
      const dayBtn = e.target.closest('[data-cal-day]');
      if (!dayBtn) return;
      selectedDate = dayBtn.getAttribute('data-cal-day');
      syncRegisterDates(selectedDate);
      renderAll();
    });

    on('btn-cal-go-register', 'click', () => {
      syncRegisterDates(selectedDate);
      switchTab('registrar');
    });

    on('transactions-list', 'click', (e) => {
      const recBtn = e.target.closest('[data-view-receipt]');
      if (recBtn) openReceiptPreview(recBtn.getAttribute('data-view-receipt'));
    });

    on('btn-close-receipt-preview', 'click', () => toggleModal('modal-receipt-preview', false));

    on('btn-close-edit-account', 'click', () => {
      editingAccountId = null;
      toggleModal('modal-edit-account', false);
    });

    on('btn-save-edit-account', 'click', () => {
      if (!editingAccountId || !finance) return;
      const res = finance.updateAccount(
        editingAccountId,
        $('edit-acc-name')?.value,
        $('edit-acc-entity')?.value,
        $('edit-acc-balance')?.value
      );
      if (!res.ok) return showNotice(res.message, true);
      editingAccountId = null;
      toggleModal('modal-edit-account', false);
      showNotice('Cuenta actualizada.');
    });

    on('btn-close-edit-product', 'click', () => {
      editingProductId = null;
      toggleModal('modal-edit-product', false);
    });

    on('btn-save-edit-product', 'click', () => {
      if (!editingProductId || !store || !inventory) return;
      const prod = store.getState().products.find((p) => p.id === editingProductId);
      if (!prod) return;

      const patch = { name: $('edit-prod-name')?.value };
      if (prod.mode === 'DESGASTE_USO') {
        patch.purchasePrice = $('edit-prod-price')?.value;
        patch.usesCount = $('edit-prod-uses')?.value;
      } else {
        patch.stockCurrent = $('edit-prod-stock')?.value;
        patch.stockMin = $('edit-prod-min')?.value;
        patch.dailyRate = $('edit-prod-rate')?.value;
      }

      const res = inventory.updateProduct(editingProductId, patch);
      if (!res.ok) return showNotice(res.message, true);
      editingProductId = null;
      toggleModal('modal-edit-product', false);
      showNotice('Producto actualizado.');
    });

    ['shop-store', 'item-name', 'item-price', 'item-content', 'item-qty', 'quick-exp-amount', 'quick-exp-note'].forEach((id) => {
      on(id, 'input', () => {
        updateAdvisor();
        savePurchaseDraft();
      });
    });
    on('item-unit', 'change', () => { updateAdvisor(); savePurchaseDraft(); });
    on('item-mode', 'change', toggleItemFields);
    on('shop-season', 'change', () => { updateAdvisor(); savePurchaseDraft(); });
    on('shop-account', 'change', savePurchaseDraft);
    on('shop-date', 'change', savePurchaseDraft);

    ['shop-subtotal', 'shop-discount'].forEach((id) => {
      on(id, 'input', () => { renderCart(); savePurchaseDraft(); });
    });

    const handleReceiptSelect = async (e) => {
      savePurchaseDraft();
      const file = e.target.files && e.target.files[0];
      if (!file || !geoReceipt) return;
      const parsed = await geoReceipt.readReceiptFile(file);
      currentReceipt = parsed;
      const msg = parsed ? `📎 ${parsed.name}` : '';
      if ($('receipt-file-status')) $('receipt-file-status').textContent = msg;
      if ($('quick-receipt-status')) $('quick-receipt-status').textContent = msg;
      savePurchaseDraft();
      showNotice('Boleta guardada en borrador.');
    };

    ['receipt-camera-input', 'receipt-file-input', 'quick-receipt-camera', 'quick-receipt-file'].forEach((id) => {
      on(id, 'click', savePurchaseDraft);
      on(id, 'change', handleReceiptSelect);
    });

    on('btn-locate-store', 'click', async () => {
      const statusEl = $('shop-geo-label');
      const apiKey = localStorage.getItem(GMAPS_KEY_STORAGE);
      if (!geoReceipt || !statusEl) return;
      if (!apiKey) {
        statusEl.textContent = 'Configura tu clave de Google Maps en la pestaña Tema/App.';
        statusEl.classList.remove('hidden');
        return;
      }
      statusEl.textContent = 'Obteniendo ubicación...';
      statusEl.classList.remove('hidden');
      try {
        const geo = await geoReceipt.geocodeCurrentLocation(apiKey);
        currentGeo = geo;
        statusEl.textContent = `📍 ${geo.address}`;
        savePurchaseDraft();
      } catch (err) {
        statusEl.textContent = `⚠️ ${err.message}`;
      }
    });

    on('btn-save-gmaps-key', 'click', () => {
      const key = $('gmaps-key-input')?.value.trim() || '';
      if (!key) return showNotice('Ingresa una clave válida de Google Maps', true);
      localStorage.setItem(GMAPS_KEY_STORAGE, key);
      if ($('gmaps-key-status')) $('gmaps-key-status').textContent = '✅ Clave de Google Maps configurada.';
      if (geoReceipt) geoReceipt.loadGoogleMapsScript(key).catch(() => {});
    });

    on('btn-add-cart-item', 'click', () => {
      const mode = $('item-mode')?.value || 'CONSUMO_RECURRENTE';
      const name = $('item-name')?.value.trim() || '';
      const quantity = Math.max(1, Number($('item-qty')?.value) || 1);
      const price = Number($('item-price')?.value);
      const netContent = mode === 'CONSUMO_RECURRENTE' ? (Number($('item-content')?.value) || 1) : 1;
      const unit = mode === 'CONSUMO_RECURRENTE' ? ($('item-unit')?.value || 'g') : 'un';
      if (!name || price <= 0) return showNotice('Ingresa nombre y precio válido', true);
      currentCart.push({ mode, name, quantity, price, netContent, unit });
      if ($('item-name')) $('item-name').value = '';
      if ($('item-price')) $('item-price').value = '';
      if ($('item-qty')) $('item-qty').value = '1';
      $('live-price-advisor')?.classList.add('hidden');
      renderCart();
      savePurchaseDraft();
    });

    on('cart-items-list', 'click', (e) => {
      const btn = e.target.closest('[data-remove-cart]');
      if (!btn) return;
      currentCart.splice(Number(btn.getAttribute('data-remove-cart')), 1);
      renderCart();
      savePurchaseDraft();
    });

    on('btn-save-purchase', 'click', () => {
      if (!inventory) return;
      const subVal = $('shop-subtotal')?.value;
      const discVal = $('shop-discount')?.value;
      const seasonVal = $('shop-season')?.value || 'COMUN';
      const dateVal = $('shop-date')?.value || selectedDate;

      const res = inventory.recordPurchase(
        $('shop-account')?.value,
        $('shop-store')?.value,
        currentCart,
        {
          date: dateVal,
          subtotal: subVal !== '' ? Number(subVal) : undefined,
          discount: Number(discVal) || 0,
          season: seasonVal,
          geo: currentGeo,
          receipt: currentReceipt
        }
      );
      if (!res.ok) return showNotice(res.message, true);

      if (dateVal) selectedDate = dateVal;
      currentCart = [];
      currentReceipt = null;
      currentGeo = null;
      clearPurchaseDraft();
      if ($('shop-subtotal')) $('shop-subtotal').value = '';
      if ($('shop-discount')) $('shop-discount').value = '0';
      if ($('receipt-file-status')) $('receipt-file-status').textContent = '';
      if ($('quick-receipt-status')) $('quick-receipt-status').textContent = '';
      if ($('shop-geo-label')) {
        $('shop-geo-label').classList.add('hidden');
        $('shop-geo-label').textContent = '';
      }
      renderCart();
      showNotice('Compra guardada.');
      openPantryPopup('Compra registrada con éxito.');
    });

    on('btn-save-expense', 'click', () => {
      if (!finance || !store) return;
      const dateVal = $('quick-exp-date')?.value || selectedDate;
      const amtVal = $('quick-exp-amount')?.value;
      const noteVal = $('quick-exp-note')?.value;
      const receiptSnap = currentReceipt;

      const res = finance.addSimpleTransaction(
        'GASTO',
        $('quick-exp-account')?.value,
        $('quick-exp-category')?.value,
        amtVal,
        noteVal,
        dateVal
      );
      if (!res.ok) return showNotice(res.message, true);

      if (receiptSnap) {
        const st = store.getState();
        if (st.transactions && st.transactions[0]) {
          st.transactions[0].receipt = receiptSnap;
          store.commit();
        }
      }

      if (dateVal) selectedDate = dateVal;
      currentReceipt = null;
      clearPurchaseDraft();
      if ($('quick-exp-amount')) $('quick-exp-amount').value = '';
      if ($('quick-exp-note')) $('quick-exp-note').value = '';
      if ($('quick-receipt-status')) $('quick-receipt-status').textContent = '';
      if ($('receipt-file-status')) $('receipt-file-status').textContent = '';

      showNotice('Gasto registrado.');
      openPantryPopup(`Guardé ${fmtCLP(amtVal)}${receiptSnap ? ' con boleta.' : '.'}`);
    });

    on('btn-save-income', 'click', () => {
      if (!finance) return;
      const dateVal = $('inc-date')?.value || selectedDate;
      const res = finance.addSimpleTransaction(
        'INGRESO',
        $('inc-account')?.value,
        $('inc-category')?.value,
        $('inc-amount')?.value,
        $('inc-note')?.value,
        dateVal
      );
      if (!res.ok) return showNotice(res.message, true);
      if (dateVal) selectedDate = dateVal;
      if ($('inc-amount')) $('inc-amount').value = '';
      if ($('inc-note')) $('inc-note').value = '';
      switchTab('cuentas');
      showNotice('Ingreso registrado.');
    });

    on('btn-execute-transfer', 'click', () => {
      if (!finance) return;
      const dateVal = $('trf-date')?.value || selectedDate;
      const res = finance.transferBetweenAccounts(
        $('trf-from')?.value,
        $('trf-to')?.value,
        $('trf-amount')?.value,
        $('trf-note')?.value,
        dateVal
      );
      if (!res.ok) return showNotice(res.message, true);
      if (dateVal) selectedDate = dateVal;
      if ($('trf-amount')) $('trf-amount').value = '';
      if ($('trf-note')) $('trf-note').value = '';
      switchTab('cuentas');
      showNotice('Transferencia realizada.');
    });

    on('pantry-stock-list', 'click', (e) => {
      if (!inventory) return;
      const consumeBtn = e.target.closest('[data-consume-prod]');
      if (consumeBtn) {
        const prodId = consumeBtn.getAttribute('data-consume-prod');
        const qtyInput = $('consume-qty-' + prodId);
        const dateInput = $('consume-date-' + prodId);
        const res = inventory.consumeProduct(
          prodId,
          qtyInput ? qtyInput.value : 1,
          dateInput ? dateInput.value : selectedDate
        );
        return showNotice(res.ok ? 'Consumo descontado del stock.' : res.message, !res.ok);
      }

      const simBtn = e.target.closest('[data-sim-prod]');
      if (simBtn) return inventory.simulateDay(simBtn.getAttribute('data-sim-prod'));

      const editBtn = e.target.closest('[data-edit-prod]');
      if (editBtn) return openEditProductModal(editBtn.getAttribute('data-edit-prod'));

      const delBtn = e.target.closest('[data-del-prod]');
      if (delBtn) {
        inventory.deleteProduct(delBtn.getAttribute('data-del-prod'));
        showNotice('Producto eliminado.');
      }
    });

    on('wearables-list', 'click', (e) => {
      if (!inventory) return;
      const useBtn = e.target.closest('[data-wear-use]');
      if (useBtn) return inventory.addWearUse(useBtn.getAttribute('data-wear-use'));

      const repBtn = e.target.closest('[data-wear-rep]');
      if (repBtn) return inventory.toggleWearReplace(repBtn.getAttribute('data-wear-rep'));

      const editBtn = e.target.closest('[data-edit-prod]');
      if (editBtn) return openEditProductModal(editBtn.getAttribute('data-edit-prod'));

      const delBtn = e.target.closest('[data-del-prod]');
      if (delBtn) {
        inventory.deleteProduct(delBtn.getAttribute('data-del-prod'));
        showNotice('Artículo eliminado.');
      }
    });

    document.querySelectorAll('.theme-btn').forEach((btn) => {
      btn.addEventListener('click', () => store?.setTheme(btn.getAttribute('data-theme')));
    });

    document.querySelectorAll('.preset-emoji-btn').forEach((btn) => {
      btn.addEventListener('click', () => store?.setIcon({ type: 'EMOJI', value: btn.getAttribute('data-emoji') }));
    });

    on('icon-upload-input', 'change', (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file || !store) return;
      const reader = new FileReader();
      reader.onload = (ev) => store.setIcon({ type: 'IMAGE', value: ev.target.result });
      reader.readAsDataURL(file);
    });

    on('wallet-csv-input', 'change', (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file || !finance) return;
      const reader = new FileReader();
      reader.onload = (ev) => {
        const count = finance.importWalletCSVText(ev.target.result);
        if ($('csv-import-feedback')) $('csv-import-feedback').textContent = `✅ ${count} movimientos importados.`;
      };
      reader.readAsText(file);
    });

    on('btn-save-fb', 'click', () => {
      try {
        const cfg = JSON.parse($('firebase-config-input')?.value.trim() || '');
        localStorage.setItem('smartfinanzas_fb_cfg', JSON.stringify(cfg));
        if (typeof window.__initFirebase === 'function') {
          window.__initFirebase(cfg);
          showNotice('Configuración guardada y conectando a Firebase.');
        } else {
          showNotice('Configuración guardada localmente.');
        }
      } catch (_) {
        showNotice('JSON inválido.', true);
      }
    });

    on('btn-login-google', 'click', () => {
      if (typeof window.__googleLogin === 'function') {
        window.__googleLogin();
      } else {
        showNotice('Guarda primero tu firebaseConfig.', true);
      }
    });

    document.addEventListener('app:state-changed', renderAll);
  }

  function runAppSplash() {
    let splash = $('app-splash-screen');
    if (!splash) {
      splash = document.createElement('div');
      splash.id = 'app-splash-screen';
      splash.style.cssText = 'position:fixed;inset:0;z-index:9999;display:flex;flex-direction:column;align-items:center;justify-content:center;background:#0f172a;color:#ffffff;transition:opacity 0.35s ease;';
      splash.innerHTML = `
        <div style="width:76px;height:76px;border-radius:22px;background:#10b981;display:flex;align-items:center;justify-content:center;font-size:38px;box-shadow:0 16px 36px rgba(16,185,129,0.35);">
          💼
        </div>
        <div style="margin-top:14px;font-weight:800;font-size:15px;letter-spacing:0.04em;">SmartFinanzas</div>
      `;
      document.body.appendChild(splash);
    }

    setTimeout(() => {
      splash.style.opacity = '0';
      setTimeout(() => {
        if (splash && splash.parentElement) splash.parentElement.removeChild(splash);
      }, 360);
    }, 850);
  }

  window.AppModules.ui = {
    init: () => {
      runAppSplash();
      try { store?.initVisuals(); } catch (_) {}
      bindEvents();
      renderAll();
      restorePurchaseDraft();
      toggleItemFields();
      renderCart();
      setTxMode(activeTxMode);
      switchTab(activeTab);
      const savedKey = localStorage.getItem(GMAPS_KEY_STORAGE);
      if (savedKey && geoReceipt) {
        geoReceipt.loadGoogleMapsScript(savedKey).catch(() => {});
      }
    }
  };
})();
