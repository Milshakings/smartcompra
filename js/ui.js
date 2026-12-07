(function () {
  window.AppModules = window.AppModules || {};
  const { store, finance, inventory } = window.AppModules;
  const geoReceipt = window.AppModules.geoReceipt || null;
  const calendarMod = window.AppModules.calendar || null;
  const { fmtCLP } = store;

  const GMAPS_KEY_STORAGE = 'smartfinanzas_gmaps_key';
  const PURCHASE_DRAFT_KEY = 'smartfinanzas_purchase_draft_v1';
  const now = new Date();

  let currentCart = [];
  let currentReceipt = null;
  let currentGeo = null;
  let activeTab = 'cuentas';
  let activeTxMode = 'COMPRA_DETALLADA';
  let editingAccountId = null;
  let editingProductId = null;
  let calYear = now.getFullYear();
  let calMonth = now.getMonth();
  let selectedDate = calendarMod ? calendarMod.getTodayISO() : now.toISOString().split('T')[0];

  function savePurchaseDraft() {
    try {
      const draft = {
        activeTab,
        activeTxMode,
        accountId: document.getElementById('shop-account')?.value || '',
        storeName: document.getElementById('shop-store')?.value || '',
        date: document.getElementById('shop-date')?.value || selectedDate,
        season: document.getElementById('shop-season')?.value || 'COMUN',
        subtotal: document.getElementById('shop-subtotal')?.value || '',
        discount: document.getElementById('shop-discount')?.value || '0',
        itemMode: document.getElementById('item-mode')?.value || 'CONSUMO_RECURRENTE',
        itemName: document.getElementById('item-name')?.value || '',
        itemQty: document.getElementById('item-qty')?.value || '1',
        itemPrice: document.getElementById('item-price')?.value || '',
        itemContent: document.getElementById('item-content')?.value || '1000',
        itemUnit: document.getElementById('item-unit')?.value || 'g',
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

      if (d.accountId && document.getElementById('shop-account')) {
        const sel = document.getElementById('shop-account');
        if (Array.from(sel.options).some((o) => o.value === d.accountId)) sel.value = d.accountId;
      }
      if (d.storeName && document.getElementById('shop-store')) document.getElementById('shop-store').value = d.storeName;
      if (d.date && document.getElementById('shop-date')) document.getElementById('shop-date').value = d.date;
      if (d.season && document.getElementById('shop-season')) document.getElementById('shop-season').value = d.season;
      if (d.subtotal !== undefined && document.getElementById('shop-subtotal')) document.getElementById('shop-subtotal').value = d.subtotal;
      if (d.discount !== undefined && document.getElementById('shop-discount')) document.getElementById('shop-discount').value = d.discount;

      if (d.itemMode && document.getElementById('item-mode')) document.getElementById('item-mode').value = d.itemMode;
      if (d.itemName && document.getElementById('item-name')) document.getElementById('item-name').value = d.itemName;
      if (d.itemQty && document.getElementById('item-qty')) document.getElementById('item-qty').value = d.itemQty;
      if (d.itemPrice && document.getElementById('item-price')) document.getElementById('item-price').value = d.itemPrice;
      if (d.itemContent && document.getElementById('item-content')) document.getElementById('item-content').value = d.itemContent;
      if (d.itemUnit && document.getElementById('item-unit')) document.getElementById('item-unit').value = d.itemUnit;

      if (currentGeo && currentGeo.address && document.getElementById('shop-geo-label')) {
        const geoEl = document.getElementById('shop-geo-label');
        geoEl.textContent = `📍 ${currentGeo.address}`;
        geoEl.classList.remove('hidden');
      }
      if (currentReceipt && document.getElementById('receipt-file-status')) {
        document.getElementById('receipt-file-status').textContent = `📎 ${currentReceipt.name || 'Boleta adjunta'}`;
      }

      if (d.activeTab) activeTab = d.activeTab;
      if (d.activeTxMode) activeTxMode = d.activeTxMode;
    } catch (_) {}
  }

  function showNotice(msg, isError) {
    let banner = document.getElementById('app-notice-banner');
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

  function ensureQuantityAndDateInRegister() {
    const purchaseForm = document.getElementById('form-COMPRA_DETALLADA');
    if (purchaseForm && !document.getElementById('shop-date')) {
      const storeInput = document.getElementById('shop-store');
      if (storeInput && storeInput.parentElement) {
        const dateWrap = document.createElement('div');
        dateWrap.innerHTML = `
          <label class="block text-xs font-semibold text-slate-600 mb-1">Fecha de Compra</label>
          <input type="date" id="shop-date" value="${selectedDate}" class="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs bg-white" />
        `;
        storeInput.parentElement.parentElement.appendChild(dateWrap);
      }
    }

    const priceInput = document.getElementById('item-price');
    if (priceInput && !document.getElementById('item-qty')) {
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
      const form = document.getElementById(formId);
      const saveBtn = document.getElementById(btnId);
      if (form && saveBtn && !document.getElementById(inputId)) {
        const wrap = document.createElement('div');
        wrap.innerHTML = `
          <label class="block text-xs font-semibold text-slate-600 mb-1">Fecha del Movimiento</label>
          <input type="date" id="${inputId}" value="${selectedDate}" class="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs bg-white" />
        `;
        form.insertBefore(wrap, saveBtn);
      }
    });
  }

  function syncRegisterDates(isoDate) {
    ['shop-date', 'quick-exp-date', 'inc-date', 'trf-date'].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.value = isoDate;
    });
    savePurchaseDraft();
  }

  function ensureCalendarTabAndSection() {
    const navGrid = document.querySelector('nav .grid');
    if (navGrid && !document.getElementById('nav-calendario')) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.setAttribute('data-tab', 'calendario');
      btn.id = 'nav-calendario';
      btn.className = 'tab-inactive flex flex-col items-center justify-center gap-0.5';
      btn.innerHTML = `<span class="text-base leading-none">📅</span><span>Calendario</span>`;
      const cloudNav = document.getElementById('nav-cloud');
      navGrid.insertBefore(btn, cloudNav || null);
      navGrid.className = 'grid grid-cols-6 text-center text-[10px] py-1';
    }

    const main = document.querySelector('main');
    if (main && !document.getElementById('view-calendario')) {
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
      const cloudSec = document.getElementById('view-cloud');
      main.insertBefore(sec, cloudSec || null);
    }
  }

  function ensureEditModals() {
    if (document.getElementById('modal-edit-account')) return;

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
    const purchaseForm = document.getElementById('form-COMPRA_DETALLADA');
    if (!purchaseForm || document.getElementById('purchase-season-discount-box')) return;

    const saveBtn = document.getElementById('btn-save-purchase');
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

    purchaseForm.insertBefore(extraBox, saveBtn);
  }

  function ensureGoogleMapsSettingsCard() {
    const cloudSection = document.getElementById('view-cloud');
    if (!cloudSection || document.getElementById('gmaps-api-card')) return;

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
    if (savedKey) {
      document.getElementById('gmaps-key-input').value = savedKey;
      document.getElementById('gmaps-key-status').textContent = '✅ Clave de Google Maps configurada.';
    }
  }

  function ensureInvestCategoryOption() {
    const sel = document.getElementById('quick-exp-category');
    if (!sel) return;
    const exists = Array.from(sel.options).some((o) => o.value === 'Invertir en Bolsa');
    if (!exists) {
      const opt = document.createElement('option');
      opt.value = 'Invertir en Bolsa';
      opt.textContent = '📈 Invertir en Bolsa';
      sel.appendChild(opt);
    }
  }

  function openEditAccountModal(accId) {
    const acc = store.getState().accounts.find((a) => a.id === accId);
    if (!acc) return;
    editingAccountId = accId;
    document.getElementById('edit-acc-name').value = acc.name;
    document.getElementById('edit-acc-entity').value = acc.entity;
    document.getElementById('edit-acc-balance').value = acc.balance;
    toggleModal('modal-edit-account', true);
  }

  function openEditProductModal(prodId) {
    const prod = store.getState().products.find((p) => p.id === prodId);
    if (!prod) return;
    editingProductId = prodId;
    document.getElementById('edit-prod-name').value = prod.name;

    const isWear = prod.mode === 'DESGASTE_USO';
    document.getElementById('edit-prod-recurrent-fields').classList.toggle('hidden', isWear);
    document.getElementById('edit-prod-wear-fields').classList.toggle('hidden', !isWear);

    if (isWear) {
      document.getElementById('edit-prod-price').value = prod.purchasePrice || 0;
      document.getElementById('edit-prod-uses').value = prod.usesCount || 1;
    } else {
      document.getElementById('edit-prod-stock').value = prod.stockCurrent || 0;
      document.getElementById('edit-prod-min').value = prod.stockMin || 0;
      document.getElementById('edit-prod-rate').value = prod.dailyRate || 1;
    }

    toggleModal('modal-edit-product', true);
  }

  function openReceiptPreview(txId) {
    const tx = store.getState().transactions.find((t) => t.id === txId);
    if (!tx || !tx.receipt) return;
    const body = document.getElementById('receipt-modal-body');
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
      const view = document.getElementById('view-' + t);
      const nav = document.getElementById('nav-' + t);
      if (view) view.classList.toggle('hidden', t !== tab);
      if (nav) nav.className = (t === tab ? 'tab-active' : 'tab-inactive') + ' flex flex-col items-center justify-center gap-0.5';
    });
    savePurchaseDraft();
  }

  function toggleModal(id, show) {
    const modal = document.getElementById(id);
    if (modal) modal.classList.toggle('hidden', !show);
  }

  function setTxMode(mode) {
    activeTxMode = mode;
    ['COMPRA_DETALLADA', 'GASTO_RAPIDO', 'INGRESO', 'TRANSFERENCIA'].forEach((m) => {
      const form = document.getElementById('form-' + m);
      const btn = document.getElementById('mode-' + m);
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
    const mode = document.getElementById('item-mode').value;
    const hideNet = mode !== 'CONSUMO_RECURRENTE';
    document.getElementById('field-net-content').classList.toggle('hidden', hideNet);
    document.getElementById('field-unit').classList.toggle('hidden', hideNet);
    updateAdvisor();
    savePurchaseDraft();
  }

  function updateAdvisor() {
    const advisor = document.getElementById('live-price-advisor');
    const seasonEl = document.getElementById('shop-season');
    const qtyEl = document.getElementById('item-qty');
    const res = inventory.evaluateItem({
      mode: document.getElementById('item-mode').value,
      name: document.getElementById('item-name').value,
      storeName: document.getElementById('shop-store').value,
      price: document.getElementById('item-price').value,
      quantity: qtyEl ? qtyEl.value : 1,
      netContent: document.getElementById('item-content').value,
      unit: document.getElementById('item-unit').value,
      season: seasonEl ? seasonEl.value : 'COMUN'
    });

    if (!res.show) {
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
    const list = document.getElementById('cart-items-list');
    const itemsSum = currentCart.reduce((acc, i) => acc + i.price, 0);
    const subInput = document.getElementById('shop-subtotal');
    const discInput = document.getElementById('shop-discount');
    const subtotal = subInput && subInput.value !== '' ? Number(subInput.value) : itemsSum;
    const discount = discInput ? Math.max(0, Number(discInput.value) || 0) : 0;
    const finalTotal = Math.max(0, subtotal - discount);

    document.getElementById('cart-count').textContent = currentCart.length;
    document.getElementById('cart-total').textContent = fmtCLP(finalTotal);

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
    if (!calendarMod || !document.getElementById('cal-days-grid')) return;
    const gridData = calendarMod.buildMonthGrid(calYear, calMonth, state.transactions, state.entityFilter, state.accounts);
    document.getElementById('cal-month-title').textContent = gridData.monthLabel;

    document.getElementById('cal-days-grid').innerHTML = gridData.cells.map((c) => {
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

    document.getElementById('cal-selected-date-label').textContent = `Fecha: ${selectedDate}`;
    document.getElementById('cal-day-expense-badge').textContent = `-${fmtCLP(dayExpense)}`;

    document.getElementById('cal-day-tx-list').innerHTML = dayTxs.length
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

    const comp = calendarMod.getComparativeStats(selectedDate, calYear, calMonth, state.transactions, state.entityFilter, state.accounts);
    document.getElementById('cal-comp-subtitle').textContent = `Corte comparativo al día ${comp.refDay} de cada período`;

    document.getElementById('cal-comparative-cards').innerHTML = `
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

  function renderAll() {
    const state = store.getState();
    const f = state.entityFilter;

    ['ALL', 'PERSONAL', 'EMPRESA'].forEach((flt) => {
      const btn = document.getElementById('filter-' + flt);
      if (btn) {
        btn.className = (flt === f)
          ? 'px-2 py-1 rounded-lg bg-white text-slate-900 shadow-sm'
          : 'px-2 py-1 rounded-lg text-slate-600';
      }
    });

    const filteredAccounts = state.accounts.filter((a) => f === 'ALL' || a.entity === f);
    const totalBal = filteredAccounts.reduce((acc, a) => acc + a.balance, 0);

    document.getElementById('summary-scope-label').textContent =
      f === 'ALL' ? 'Patrimonio Consolidado' : (f === 'PERSONAL' ? 'Patrimonio Personal' : 'Capital Empresa');
    document.getElementById('total-balance-display').textContent = fmtCLP(totalBal);

    const filteredTx = state.transactions.filter((t) => {
      if (f === 'ALL') return true;
      if (t.type === 'TRANSFERENCIA') {
        const from = state.accounts.find((a) => a.id === t.fromAccountId);
        const to = state.accounts.find((a) => a.id === t.toAccountId);
        return (from && from.entity === f) || (to && to.entity === f);
      }
      return t.entity === f;
    });

    const incMonth = filteredTx.filter((t) => t.type === 'INGRESO').reduce((s, t) => s + t.amount, 0);
    const expMonth = filteredTx.filter((t) => t.type === 'GASTO').reduce((s, t) => s + t.amount, 0);
    document.getElementById('month-income-display').textContent = '+' + fmtCLP(incMonth);
    document.getElementById('month-expense-display').textContent = '-' + fmtCLP(expMonth);
    document.getElementById('month-net-display').textContent = fmtCLP(incMonth - expMonth);

    document.getElementById('accounts-list').innerHTML = filteredAccounts.map((acc) => `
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

    const accOptions = state.accounts.map((a) => `<option value="${a.id}">[${a.entity}] ${a.name} (${fmtCLP(a.balance)})</option>`).join('');
    ['shop-account', 'quick-exp-account', 'inc-account', 'trf-from', 'trf-to'].forEach((selId) => {
      const el = document.getElementById(selId);
      if (!el) return;
      const prevVal = el.value;
      el.innerHTML = accOptions;
      if (prevVal && Array.from(el.options).some((o) => o.value === prevVal)) {
        el.value = prevVal;
      }
    });

    const filteredBudgets = state.budgets.filter((b) => f === 'ALL' || b.entity === f);
    document.getElementById('budgets-list').innerHTML = filteredBudgets.map((b) => {
      const spent = filteredTx.filter((t) => t.type === 'GASTO' && t.category === b.category).reduce((s, t) => s + t.amount, 0);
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

    document.getElementById('tx-count-badge').textContent = filteredTx.length;
    document.getElementById('transactions-list').innerHTML = filteredTx.slice(0, 15).map((t) => {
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

    const recurrents = state.products.filter((p) => p.mode === 'CONSUMO_RECURRENTE');
    document.getElementById('products-datalist').innerHTML = state.products.map((p) => `<option value="${p.name}">`).join('');

    const bulkCandidates = recurrents.filter((p) => (p.monthlyPurchases || 0) >= 3);
    document.getElementById('bulk-suggestions-list').innerHTML = bulkCandidates.length
      ? bulkCandidates.map((p) => `<div>• <strong>${p.name}</strong> (~${p.monthlyPurchases}x/mes): conviene formato mayorista para ahorrar viajes.</div>`).join('')
      : '<div>Registra más compras recurrentes para sugerir compras por mayor.</div>';

    const lowStock = recurrents.filter((p) => p.stockCurrent <= p.stockMin);
    const replaceWear = state.products.filter((p) => p.mode === 'DESGASTE_USO' && p.status === 'REEMPLAZAR');
    const smartItems = [
      ...lowStock.map((p) => {
        const best = (p.priceHistory || []).slice().sort((a, b) => a.unitPrice - b.unitPrice)[0];
        return { name: p.name, reason: `Queda ${p.stockCurrent}${p.unit}`, bestStore: best ? `Mejor: ${best.store}` : 'Sin historial' };
      }),
      ...replaceWear.map((p) => ({ name: p.name, reason: `Reemplazo (${p.usesCount} usos)`, bestStore: `Antes: ${p.store}` }))
    ];

    document.getElementById('smart-list-badge').textContent = `${smartItems.length} ítems`;
    document.getElementById('smart-shopping-list').innerHTML = smartItems.length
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

    document.getElementById('pantry-stock-list').innerHTML = recurrents.map((p) => {
      const pct = Math.min(100, Math.round((p.stockCurrent / p.netContent) * 100
