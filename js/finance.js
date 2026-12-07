(function () {
  window.AppModules = window.AppModules || {};
  const store = window.AppModules.store;

  function createAccount(name, entity, balance) {
    if (!name || !name.trim()) return { ok: false, message: 'Ingresa un nombre para la cuenta' };
    const st = store.getState();
    st.accounts.push({
      id: 'acc_' + Date.now(),
      name: name.trim(),
      entity: entity === 'EMPRESA' ? 'EMPRESA' : 'PERSONAL',
      balance: Number(balance) || 0
    });
    store.commit();
    return { ok: true };
  }

  function updateAccount(accountId, name, entity, balance) {
    if (!name || !name.trim()) return { ok: false, message: 'El nombre de la cuenta es obligatorio' };
    const st = store.getState();
    const acc = st.accounts.find((a) => a.id === accountId);
    if (!acc) return { ok: false, message: 'Cuenta no encontrada' };

    acc.name = name.trim();
    acc.entity = entity === 'EMPRESA' ? 'EMPRESA' : 'PERSONAL';
    acc.balance = Number.isNaN(Number(balance)) ? 0 : Number(balance);

    store.commit();
    return { ok: true };
  }

  function deleteAccount(accountId) {
    const st = store.getState();
    if (!Array.isArray(st.accounts)) return { ok: false, message: 'Sin cuentas disponibles' };
    if (st.accounts.length <= 1) {
      return { ok: false, message: 'Debes mantener al menos una cuenta activa' };
    }
    const idx = st.accounts.findIndex((a) => String(a.id) === String(accountId));
    if (idx === -1) return { ok: false, message: 'Cuenta no encontrada' };

    st.accounts.splice(idx, 1);
    store.commit();
    return { ok: true };
  }

  function addSimpleTransaction(type, accountId, category, amount, note, customDate) {
    const isExp = type === 'GASTO';
    const numAmount = Number(amount);
    if (!numAmount || numAmount <= 0) return { ok: false, message: 'Ingresa un monto válido' };

    const st = store.getState();
    const acc = st.accounts.find((a) => String(a.id) === String(accountId));
    if (!acc) return { ok: false, message: 'Selecciona una cuenta válida' };

    const txDate = (customDate && /^\d{4}-\d{2}-\d{2}$/.test(customDate))
      ? customDate
      : new Date().toISOString().split('T')[0];

    acc.balance += isExp ? -numAmount : numAmount;
    st.transactions.unshift({
      id: 'tx_' + Date.now() + '_' + Math.random().toString(36).slice(2, 5),
      type: isExp ? 'GASTO' : 'INGRESO',
      entity: acc.entity,
      accountId: acc.id,
      category: category || 'General',
      amount: numAmount,
      note: (note && note.trim()) || category || 'Movimiento',
      date: txDate
    });

    st.transactions.sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
    store.commit();
    return { ok: true };
  }

  function transferBetweenAccounts(fromId, toId, amount, note, customDate) {
    const numAmount = Number(amount);
    if (fromId === toId) return { ok: false, message: 'Elige dos cuentas distintas' };
    if (!numAmount || numAmount <= 0) return { ok: false, message: 'Ingresa un monto válido' };

    const st = store.getState();
    const fromAcc = st.accounts.find((a) => String(a.id) === String(fromId));
    const toAcc = st.accounts.find((a) => String(a.id) === String(toId));
    if (!fromAcc || !toAcc) return { ok: false, message: 'Cuentas no encontradas' };

    const txDate = (customDate && /^\d{4}-\d{2}-\d{2}$/.test(customDate))
      ? customDate
      : new Date().toISOString().split('T')[0];

    fromAcc.balance -= numAmount;
    toAcc.balance += numAmount;

    st.transactions.unshift({
      id: 'tx_' + Date.now() + '_' + Math.random().toString(36).slice(2, 5),
      type: 'TRANSFERENCIA',
      entity: 'ALL',
      fromAccountId: fromAcc.id,
      toAccountId: toAcc.id,
      amount: numAmount,
      note: `${(note && note.trim()) || 'Transferencia'} (${fromAcc.name} → ${toAcc.name})`,
      date: txDate
    });

    st.transactions.sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
    store.commit();
    return { ok: true };
  }

  function importWalletCSVText(csvText) {
    const st = store.getState();
    const lines = String(csvText || '').split(/\r?\n/).filter((l) => l.trim());
    let imported = 0;

    for (let i = 1; i < lines.length; i++) {
      const cols = lines[i].split(/[,;]/).map((c) => c.replace(/^"|"$/g, '').trim());
      if (cols.length < 3) continue;
      const accName = cols[0] || 'Wallet CSV';
      const category = cols[1] || 'General';
      const rawAmount = parseFloat(String(cols[2]).replace(/[^0-9.-]/g, ''));
      const date = cols[3] || new Date().toISOString().split('T')[0];
      const note = cols[4] || 'Importado Wallet';

      if (isNaN(rawAmount) || rawAmount === 0) continue;

      let acc = st.accounts.find((a) => a.name.toLowerCase() === accName.toLowerCase());
      if (!acc) {
        acc = { id: 'acc_w_' + Date.now() + '_' + i, name: accName, entity: 'PERSONAL', balance: 0 };
        st.accounts.push(acc);
      }

      acc.balance += rawAmount;
      st.transactions.unshift({
        id: 'tx_w_' + Date.now() + '_' + i,
        type: rawAmount > 0 ? 'INGRESO' : 'GASTO',
        entity: acc.entity,
        accountId: acc.id,
        category,
        amount: Math.abs(rawAmount),
        note,
        date
      });
      imported++;
    }

    if (imported > 0) store.commit();
    return imported;
  }

  window.AppModules.finance = {
    createAccount,
    updateAccount,
    deleteAccount,
    addSimpleTransaction,
    transferBetweenAccounts,
    importWalletCSVText
  };
})();
