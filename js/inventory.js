(function () {
  window.AppModules = window.AppModules || {};
  const store = window.AppModules.store;

  function evaluateItem(params) {
    const { mode, name, storeName, price, netContent, unit } = params;
    const numPrice = Number(price);
    const numContent = Number(netContent) || 1;

    if (mode !== 'CONSUMO_RECURRENTE' || !name || !numPrice) {
      return { show: false };
    }

    const st = store.getState();
    const existing = st.products.find(
      (p) => p.name.toLowerCase() === name.trim().toLowerCase() && p.mode === 'CONSUMO_RECURRENTE'
    );
    const currentUnitPrice = numPrice / numContent;
    const messages = [];
    let variant = 'neutral';

    if (existing) {
      const stockPct = Math.round((existing.stockCurrent / existing.netContent) * 100);
      if (stockPct > 60) {
        messages.push(`⚠️ <strong>Stock alto:</strong> Queda ~${stockPct}% (${existing.stockCurrent}${existing.unit}).`);
      }

      if (existing.priceHistory && existing.priceHistory.length > 0) {
        const best = existing.priceHistory.slice().sort((a, b) => a.unitPrice - b.unitPrice)[0];
        const factor = unit === 'un' ? 1 : 1000;
        const unitLabel = unit === 'un' ? 'un' : (unit === 'g' ? 'kg' : 'L');

        if (currentUnitPrice <= best.unitPrice) {
          variant = 'best';
          messages.push(`🏆 <strong>¡Aquí es mejor!</strong> ${store.fmtCLP(currentUnitPrice * factor)}/${unitLabel} (mejor que ${best.store}).`);
        } else {
          const diffPct = Math.round(((currentUnitPrice - best.unitPrice) / best.unitPrice) * 100);
          variant = 'warn';
          messages.push(`💡 <strong>Mejor en ${best.store}:</strong> ${store.fmtCLP(best.unitPrice * factor)}/${unitLabel} (+${diffPct}% aquí).`);
        }
      }
    } else {
      variant = 'new';
      messages.push(`✨ <strong>Nuevo producto:</strong> Se guardará como referencia${storeName ? ' en ' + storeName : ''}.`);
    }

    return { show: true, variant, html: messages.join('<br/>') };
  }

  function recordPurchase(accountId, storeName, cartItems) {
    if (!Array.isArray(cartItems) || cartItems.length === 0) {
      return { ok: false, message: 'Agrega al menos un ítem' };
    }

    const st = store.getState();
    const acc = st.accounts.find((a) => a.id === accountId);
    if (!acc) return { ok: false, message: 'Selecciona una cuenta válida' };

    const cleanStore = (storeName && storeName.trim()) || 'Comercio';
    const totalAmount = cartItems.reduce((s, i) => s + Number(i.price || 0), 0);
    const today = new Date().toISOString().split('T')[0];

    acc.balance -= totalAmount;

    cartItems.forEach((item) => {
      if (item.mode === 'CONSUMO_RECURRENTE') {
        let prod = st.products.find(
          (p) => p.name.toLowerCase() === item.name.toLowerCase() && p.mode === 'CONSUMO_RECURRENTE'
        );
        const unitPrice = item.price / item.netContent;
        if (prod) {
          prod.stockCurrent += item.netContent;
          prod.monthlyPurchases = (prod.monthlyPurchases || 1) + 1;
          prod.priceHistory.push({ store: cleanStore, price: item.price, unitPrice, date: today });
        } else {
          st.products.push({
            id: 'prod_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
            name: item.name,
            mode: 'CONSUMO_RECURRENTE',
            unit: item.unit,
            netContent: item.netContent,
            stockCurrent: item.netContent,
            stockMin: Math.round(item.netContent * 0.25),
            dailyRate: Math.max(10, Math.round(item.netContent / 15)),
            monthlyPurchases: 1,
            priceHistory: [{ store: cleanStore, price: item.price, unitPrice, date: today }]
          });
        }
      } else if (item.mode === 'DESGASTE_USO') {
        st.products.push({
          id: 'prod_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
          name: item.name,
          mode: 'DESGASTE_USO',
          unit: 'un',
          netContent: 1,
          purchasePrice: item.price,
          store: cleanStore,
          purchaseDate: today,
          usesCount: 1,
          status: 'NUEVO'
        });
      }
    });

    const hasClothing = cartItems.some((i) => i.mode === 'DESGASTE_USO');
    st.transactions.unshift({
      id: 'tx_' + Date.now(),
      type: 'GASTO',
      entity: acc.entity,
      accountId: acc.id,
      category: acc.entity === 'EMPRESA' ? 'Operación Empresa' : (hasClothing ? 'Vestuario' : 'Alimentación'),
      amount: totalAmount,
      note: `Compra en ${cleanStore} (${cartItems.length} ítems)`,
      date: today
    });

    store.commit();
    return { ok: true };
  }

  function simulateDay(prodId) {
    const st = store.getState();
    const prod = st.products.find((p) => p.id === prodId);
    if (!prod) return;
    prod.stockCurrent = Math.max(0, prod.stockCurrent - (prod.dailyRate || 50));
    store.commit();
  }

  function addWearUse(prodId) {
    const st = store.getState();
    const w = st.products.find((p) => p.id === prodId);
    if (!w) return;
    w.usesCount = (w.usesCount || 0) + 1;
    store.commit();
  }

  function toggleWearReplace(prodId) {
    const st = store.getState();
    const w = st.products.find((p) => p.id === prodId);
    if (!w) return;
    w.status = w.status === 'REEMPLAZAR' ? 'BUENO' : 'REEMPLAZAR';
    store.commit();
  }

  window.AppModules.inventory = {
    evaluateItem,
    recordPurchase,
    simulateDay,
    addWearUse,
    toggleWearReplace
  };
})();
