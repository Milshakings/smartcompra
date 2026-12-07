(function () {
  window.AppModules = window.AppModules || {};
  const store = window.AppModules.store;

  function evaluateItem(params) {
    const { mode, name, storeName, price, quantity, netContent, unit, season } = params;
    const numPrice = Number(price);
    const qty = Math.max(1, Number(quantity) || 1);
    const unitContent = Number(netContent) || 1;
    const totalContent = qty * unitContent;
    const currentSeason = season === 'OFERTA' ? 'OFERTA' : 'COMUN';

    if (mode !== 'CONSUMO_RECURRENTE' || !name || !numPrice) {
      return { show: false };
    }

    const st = store.getState();
    const existing = st.products.find(
      (p) => p.name.toLowerCase() === name.trim().toLowerCase() && p.mode === 'CONSUMO_RECURRENTE'
    );
    const currentUnitPrice = numPrice / totalContent;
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
        const seasonTag = currentSeason === 'OFERTA' ? ' [Oferta]' : ' [Común]';

        if (currentUnitPrice <= best.unitPrice) {
          variant = 'best';
          messages.push(`🏆 <strong>¡Aquí es mejor!</strong>${seasonTag} ${store.fmtCLP(currentUnitPrice * factor)}/${unitLabel} (mejor que ${best.store}).`);
        } else {
          const diffPct = Math.round(((currentUnitPrice - best.unitPrice) / best.unitPrice) * 100);
          variant = 'warn';
          messages.push(`💡 <strong>Mejor en ${best.store}:</strong> ${store.fmtCLP(best.unitPrice * factor)}/${unitLabel} (+${diffPct}% aquí).`);
        }
      }
    } else {
      variant = 'new';
      messages.push(`✨ <strong>Nuevo producto:</strong> Se guardarán ${totalContent}${unit} como referencia${storeName ? ' en ' + storeName : ''}.`);
    }

    return { show: true, variant, html: messages.join('<br/>') };
  }

  function recordPurchase(accountId, storeName, cartItems, meta) {
    if (!Array.isArray(cartItems) || cartItems.length === 0) {
      return { ok: false, message: 'Agrega al menos un ítem' };
    }

    const st = store.getState();
    const acc = st.accounts.find((a) => String(a.id) === String(accountId));
    if (!acc) return { ok: false, message: 'Selecciona una cuenta válida' };

    const info = meta || {};
    const season = info.season === 'OFERTA' ? 'OFERTA' : 'COMUN';
    const itemsSum = cartItems.reduce((s, i) => s + Number(i.price || 0), 0);
    const subtotal = info.subtotal !== undefined && info.subtotal !== '' ? Number(info.subtotal) : itemsSum;
    const discount = Math.max(0, Number(info.discount) || 0);
    const finalAmount = Math.max(0, subtotal - discount);

    const cleanStore = (storeName && storeName.trim()) || 'Comercio';
    const txDate = (info.date && /^\d{4}-\d{2}-\d{2}$/.test(info.date))
      ? info.date
      : new Date().toISOString().split('T')[0];
    const discountRatio = subtotal > 0 ? Math.max(0, (subtotal - discount) / subtotal) : 1;

    acc.balance -= finalAmount;

    cartItems.forEach((item) => {
      const effectiveItemPrice = Math.round(Number(item.price || 0) * discountRatio);
      const qty = Math.max(1, Number(item.quantity) || 1);
      const unitNet = Number(item.netContent) || 1;
      const addedStock = qty * unitNet;

      if (item.mode === 'CONSUMO_RECURRENTE') {
        let prod = st.products.find(
          (p) => p.name.toLowerCase() === item.name.toLowerCase() && p.mode === 'CONSUMO_RECURRENTE'
        );
        const unitPrice = effectiveItemPrice / addedStock;
        const entry = {
          store: cleanStore,
          price: effectiveItemPrice,
          quantity: qty,
          unitPrice,
          season,
          geo: info.geo || null,
          date: txDate
        };
        if (prod) {
          prod.stockCurrent += addedStock;
          if (prod.stockCurrent > prod.netContent) {
            prod.netContent = prod.stockCurrent;
          }
          prod.monthlyPurchases = (prod.monthlyPurchases || 1) + 1;
          prod.priceHistory.push(entry);
        } else {
          st.products.push({
            id: 'prod_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
            name: item.name,
            mode: 'CONSUMO_RECURRENTE',
            unit: item.unit,
            netContent: addedStock,
            stockCurrent: addedStock,
            stockMin: Math.max(1, Math.round(addedStock * 0.25)),
            dailyRate: item.unit === 'un' ? 1 : Math.max(10, Math.round(addedStock / 15)),
            monthlyPurchases: 1,
            priceHistory: [entry],
            consumptionLog: []
          });
        }
      } else if (item.mode === 'DESGASTE_USO') {
        for (let q = 0; q < qty; q++) {
          st.products.push({
            id: 'prod_' + Date.now() + '_' + q + '_' + Math.random().toString(36).slice(2, 6),
            name: qty > 1 ? `${item.name} #${q + 1}` : item.name,
            mode: 'DESGASTE_USO',
            unit: 'un',
            netContent: 1,
            purchasePrice: Math.round(effectiveItemPrice / qty),
            store: cleanStore,
            season,
            geo: info.geo || null,
            purchaseDate: txDate,
            usesCount: 1,
            status: 'NUEVO'
          });
        }
      }
    });

    const hasClothing = cartItems.some((i) => i.mode === 'DESGASTE_USO');
    const seasonLabel = season === 'OFERTA' ? 'Oferta' : 'Común';
    const geoLabel = info.geo && info.geo.address ? ` · ${info.geo.address}` : '';

    st.transactions.unshift({
      id: 'tx_' + Date.now(),
      type: 'GASTO',
      entity: acc.entity,
      accountId: acc.id,
      category: acc.entity === 'EMPRESA' ? 'Operación Empresa' : (hasClothing ? 'Vestuario' : 'Alimentación'),
      amount: finalAmount,
      subtotal,
      discount,
      season,
      geo: info.geo || null,
      receipt: info.receipt || null,
      note: `Compra en ${cleanStore} [${seasonLabel}]${discount > 0 ? ' · Desc. -' + store.fmtCLP(discount) : ''}${geoLabel}`,
      date: txDate
    });

    st.transactions.sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
    store.commit();
    return { ok: true };
  }

  function consumeProduct(prodId, amountConsumed, customDate) {
    const st = store.getState();
    const prod = st.products.find((p) => p.id === prodId);
    if (!prod) return { ok: false, message: 'Producto no encontrado' };

    const qty = Number(amountConsumed);
    if (!qty || qty <= 0) return { ok: false, message: 'Ingresa una cantidad mayor a 0' };

    const dateStr = (customDate && /^\d{4}-\d{2}-\d{2}$/.test(customDate))
      ? customDate
      : new Date().toISOString().split('T')[0];

    prod.stockCurrent = Math.max(0, Number((prod.stockCurrent - qty).toFixed(2)));
    if (!Array.isArray(prod.consumptionLog)) prod.consumptionLog = [];
    prod.consumptionLog.unshift({ amount: qty, date: dateStr });
    if (prod.consumptionLog.length > 30) prod.consumptionLog.length = 30;

    store.commit();
    return { ok: true };
  }

  function updateProduct(prodId, patch) {
    const st = store.getState();
    const prod = st.products.find((p) => p.id === prodId);
    if (!prod) return { ok: false, message: 'Producto no encontrado' };
    if (patch.name && patch.name.trim()) prod.name = patch.name.trim();

    if (prod.mode === 'CONSUMO_RECURRENTE') {
      if (patch.stockCurrent !== undefined) {
        prod.stockCurrent = Math.max(0, Number(patch.stockCurrent) || 0);
        if (prod.stockCurrent > prod.netContent) prod.netContent = prod.stockCurrent;
      }
      if (patch.stockMin !== undefined) prod.stockMin = Math.max(0, Number(patch.stockMin) || 0);
      if (patch.dailyRate !== undefined) prod.dailyRate = Math.max(0.1, Number(patch.dailyRate) || 1);
    } else if (prod.mode === 'DESGASTE_USO') {
      if (patch.purchasePrice !== undefined) prod.purchasePrice = Math.max(0, Number(patch.purchasePrice) || 0);
      if (patch.usesCount !== undefined) prod.usesCount = Math.max(1, Number(patch.usesCount) || 1);
    }

    store.commit();
    return { ok: true };
  }

  function deleteProduct(prodId) {
    const st = store.getState();
    const idx = st.products.findIndex((p) => p.id === prodId);
    if (idx === -1) return { ok: false, message: 'Producto no encontrado' };
    st.products.splice(idx, 1);
    store.commit();
    return { ok: true };
  }

  function simulateDay(prodId) {
    const st = store.getState();
    const prod = st.products.find((p) => p.id === prodId);
    if (!prod) return;
    consumeProduct(prodId, prod.dailyRate || 1);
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
    consumeProduct,
    updateProduct,
    deleteProduct,
    simulateDay,
    addWearUse,
    toggleWearReplace
  };
})();
