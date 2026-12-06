(function () {
  window.AppModules = window.AppModules || {};

  const STORAGE_KEY = 'smartfinanzas_modular_v1';

  const THEMES = {
    emerald: { accent: '#059669', hover: '#047857', soft: '#ecfdf5', border: '#a7f3d0', text: '#065f46', heroFrom: '#0f172a', heroTo: '#064e3b' },
    ocean:   { accent: '#0284c7', hover: '#0369a1', soft: '#f0f9ff', border: '#bae6fd', text: '#075985', heroFrom: '#0f172a', heroTo: '#0c4a6e' },
    indigo:  { accent: '#4f46e5', hover: '#4338ca', soft: '#eef2ff', border: '#c7d2fe', text: '#3730a3', heroFrom: '#0f172a', heroTo: '#312e81' },
    amber:   { accent: '#d97706', hover: '#b45309', soft: '#fffbeb', border: '#fde68a', text: '#92400e', heroFrom: '#1c1917', heroTo: '#78350f' },
    slate:   { accent: '#1e293b', hover: '#0f172a', soft: '#f1f5f9', border: '#cbd5e1', text: '#0f172a', heroFrom: '#090d16', heroTo: '#334155' }
  };

  const DEFAULT_STATE = {
    entityFilter: 'ALL',
    themeKey: 'emerald',
    customIcon: null,
    accounts: [
      { id: 'acc_1', name: 'Cuenta Corriente Personal', entity: 'PERSONAL', balance: 680000 },
      { id: 'acc_2', name: 'Efectivo / Bip! Personal', entity: 'PERSONAL', balance: 45000 },
      { id: 'acc_3', name: 'Cuenta Vista Empresa', entity: 'EMPRESA', balance: 1450000 },
      { id: 'acc_4', name: 'Caja Chica Empresa', entity: 'EMPRESA', balance: 120000 }
    ],
    budgets: [
      { category: 'Alimentación', limit: 220000, entity: 'PERSONAL' },
      { category: 'Transporte', limit: 55000, entity: 'PERSONAL' },
      { category: 'Operación Empresa', limit: 350000, entity: 'EMPRESA' }
    ],
    products: [
      {
        id: 'prod_1',
        name: 'Avena Integral',
        mode: 'CONSUMO_RECURRENTE',
        unit: 'g',
        netContent: 1000,
        stockCurrent: 350,
        stockMin: 300,
        dailyRate: 60,
        monthlyPurchases: 3,
        priceHistory: [
          { store: 'La Vega', price: 1650, unitPrice: 1.65, date: '2026-11-20' },
          { store: 'Lider', price: 2290, unitPrice: 2.29, date: '2026-11-28' }
        ]
      },
      {
        id: 'prod_2',
        name: 'Leche Semidescremada 1L',
        mode: 'CONSUMO_RECURRENTE',
        unit: 'ml',
        netContent: 1000,
        stockCurrent: 900,
        stockMin: 1000,
        dailyRate: 350,
        monthlyPurchases: 4,
        priceHistory: [
          { store: 'Jumbo', price: 1090, unitPrice: 1.09, date: '2026-12-01' },
          { store: 'Lider', price: 980, unitPrice: 0.98, date: '2026-12-03' }
        ]
      },
      {
        id: 'prod_3',
        name: 'Zapatillas Training',
        mode: 'DESGASTE_USO',
        unit: 'un',
        netContent: 1,
        purchasePrice: 54990,
        store: 'Decathlon',
        purchaseDate: '2026-08-15',
        usesCount: 48,
        status: 'BUENO'
      }
    ],
    transactions: [
      { id: 'tx_1', type: 'INGRESO', entity: 'EMPRESA', accountId: 'acc_3', category: 'Facturación Empresa', amount: 850000, note: 'Servicios consultoría', date: '2026-12-02' },
      { id: 'tx_2', type: 'TRANSFERENCIA', entity: 'ALL', fromAccountId: 'acc_3', toAccountId: 'acc_1', amount: 400000, note: 'Retiro sueldo mensual', date: '2026-12-03' },
      { id: 'tx_3', type: 'GASTO', entity: 'PERSONAL', accountId: 'acc_1', category: 'Alimentación', amount: 34500, note: 'Compra Lider', date: '2026-12-04' }
    ]
  };

  function load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.accounts)) return parsed;
      }
    } catch (_) {}
    return JSON.parse(JSON.stringify(DEFAULT_STATE));
  }

  let state = load();

  function emitChange() {
    document.dispatchEvent(new CustomEvent('app:state-changed', { detail: state }));
  }

  function save(skipCloud) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (_) {}
    emitChange();
    if (!skipCloud && typeof window.__cloudHook === 'function') {
      try { window.__cloudHook(state); } catch (_) {}
    }
  }

  function applyTheme(key) {
    const t = THEMES[key] || THEMES.emerald;
    state.themeKey = key in THEMES ? key : 'emerald';
    const root = document.documentElement.style;
    root.setProperty('--accent', t.accent);
    root.setProperty('--accent-hover', t.hover);
    root.setProperty('--accent-soft', t.soft);
    root.setProperty('--accent-border', t.border);
    root.setProperty('--accent-text', t.text);
    root.setProperty('--hero-from', t.heroFrom);
    root.setProperty('--hero-to', t.heroTo);

    const metaTheme = document.getElementById('meta-theme-color');
    if (metaTheme) metaTheme.setAttribute('content', t.accent);

    document.querySelectorAll('.theme-btn').forEach((btn) => {
      const active = btn.getAttribute('data-theme') === state.themeKey;
      btn.className = 'theme-btn flex flex-col items-center gap-1 p-2 rounded-xl border text-[11px] font-semibold ' +
        (active ? 'border-slate-900 bg-slate-100 ring-1 ring-slate-900' : 'border-slate-200 bg-white');
    });
  }

  function applyCustomIcon(iconData) {
    if (!iconData) return;
    const container = document.getElementById('app-logo-container');
    const favicon = document.getElementById('dynamic-favicon');
    const appleIcon = document.getElementById('dynamic-apple-icon');
    if (!container) return;

    if (iconData.type === 'IMAGE' && iconData.value) {
      container.innerHTML = `<img src="${iconData.value}" class="w-full h-full object-cover" alt="Icono" />`;
      if (favicon) favicon.href = iconData.value;
      if (appleIcon) appleIcon.href = iconData.value;
    } else if (iconData.type === 'EMOJI') {
      const bg = iconData.bg || (THEMES[state.themeKey] || THEMES.emerald).accent;
      container.style.backgroundColor = bg;
      container.innerHTML = `<span class="text-xl">${iconData.value}</span>`;
      const svg = `data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'%3E%3Crect width='100' height='100' rx='24' fill='${encodeURIComponent(bg)}'/%3E%3Ctext x='50' y='68' font-size='54' text-anchor='middle'%3E${iconData.value}%3C/text%3E%3C/svg%3E`;
      if (favicon) favicon.href = svg;
      if (appleIcon) appleIcon.href = svg;
    }
  }

  window.AppModules.store = {
    fmtCLP: (n) => '$' + Math.round(n || 0).toLocaleString('es-CL'),
    getState: () => state,
    replaceState: (remoteState) => {
      if (remoteState && Array.isArray(remoteState.accounts)) {
        state = remoteState;
        applyTheme(state.themeKey || 'emerald');
        if (state.customIcon) applyCustomIcon(state.customIcon);
        save(true);
      }
    },
    commit: save,
    setEntityFilter: (filter) => {
      state.entityFilter = filter;
      save();
    },
    setTheme: (key) => {
      applyTheme(key);
      save();
    },
    setIcon: (iconData) => {
      state.customIcon = iconData;
      applyCustomIcon(iconData);
      save();
    },
    initVisuals: () => {
      applyTheme(state.themeKey || 'emerald');
      if (state.customIcon) applyCustomIcon(state.customIcon);
    }
  };
})();
