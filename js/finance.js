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

  function addSimpleTransaction(type, accountId, category, amount, note) {
    const isExp = type === 'GASTO';
    const numAmount = Number(amount);
    if (!numAmount || numAmount <= 0) return { ok: false, message: 'Ingresa un monto válido' };

    const st = store.getState();
    const acc = st.accounts.find((a) => a.id === accountId);
    if (!acc) return { ok: false, message: 'Selecciona una cuenta válida' };

    acc.balance += isExp ? -numAmount : numAmount;
    st.transactions.unshift({
      id: 'tx_' + Date.now(),
      type: isExp ? 'GASTO' : 'INGRESO',
      entity: acc.entity,
      accountId: acc.id,
      category: category || 'General',
      amount: numAmount,
      note: (note && note.trim()) || category || 'Movimiento',
      date: new Date().toISOString().split('T')[0]
    });

    store.commit();
    return { ok: true };
  }

  function transferBetweenAccounts(fromId, toId, amount, note) {
    const numAmount = Number(amount);
    if (fromId === toId) return { ok: false, message: 'Elige dos cuentas distintas' };
    if (!numAmount || numAmount <= 0) return { ok: false, message: 'Ingresa un monto válido' };

    const st = store.getState();
    const fromAcc = st.accounts.find((a) => a.id === fromId);
    const toAcc = st.accounts.find((a) => a.id === toId);
    if (!fromAcc || !toAcc) return { ok: false, message: 'Cuentas no encontradas' };

    fromAcc.balance -= numAmount;
    toAcc.balance += numAmount;

    st.transactions.unshift({
      id: 'tx_' + Date.now(),
      type: 'TRANSFERENCIA',
      entity: 'ALL',
      fromAccountId: fromAcc.id,
      toAccountId: toAcc.id,
      amount: numAmount,
      note: `${(note && note.trim()) || 'Transferencia'} (${fromAcc.name} → ${toAcc.name})`,
      date: new Date().toISOString().split('T')[0]
    });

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
    addSimpleTransaction,
    transferBetweenAccounts,
    importWalletCSVText
  };
})();
