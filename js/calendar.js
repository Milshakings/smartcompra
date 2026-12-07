(function () {
  window.AppModules = window.AppModules || {};
  const store = window.AppModules.store;

  const MONTHS_ES = [
    'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
    'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'
  ];

  function pad2(n) {
    return n < 10 ? '0' + n : String(n);
  }

  function formatISO(year, monthIndex, day) {
    return `${year}-${pad2(monthIndex + 1)}-${pad2(day)}`;
  }

  function getTodayISO() {
    const now = new Date();
    return formatISO(now.getFullYear(), now.getMonth(), now.getDate());
  }

  function buildMonthGrid(year, monthIndex, transactions, entityFilter, accounts) {
    const firstDay = new Date(year, monthIndex, 1);
    const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
    const startWeekday = (firstDay.getDay() + 6) % 7;

    const txByDate = {};
    (transactions || []).forEach((t) => {
      if (!t || !t.date) return;
      if (entityFilter && entityFilter !== 'ALL') {
        if (t.type === 'TRANSFERENCIA') {
          const from = (accounts || []).find((a) => a.id === t.fromAccountId);
          const to = (accounts || []).find((a) => a.id === t.toAccountId);
          const match = (from && from.entity === entityFilter) || (to && to.entity === entityFilter);
          if (!match) return;
        } else if (t.entity !== entityFilter) {
          return;
        }
      }

      if (!txByDate[t.date]) {
        txByDate[t.date] = { items: [], expense: 0, income: 0 };
      }
      txByDate[t.date].items.push(t);
      if (t.type === 'GASTO') txByDate[t.date].expense += Number(t.amount || 0);
      if (t.type === 'INGRESO') txByDate[t.date].income += Number(t.amount || 0);
    });

    const cells = [];
    for (let i = 0; i < startWeekday; i++) {
      cells.push({ empty: true });
    }

    for (let d = 1; d <= daysInMonth; d++) {
      const iso = formatISO(year, monthIndex, d);
      const dayStats = txByDate[iso] || { items: [], expense: 0, income: 0 };
      cells.push({
        empty: false,
        day: d,
        iso,
        count: dayStats.items.length,
        expense: dayStats.expense,
        income: dayStats.income,
        items: dayStats.items
      });
    }

    return {
      year,
      monthIndex,
      monthLabel: `${MONTHS_ES[monthIndex]} ${year}`,
      cells
    };
  }

  function getDayTransactions(isoDate, transactions, entityFilter, accounts) {
    return (transactions || []).filter((t) => {
      if (t.date !== isoDate) return false;
      if (!entityFilter || entityFilter === 'ALL') return true;
      if (t.type === 'TRANSFERENCIA') {
        const from = (accounts || []).find((a) => a.id === t.fromAccountId);
        const to = (accounts || []).find((a) => a.id === t.toAccountId);
        return (from && from.entity === entityFilter) || (to && to.entity === entityFilter);
      }
      return t.entity === entityFilter;
    });
  }

  window.AppModules.calendar = {
    getTodayISO,
    formatISO,
    buildMonthGrid,
    getDayTransactions,
    fmtShortCLP: (n) => {
      const val = Math.round(n || 0);
      if (val >= 1000000) return '$' + (val / 1000000).toFixed(1).replace('.0', '') + 'M';
      if (val >= 1000) return '$' + Math.round(val / 1000) + 'k';
      return store.fmtCLP(val);
    }
  };
})();
