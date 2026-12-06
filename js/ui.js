(function () {
  window.AppModules = window.AppModules || {};
  const { store, finance, inventory } = window.AppModules;
  const { fmtCLP } = store;

  let currentCart = [];
  let activeTab = 'cuentas';
  let activeTxMode = 'COMPRA_DETALLADA';

  function switchTab(tab) {
    activeTab = tab;
    ['cuentas', 'registrar', 'despensa', 'ropa', 'cloud'].forEach((t) => {
      const view = document.getElementById('view-' + t);
      const nav = document.getElementById('nav-' + t);
      if (view) view.classList.toggle('hidden', t !== tab);
      if (nav) nav.className = (t === tab ? 'tab-active' : 'tab-inactive') + ' flex flex-col items-center justify-center gap-0.5';
    });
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
  }

  function toggleItemFields() {
    const mode = document.getElementById('item-mode').value;
    const hideNet = mode !== 'CONSUMO_RECURRENTE';
    document.getElementById('field-net-content').classList.toggle('hidden', hideNet);
    document.getElementById('field-unit').classList.toggle('hidden', hideNet);
    updateAdvisor();
  }

  function updateAdvisor() {
    const advisor = document.getElementById('live-price-advisor');
    const res = inventory.evaluateItem({
      mode: document.getElementById('item-mode').value,
      name: document.getElementById('item-name').value,
      storeName: document.getElementById('shop-store').value,
      price: document.getElementById('item-price').value,
      netContent: document.getElementById('item-content').value,
      unit: document.getElementById('item-unit').value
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
    const total = currentCart.reduce((acc, i) => acc + i.price, 0);
    document.getElementById('cart-count').textContent = currentCart.length;
    document.getElementById('cart-total').textContent = fmtCLP(total);

    list.innerHTML = currentCart.map((item, idx) => `
      <div class="flex items-center justify-between bg-slate-50 px-3 py-2 rounded-xl border border-slate-200 text-xs">
        <div>
          <span class="font-bold text-slate-800">${item.name}</span>
          <span class="text-slate-500 ml-1">${item.mode === 'CONSUMO_RECURRENTE' ? '(' + item.netContent + item.unit + ')' : '(Uso/Otro)'}</span>
        </div>
        <div class="flex items-center gap-2">
          <span class="font-bold text-slate-900">${fmtCLP(item.price)}</span>
          <button type="button" data-remove-cart="${idx}" class="text-rose-600 font-bold px-1">✕</button>
        </div>
      </div>
    `).join('');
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
      <div class="bg-white p-3 rounded-2xl border border-slate-200 card-shadow flex items-center justify-between">
        <div>
          <span class="text-[10px] font-extrabold px-2 py-0.5 rounded-md ${acc.entity === 'EMPRESA' ? 'bg-indigo-100 text-indigo-800' : 'badge-accent'}">
            ${acc.entity}
          </span>
          <div class="font-bold text-slate-800 text-xs mt-1">${acc.name}</div>
        </div>
        <div class="text-right font-extrabold text-sm ${acc.balance < 0 ? 'text-rose-600' : 'text-slate-900'}">
          ${fmtCLP(acc.balance)}
        </div>
      </div>
    `).join('');

    const accOptions = state.accounts.map((a) => `<option value="${a.id}">[${a.entity}] ${a.name} (${fmtCLP(a.balance)})</option>`).join('');
    ['shop-account', 'quick-exp-account', 'inc-account', 'trf-from', 'trf-to'].forEach((selId) => {
      const el = document.getElementById(selId);
      if (el) el.innerHTML = accOptions;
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
      return `
        <div class="py-2 flex items-center justify-between text-xs gap-2">
          <div class="min-w-0">
            <div class="font-bold text-slate-800 truncate">${t.note}</div>
            <div class="text-[10px] text-slate-400">${t.date} · ${isTrf ? 'Transferencia' : t.category}</div>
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
      const pct = Math.min(100, Math.round((p.stockCurrent / p.netContent) * 100));
      const daysLeft = p.dailyRate ? Math.floor(p.stockCurrent / p.dailyRate) : '?';
      const barColor = pct <= 25 ? 'bg-rose-500' : (pct <= 50 ? 'bg-amber-500' : 'bg-emerald-500');
      return `
        <div class="border border-slate-100 rounded-xl p-2.5 bg-slate-50/60 space-y-2">
          <div class="flex justify-between items-center text-xs gap-2">
            <div class="min-w-0">
              <span class="font-bold text-slate-800">${p.name}</span>
              <span class="text-[11px] text-slate-500 block">${p.stockCurrent}/${p.netContent}${p.unit} · ~${daysLeft} días</span>
            </div>
            <button type="button" data-sim-prod="${p.id}" class="bg-white border border-slate-300 px-2.5 py-1 rounded-lg font-bold text-[11px] shrink-0">
              -1 día
            </button>
          </div>
          <div class="w-full h-2 bg-slate-200 rounded-full overflow-hidden">
            <div class="${barColor} h-full rounded-full" style="width: ${pct}%"></div>
          </div>
        </div>
      `;
    }).join('');

    const wearables = state.products.filter((p) => p.mode === 'DESGASTE_USO');
    document.getElementById('wearables-list').innerHTML = wearables.length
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
                <span class="text-[11px] font-extrabold px-2 py-1 rounded-lg shrink-0 ${isRep ? 'bg-rose-100 text-rose-800' : 'bg-slate-100 text-slate-800'}">
                  ${fmtCLP(cpw)}/uso
                </span>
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

  function bindEvents() {
    document.querySelectorAll('[data-filter]').forEach((btn) => {
      btn.addEventListener('click', () => store.setEntityFilter(btn.getAttribute('data-filter')));
    });
    document.querySelectorAll('[data-tab]').forEach((btn) => {
      btn.addEventListener('click', () => switchTab(btn.getAttribute('data-tab')));
    });
    document.querySelectorAll('[data-txmode]').forEach((btn) => {
      btn.addEventListener('click', () => setTxMode(btn.getAttribute('data-txmode')));
    });

    document.getElementById('btn-open-new-account').addEventListener('click', () => toggleModal('modal-new-account', true));
    document.getElementById('btn-close-new-account').addEventListener('click', () => toggleModal('modal-new-account', false));
    document.getElementById('btn-save-new-account').addEventListener('click', () => {
      const res = finance.createAccount(
        document.getElementById('new-acc-name').value,
        document.getElementById('new-acc-entity').value,
        document.getElementById('new-acc-balance').value
      );
      if (!res.ok) return alert(res.message);
      document.getElementById('new-acc-name').value = '';
      toggleModal('modal-new-account', false);
    });

    ['shop-store', 'item-name', 'item-price', 'item-content'].forEach((id) => {
      document.getElementById(id).addEventListener('input', updateAdvisor);
    });
    document.getElementById('item-unit').addEventListener('change', updateAdvisor);
    document.getElementById('item-mode').addEventListener('change', toggleItemFields);

    document.getElementById('btn-add-cart-item').addEventListener('click', () => {
      const mode = document.getElementById('item-mode').value;
      const name = document.getElementById('item-name').value.trim();
      const price = Number(document.getElementById('item-price').value);
      const netContent = mode === 'CONSUMO_RECURRENTE' ? (Number(document.getElementById('item-content').value) || 1000) : 1;
      const unit = mode === 'CONSUMO_RECURRENTE' ? document.getElementById('item-unit').value : 'un';
      if (!name || price <= 0) return alert('Ingresa nombre y precio válido');
      currentCart.push({ mode, name, price, netContent, unit });
      document.getElementById('item-name').value = '';
      document.getElementById('item-price').value = '';
      document.getElementById('live-price-advisor').classList.add('hidden');
      renderCart();
    });

    document.getElementById('cart-items-list').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-remove-cart]');
      if (!btn) return;
      currentCart.splice(Number(btn.getAttribute('data-remove-cart')), 1);
      renderCart();
    });

    document.getElementById('btn-save-purchase').addEventListener('click', () => {
      const res = inventory.recordPurchase(
        document.getElementById('shop-account').value,
        document.getElementById('shop-store').value,
        currentCart
      );
      if (!res.ok) return alert(res.message);
      currentCart = [];
      renderCart();
      switchTab('cuentas');
    });

    document.getElementById('btn-save-expense').addEventListener('click', () => {
      const res = finance.addSimpleTransaction(
        'GASTO',
        document.getElementById('quick-exp-account').value,
        document.getElementById('quick-exp-category').value,
        document.getElementById('quick-exp-amount').value,
        document.getElementById('quick-exp-note').value
      );
      if (!res.ok) return alert(res.message);
      document.getElementById('quick-exp-amount').value = '';
      document.getElementById('quick-exp-note').value = '';
      switchTab('cuentas');
    });

    document.getElementById('btn-save-income').addEventListener('click', () => {
      const res = finance.addSimpleTransaction(
        'INGRESO',
        document.getElementById('inc-account').value,
        document.getElementById('inc-category').value,
        document.getElementById('inc-amount').value,
        document.getElementById('inc-note').value
      );
      if (!res.ok) return alert(res.message);
      document.getElementById('inc-amount').value = '';
      document.getElementById('inc-note').value = '';
      switchTab('cuentas');
    });

    document.getElementById('btn-execute-transfer').addEventListener('click', () => {
      const res = finance.transferBetweenAccounts(
        document.getElementById('trf-from').value,
        document.getElementById('trf-to').value,
        document.getElementById('trf-amount').value,
        document.getElementById('trf-note').value
      );
      if (!res.ok) return alert(res.message);
      document.getElementById('trf-amount').value = '';
      document.getElementById('trf-note').value = '';
      switchTab('cuentas');
    });

    document.getElementById('pantry-stock-list').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-sim-prod]');
      if (btn) inventory.simulateDay(btn.getAttribute('data-sim-prod'));
    });

    document.getElementById('wearables-list').addEventListener('click', (e) => {
      const useBtn = e.target.closest('[data-wear-use]');
      if (useBtn) return inventory.addWearUse(useBtn.getAttribute('data-wear-use'));
      const repBtn = e.target.closest('[data-wear-rep]');
      if (repBtn) inventory.toggleWearReplace(repBtn.getAttribute('data-wear-rep'));
    });

    document.querySelectorAll('.theme-btn').forEach((btn) => {
      btn.addEventListener('click', () => store.setTheme(btn.getAttribute('data-theme')));
    });

    document.querySelectorAll('.preset-emoji-btn').forEach((btn) => {
      btn.addEventListener('click', () => store.setIcon({ type: 'EMOJI', value: btn.getAttribute('data-emoji') }));
    });

    document.getElementById('icon-upload-input').addEventListener('change', (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = (ev) => store.setIcon({ type: 'IMAGE', value: ev.target.result });
      reader.readAsDataURL(file);
    });

    document.getElementById('wallet-csv-input').addEventListener('change', (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = (ev) => {
        const count = finance.importWalletCSVText(ev.target.result);
        document.getElementById('csv-import-feedback').textContent = `✅ ${count} movimientos importados.`;
      };
      reader.readAsText(file);
    });

    document.getElementById('btn-save-fb').addEventListener('click', () => {
      try {
        const cfg = JSON.parse(document.getElementById('firebase-config-input').value.trim());
        localStorage.setItem('smartfinanzas_fb_cfg', JSON.stringify(cfg));
        if (typeof window.__initFirebase === 'function') {
          window.__initFirebase(cfg);
          alert('Configuración guardada y conectando a Firebase.');
        } else {
          alert('Configuración guardada localmente.');
        }
      } catch (_) {
        alert('JSON inválido.');
      }
    });

    document.getElementById('btn-login-google').addEventListener('click', () => {
      if (typeof window.__googleLogin === 'function') {
        window.__googleLogin();
      } else {
        alert('Guarda primero tu firebaseConfig.');
      }
    });

    document.addEventListener('app:state-changed', renderAll);
  }

  window.AppModules.ui = {
    init: () => {
      store.initVisuals();
      bindEvents();
      setTxMode(activeTxMode);
      switchTab(activeTab);
      renderAll();
    }
  };
})();
