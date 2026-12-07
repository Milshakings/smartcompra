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

  function matchesEntity(t, entityFilter, accounts) {
    if (!entityFilter || entityFilter === 'ALL') return true;
    if (t.type === 'TRANSFERENCIA') {
      const from = (accounts || []).find((a) => a.id === t.fromAccountId);
      const to = (accounts || []).find((a) => a.id === t.toAccountId);
      return (from && from.entity === entityFilter) || (to && to.entity === entityFilter);
    }
    return t.entity === entityFilter;
  }

  function buildMonthGrid(year, monthIndex, transactions, entityFilter, accounts) {
    const firstDay = new Date(year, monthIndex, 1);
    const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
    const startWeekday = (firstDay.getDay() + 6) % 7;

    const txByDate = {};
    (transactions || []).forEach((t) => {
      if (!t || !t.date || !matchesEntity(t, entityFilter, accounts)) return;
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

  function sumPeriod(transactions, entityFilter, accounts, year, monthIndex, maxDay) {
    const prefix = `${year}-${pad2(monthIndex + 1)}-`;
    let income = 0;
    let expense = 0;

    (transactions || []).forEach((t) => {
      if (!t || !t.date || !t.date.startsWith(prefix)) return;
      if (!matchesEntity(t, entityFilter, accounts)) return;
      const dayNum = Number(t.date.slice(8, 10));
      if (maxDay && dayNum > maxDay) return;

      if (t.type === 'INGRESO') income += Number(t.amount || 0);
      if (t.type === 'GASTO') expense += Number(t.amount || 0);
    });

    return { income, expense, net: income - expense };
  }

  function sumYear(transactions, entityFilter, accounts, year, maxMonthIndex, maxDay) {
    let income = 0;
    let expense = 0;

    (transactions || []).forEach((t) => {
      if (!t || !t.date || !t.date.startsWith(`${year}-`)) return;
      if (!matchesEntity(t, entityFilter, accounts)) return;
      const mNum = Number(t.date.slice(5, 7)) - 1;
      const dNum = Number(t.date.slice(8, 10));
      if (maxMonthIndex !== undefined) {
        if (mNum > maxMonthIndex) return;
        if (mNum === maxMonthIndex && maxDay && dNum > maxDay) return;
      }
      if (t.type === 'INGRESO') income += Number(t.amount || 0);
      if (t.type === 'GASTO') expense += Number(t.amount || 0);
    });

    return { income, expense, net: income - expense };
  }

  function calcDeltaPct(currentVal, prevVal) {
    if (!prevVal) return currentVal > 0 ? '+100%' : '0%';
    const diff = ((currentVal - prevVal) / prevVal) * 100;
    const sign = diff > 0 ? '+' : '';
    return `${sign}${Math.round(diff)}%`;
  }

  function getComparativeStats(selectedISO, calYear, calMonth, transactions, entityFilter, accounts) {
    const parts = (selectedISO || getTodayISO()).split('-').map(Number);
    const refDay = parts[2] || new Date().getDate();

    const prevMonth = calMonth === 0 ? 11 : calMonth - 1;
    const prevMonthYear = calMonth === 0 ? calYear - 1 : calYear;

    const currentMonthFull = sumPeriod(transactions, entityFilter, accounts, calYear, calMonth);
    const currentMonthToDay = sumPeriod(transactions, entityFilter, accounts, calYear, calMonth, refDay);

    const prevMonthToDay = sumPeriod(transactions, entityFilter, accounts, prevMonthYear, prevMonth, refDay);
    const prevMonthFull = sumPeriod(transactions, entityFilter, accounts, prevMonthYear, prevMonth);

    const prevYearSameMonthToDay = sumPeriod(transactions, entityFilter, accounts, calYear - 1, calMonth, refDay);
    const prevYearSameMonthFull = sumPeriod(transactions, entityFilter, accounts, calYear - 1, calMonth);

    const currentYearYTD = sumYear(transactions, entityFilter, accounts, calYear, calMonth, refDay);
    const prevYearFull = sumYear(transactions, entityFilter, accounts, calYear - 1);

    return {
      refDay,
      currentMonthLabel: `${MONTHS_ES[calMonth]} ${calYear}`,
      prevMonthLabel: `${MONTHS_ES[prevMonth]} ${prevMonthYear}`,
      prevYearMonthLabel: `${MONTHS_ES[calMonth]} ${calYear - 1}`,
      currentMonthFull,
      currentMonthToDay,
      prevMonthToDay,
      prevMonthFull,
      prevYearSameMonthToDay,
      prevYearSameMonthFull,
      currentYearYTD,
      prevYearFull,
      vsPrevMonthToDayPct: calcDeltaPct(currentMonthToDay.expense, prevMonthToDay.expense),
      vsPrevYearMonthToDayPct: calcDeltaPct(currentMonthToDay.expense, prevYearSameMonthToDay.expense)
    };
  }

  function getDayTransactions(isoDate, transactions, entityFilter, accounts) {
    return (transactions || []).filter((t) => t.date === isoDate && matchesEntity(t, entityFilter, accounts));
  }

  window.AppModules.calendar = {
    getTodayISO,
    formatISO,
    buildMonthGrid,
    getComparativeStats,
    getDayTransactions,
    fmtShortCLP: (n) => {
      const val = Math.round(n || 0);
      if (val >= 1000000) return '$' + (val / 1000000).toFixed(1).replace('.0', '') + 'M';
      if (val >= 1000) return '$' + Math.round(val / 1000) + 'k';
      return store.fmtCLP(val);
    }
  };
})();
