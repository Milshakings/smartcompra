(function () {
  window.AppModules = window.AppModules || {};
  const { store, finance, inventory } = window.AppModules;
  const geoReceipt = window.AppModules.geoReceipt || null;
  const calendarMod = window.AppModules.calendar || null;
  const fmtCLP = (store && store.fmtCLP) || ((n) => '$' + Number(n || 0).toLocaleString('es-CL'));

  const GMAPS_KEY_STORAGE = 'smartfinanzas_gmaps_key';
  const AI_KEY_STORAGE = 'smartfinanzas_ai_vision_key';
  const THEME_STORAGE_KEY = 'smartfinanzas_theme_v1';
  const ICON_STORAGE_KEY = 'smartfinanzas_icon_v1';
  const PURCHASE_DRAFT_KEY = 'smartfinanzas_purchase_draft_v1';
  const CAMERA_SESSION_KEY = 'smartfinanzas_camera_session_v1';
  const now = new Date();

  const THEMES = {
    emerald: {
      '--accent': '#059669',
      '--accent-hover': '#047857',
      '--accent-soft': '#ecfdf5',
      '--accent-border': '#a7f3d0',
      '--accent-text': '#065f46',
      '--hero-from': '#0f172a',
      '--hero-to': '#064e3b'
    },
    ocean: {
      '--accent': '#0284c7',
      '--accent-hover': '#0369a1',
      '--accent-soft': '#f0f9ff',
      '--accent-border': '#bae6fd',
      '--accent-text': '#075985',
      '--hero-from': '#0f172a',
      '--hero-to': '#0c4a6e'
    },
    amber: {
      '--accent': '#d97706',
      '--accent-hover': '#b45309',
      '--accent-soft': '#fffbeb',
      '--accent-border': '#fde68a',
      '--accent-text': '#92400e',
      '--hero-from': '#1e293b',
      '--hero-to': '#78350f'
    },
    violet: {
      '--accent': '#7c3aed',
      '--accent-hover': '#6d28d9',
      '--accent-soft': '#f5f3ff',
      '--accent-border': '#ddd6fe',
      '--accent-text': '#5b21b6',
      '--hero-from': '#0f172a',
      '--hero-to': '#4c1d95'
    }
  };

  let currentCart = [];
  let currentReceipts = [];
  const modeReceipts = {
    GASTO_RAPIDO: [],
    INGRESO: [],
    TRANSFERENCIA: []
  };
  let currentGeo = null;
  let activeTab = 'cuentas';
  let activeTxMode = 'COMPRA_DETALLADA';
  let editingAccountId = null;
  let editingProductId = null;
  let editingTxId = null;
  let calYear = now.getFullYear();
  let calMonth = now.getMonth();
  let selectedDate = calendarMod ? calendarMod.getTodayISO() : now.toISOString().split('T')[0];

  // Estado del Chatbot / MCP
  let aiChatHistory = [
    {
      role: 'bot',
      text: '¡Hola! Sube la foto de una boleta o escríbeme qué compraste o qué usaste de tu despensa (ej: "Boleta Lider: 6 aguas $4.500, 12 huevos $3.800" o "usé 2 huevos y 40g almendras").'
    }
  ];
  let aiPendingReceipts = [];
  let aiProposedAction = null; // { actionType: 'COMPRA' | 'CONSUMO', storeName, items: [...] }

  function $(id) {
    return document.getElementById(id);
  }

  function on(id, evt, fn) {
    const el = $(id);
    if (el) el.addEventListener(evt, fn);
  }

  function safeStorageSet(storage, key, value) {
    try {
      storage.setItem(key, value);
      return true;
    } catch (_) {
      return false;
    }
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
    }, 2800);
  }

  function applyTheme(themeName) {
    const vars = THEMES[themeName] || THEMES.emerald;
    Object.entries(vars).forEach(([k, v]) => {
      document.documentElement.style.setProperty(k, v);
    });

    const header = document.querySelector('header');
    if (header) {
      header.style.background = `linear-gradient(135deg, ${vars['--hero-from']} 0%, ${vars['--hero-to']} 100%)`;
      header.style.borderColor = vars['--accent'];
    }

    document.querySelectorAll('.btn-accent').forEach((el) => {
      el.style.backgroundColor = vars['--accent'];
      el.style.borderColor = vars['--accent-hover'];
      el.style.color = '#ffffff';
    });

    safeStorageSet(localStorage, THEME_STORAGE_KEY, themeName);
  }

  function getBrandIconTarget() {
    if ($('app-brand-icon')) return $('app-brand-icon');
    const header = document.querySelector('header');
    if (!header) return null;
    const candidates = header.querySelectorAll('span, div, button');
    for (const el of candidates) {
      if (el.children.length === 0 && el.textContent && el.textContent.trim().length <= 4) {
        if (/[\u{1F300}-\u{1FAFF}💰🏦💳📊📈]/u.test(el.textContent.trim())) {
          return el;
        }
      }
    }
    return null;
  }

  function applyBrandIcon(iconData) {
    const box = getBrandIconTarget();
    if (!box || !iconData) return;
    if (
      typeof iconData === 'string' &&
      (iconData.startsWith('data:image') || iconData.startsWith('http') || iconData.startsWith('./'))
    ) {
      box.innerHTML = `<img src="${iconData}" alt="Logo" class="w-full h-full object-cover rounded-lg" />`;
    } else {
      box.textContent = iconData;
    }
    safeStorageSet(localStorage, ICON_STORAGE_KEY, iconData);
  }

  function restoreAppearance() {
    try {
      const savedTheme = localStorage.getItem(THEME_STORAGE_KEY);
      applyTheme(THEMES[savedTheme] ? savedTheme : 'emerald');
      const savedIcon = localStorage.getItem(ICON_STORAGE_KEY);
      if (savedIcon) applyBrandIcon(savedIcon);
    } catch (_) {}
  }

  function normalizeReceiptList(val) {
    if (!val) return [];
    if (Array.isArray(val)) return val.filter(Boolean);
    return [val];
  }

  function compressImageToDataUrl(file, maxDim = 1280, quality = 0.78) {
    return new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = (ev) => {
        const rawUrl = ev.target?.result;
        if (!rawUrl || typeof Image === 'undefined') {
          return resolve(rawUrl || null);
        }
        const img = new Image();
        img.onload = () => {
          try {
            let { width, height } = img;
            if (width > maxDim || height > maxDim) {
              if (width >= height) {
                height = Math.round((height * maxDim) / width);
                width = maxDim;
              } else {
                width = Math.round((width * maxDim) / height);
                height = maxDim;
              }
            }
            const canvas = document.createElement('canvas');
            canvas.width = Math.max(1, width);
            canvas.height = Math.max(1, height);
            const ctx = canvas.getContext('2d');
            if (!ctx) return resolve(rawUrl);
            ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
            resolve(canvas.toDataURL('image/jpeg', quality));
          } catch (_) {
            resolve(rawUrl);
          }
        };
        img.onerror = () => resolve(rawUrl);
        img.src = rawUrl;
      };
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(file);
    });
  }

  function readSingleFile(file) {
    return new Promise(async (resolve) => {
      if (!file) return resolve(null);
      const isImage =
        (file.type && file.type.startsWith('image/')) ||
        /\.(jpg|jpeg|png|webp|heic|heif)$/i.test(file.name || '');

      if (isImage) {
        const dataUrl = await compressImageToDataUrl(file);
        return resolve({
          name: file.name || `foto_${Date.now()}.jpg`,
          mimeType: 'image/jpeg',
          size: file.size || 0,
          dataUrl
        });
      }

      if (geoReceipt && typeof geoReceipt.readReceiptFile === 'function') {
        try {
          const parsed = await geoReceipt.readReceiptFile(file);
          if (parsed) return resolve(parsed);
        } catch (_) {}
      }

      const reader = new FileReader();
      reader.onload = () => {
        resolve({
          name: file.name || `archivo_${Date.now()}`,
          mimeType: file.type || 'application/octet-stream',
          size: file.size || 0,
          dataUrl: null
        });
      };
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(file);
    });
  }

  async function readFilesAsList(fileList) {
    const arr = Array.from(fileList || []);
    const results = [];
    for (const f of arr) {
      const parsed = await readSingleFile(f);
      if (parsed) results.push(parsed);
    }
    return results;
  }

  // =========================================================================
  // MOTOR MCP / CHATBOT DE BOLETAS Y DESPENSA
  // =========================================================================

  function parseNaturalTextToItems(text) {
    const clean = String(text || '').trim();
    const isConsume = /\b(us[eé]|consum[ií]|gast[eé]\s+de\s+despensa|saqu[eé]|descuenta|descontar|com[ií])\b/i.test(clean) &&
      !/\$|\b(boleta|compr[eé]|supermercado|lider|jumbo|unimarc|santa isabel|tottus)\b/i.test(clean);

    // Detectar nombre de comercio si existe
    let storeName = 'Compra';
    const storeMatch = clean.match(/\b(?:en|boleta|supermercado|tienda)\s+([A-ZÁÉÍÓÚÑa-záéíóúñ0-9\s]{2,22}?)(?=[,.:;\n$]|$)/i);
    if (storeMatch && storeMatch[1]) {
      storeName = storeMatch[1].trim();
    }

    // Separar por comas, saltos de línea o " y "
    const segments = clean
      .replace(/^.*?(?:boleta|compr[eé]|us[eé]|consum[ií]|descuenta|descontar)\s*[:\-]?\s*/i, '')
      .split(/[,;\n]+|\s+y\s+/i)
      .map((s) => s.trim())
      .filter(Boolean);

    const items = [];
    segments.forEach((seg) => {
      // Extraer precio ($12.500 o 12500 al final)
      let price = 0;
      const priceMatch = seg.match(/\$\s*([\d.]+)|\b(\d{3,7})\s*$/);
      if (priceMatch) {
        const rawNum = (priceMatch[1] || priceMatch[2] || '0').replace(/\./g, '');
        price = Number(rawNum) || 0;
      }

      const withoutPrice = seg.replace(/\$\s*[\d.]+|\b\d{3,7}\s*$/g, '').trim();

      // Caso A: "500 g de almendras" o "40g almendras" o "1.5 L leche"
      const weightMatch = withoutPrice.match(/^(\d+(?:[.,]\d+)?)\s*(g|gr|grs|gramos|kg|kilos|ml|cc|l|lt|lts|litros)\s*(?:de\s+)?(.+)$/i);
      if (weightMatch) {
        const val = Number(weightMatch[1].replace(',', '.')) || 1;
        const rawU = weightMatch[2].toLowerCase();
        const unit = rawU.startsWith('k')
          ? 'kg'
          : rawU.startsWith('g')
          ? 'g'
          : rawU.startsWith('m') || rawU === 'cc'
          ? 'ml'
          : 'L';
        items.push({
          name: capitalizeFirst(weightMatch[3].trim()),
          quantity: 1,
          netContent: val,
          unit,
          price
        });
        return;
      }

      // Caso B: "6 aguas" o "12 huevos" o "2x leche protein"
      const qtyMatch = withoutPrice.match(/^(\d+)\s*(?:x|un|unidades|botellas|cajas|paquetes)?\s*(?:de\s+)?(.+)$/i);
      if (qtyMatch && qtyMatch[2].trim().length >= 2) {
        items.push({
          name: capitalizeFirst(qtyMatch[2].trim()),
          quantity: Math.max(1, Number(qtyMatch[1]) || 1),
          netContent: 1,
          unit: 'un',
          price
        });
        return;
      }

      // Caso C: Solo nombre
      if (withoutPrice.length >= 2) {
        items.push({
          name: capitalizeFirst(withoutPrice),
          quantity: 1,
          netContent: 1,
          unit: 'un',
          price
        });
      }
    });

    return {
      actionType: isConsume ? 'CONSUMO' : 'COMPRA',
      storeName,
      items
    };
  }

  function capitalizeFirst(str) {
    if (!str) return '';
    return str.charAt(0).toUpperCase() + str.slice(1);
  }

  async function analyzeReceiptsWithVisionAPI(receiptsList, userPrompt) {
    const apiKey = (localStorage.getItem(AI_KEY_STORAGE) || '').trim();
    const images = receiptsList.filter((r) => r && r.dataUrl);
    if (!apiKey || !images.length) return null;

    const systemPrompt =
      'Eres un lector experto de boletas de compra y despensa en Chile. Devuelve SOLO JSON válido con este formato exacto: ' +
      '{"actionType":"COMPRA","storeName":"Nombre local","items":[{"name":"Producto","quantity":1,"netContent":1,"unit":"un|g|kg|ml|L","price":1000}]}. ' +
      'Si un producto viene por unidades/botellas/huevos usa unit="un", quantity=cantidad y netContent=1. ' +
      'Si viene por peso/volumen (ej. 500g almendras) usa quantity=1, netContent=500, unit="g".';

    // Detectar si es clave Gemini (AIza...) o OpenAI (sk-...)
    if (apiKey.startsWith('AIza')) {
      const parts = [{ text: `${systemPrompt}\nNota usuario: ${userPrompt || 'Desglosa esta boleta'}` }];
      images.forEach((img) => {
        const base64 = img.dataUrl.split(',')[1];
        if (base64) {
          parts.push({
            inline_data: {
              mime_type: 'image/jpeg',
              data: base64
            }
          });
        }
      });

      const resp = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts }],
            generationConfig: { responseMimeType: 'application/json' }
          })
        }
      );
      if (!resp.ok) throw new Error('No se pudo analizar la boleta con Gemini.');
      const data = await resp.json();
      const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
      return JSON.parse(rawText);
    }

    if (apiKey.startsWith('sk-')) {
      const content = [{ type: 'text', text: `${systemPrompt}\nNota usuario: ${userPrompt || 'Desglosa esta boleta'}` }];
      images.forEach((img) => {
        content.push({ type: 'image_url', image_url: { url: img.dataUrl } });
      });

      const resp = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`
        },
        body: JSON.stringify({
          model: 'gpt-4o-mini',
          response_format: { type: 'json_object' },
          messages: [{ role: 'user', content }]
        })
      });
      if (!resp.ok) throw new Error('No se pudo analizar la boleta con OpenAI.');
      const data = await resp.json();
      const rawText = data?.choices?.[0]?.message?.content || '';
      return JSON.parse(rawText);
    }

    return null;
  }

  function openAIChatModal(prefillHint) {
    toggleModal('modal-ai-assistant', true);
    if (prefillHint && $('ai-chat-input')) {
      $('ai-chat-input').placeholder = prefillHint;
    }
    renderAIChatModal();
  }

  function renderAIChatModal() {
    const msgsBox = $('ai-chat-messages');
    if (msgsBox) {
      msgsBox.innerHTML = aiChatHistory
        .map((m) => {
          const isUser = m.role === 'user';
          return `
            <div class="flex ${isUser ? 'justify-end' : 'justify-start'}">
              <div class="max-w-[85%] rounded-2xl px-3 py-2 text-xs leading-relaxed ${
                isUser
                  ? 'bg-slate-900 text-white rounded-br-xs'
                  : 'bg-slate-100 text-slate-800 border border-slate-200 rounded-bl-xs'
              }">
                ${m.text}
              </div>
            </div>
          `;
        })
        .join('');
      msgsBox.scrollTop = msgsBox.scrollHeight;
    }

    // Miniaturas pendientes en el chat
    const pendingBox = $('ai-chat-pending-photos');
    if (pendingBox) {
      if (!aiPendingReceipts.length) {
        pendingBox.innerHTML = '';
        pendingBox.classList.add('hidden');
      } else {
        pendingBox.classList.remove('hidden');
        pendingBox.innerHTML = `
          <div class="flex items-center gap-2 overflow-x-auto py-1">
            ${aiPendingReceipts
              .map(
                (r, idx) => `
              <div class="relative shrink-0 w-14 h-14 rounded-xl overflow-hidden border border-slate-300 bg-white">
                ${
                  r.dataUrl
                    ? `<img src="${r.dataUrl}" class="w-full h-full object-cover" />`
                    : `<div class="w-full h-full flex items-center justify-center text-[10px] font-bold">📄</div>`
                }
                <button type="button" data-ai-rm-photo="${idx}" class="absolute top-0.5 right-0.5 bg-rose-600 text-white rounded-full w-4 h-4 text-[9px] font-bold leading-none">✕</button>
              </div>
            `
              )
              .join('')}
          </div>
        `;
      }
    }

    // Tarjeta editable de desglose propuesto
    const propBox = $('ai-proposed-card');
    if (propBox) {
      if (!aiProposedAction || !aiProposedAction.items.length) {
        propBox.innerHTML = '';
        propBox.classList.add('hidden');
      } else {
        const isConsume = aiProposedAction.actionType === 'CONSUMO';
        const st = store ? store.getState() : { accounts: [] };
        const accOpts = (st.accounts || [])
          .map((a) => `<option value="${a.id}">[${a.entity}] ${a.name}</option>`)
          .join('');
        const totalAmt = aiProposedAction.items.reduce((s, it) => s + Number(it.price || 0), 0);

        propBox.classList.remove('hidden');
        propBox.innerHTML = `
          <div class="rounded-2xl border-2 border-emerald-500/40 bg-emerald-50/50 p-3 space-y-2.5">
            <div class="flex items-center justify-between">
              <span class="text-xs font-extrabold text-slate-900">
                ${isConsume ? '🍽️ Descontar de Despensa' : '🧾 Desglose de Compra'}
              </span>
              <button type="button" id="btn-ai-add-row" class="text-[11px] font-bold px-2 py-0.5 rounded-lg bg-white border border-slate-300 text-slate-700">
                + Ítem
              </button>
            </div>

            ${
              !isConsume
                ? `
              <div class="grid grid-cols-2 gap-2">
                <div>
                  <label class="block text-[10px] font-bold text-slate-600 mb-0.5">Cuenta de pago</label>
                  <select id="ai-prop-account" class="w-full rounded-lg border border-slate-300 px-2 py-1.5 text-[11px] bg-white font-semibold">
                    ${accOpts}
                  </select>
                </div>
                <div>
                  <label class="block text-[10px] font-bold text-slate-600 mb-0.5">Local / Comercio</label>
                  <input type="text" id="ai-prop-store" value="${aiProposedAction.storeName || 'Compra'}" class="w-full rounded-lg border border-slate-300 px-2 py-1.5 text-[11px] bg-white font-semibold" />
                </div>
              </div>
            `
                : ''
            }

            <div class="space-y-1.5 max-h-48 overflow-y-auto">
              ${aiProposedAction.items
                .map(
                  (it, idx) => `
                <div class="bg-white rounded-xl border border-slate-200 p-2 space-y-1.5 text-xs">
                  <div class="flex items-center gap-1.5">
                    <input type="text" data-ai-field="name" data-ai-idx="${idx}" value="${it.name}" placeholder="Producto" class="flex-1 rounded-lg border border-slate-200 px-2 py-1 text-xs font-bold text-slate-800" />
                    <button type="button" data-ai-del-row="${idx}" class="text-rose-600 font-bold px-1.5 py-0.5 rounded bg-rose-50 text-[11px]">✕</button>
                  </div>
                  <div class="grid ${isConsume ? 'grid-cols-2' : 'grid-cols-3'} gap-1.5">
                    <div>
                      <span class="block text-[9px] text-slate-400 font-bold">${it.unit === 'un' ? 'Cantidad' : 'Peso/Vol'}</span>
                      <input type="number" step="any" data-ai-field="amount" data-ai-idx="${idx}" value="${it.unit === 'un' ? it.quantity : it.netContent}" class="w-full rounded-lg border border-slate-200 px-2 py-1 text-xs font-semibold" />
                    </div>
                    <div>
                      <span class="block text-[9px] text-slate-400 font-bold">Medida</span>
                      <select data-ai-field="unit" data-ai-idx="${idx}" class="w-full rounded-lg border border-slate-200 px-1.5 py-1 text-xs bg-white font-semibold">
                        <option value="un" ${it.unit === 'un' ? 'selected' : ''}>un</option>
                        <option value="g" ${it.unit === 'g' ? 'selected' : ''}>g</option>
                        <option value="ml" ${it.unit === 'ml' ? 'selected' : ''}>ml</option>
                        <option value="kg" ${it.unit === 'kg' ? 'selected' : ''}>kg</option>
                        <option value="L" ${it.unit === 'L' ? 'selected' : ''}>L</option>
                      </select>
                    </div>
                    ${
                      !isConsume
                        ? `
                      <div>
                        <span class="block text-[9px] text-slate-400 font-bold">Precio ($)</span>
                        <input type="number" data-ai-field="price" data-ai-idx="${idx}" value="${it.price || 0}" class="w-full rounded-lg border border-slate-200 px-2 py-1 text-xs font-bold text-slate-900" />
                      </div>
                    `
                        : ''
                    }
                  </div>
                </div>
              `
                )
                .join('')}
            </div>

            <button type="button" id="btn-ai-confirm-action" class="w-full py-2.5 rounded-xl btn-accent text-xs font-extrabold shadow-sm">
              ${
                isConsume
                  ? `✅ Descontar ${aiProposedAction.items.length} producto(s) de Despensa`
                  : `✅ Guardar Compra (${fmtCLP(totalAmt)}) y Sumar a Despensa`
              }
            </button>
          </div>
        `;
      }
    }
  }

  async function processAIChatSubmission() {
    const input = $('ai-chat-input');
    const text = (input?.value || '').trim();
    const hasPhotos = aiPendingReceipts.length > 0;

    if (!text && !hasPhotos) {
      return showNotice('Sube una boleta o escribe qué compraste/usaste.', true);
    }

    if (text) {
      aiChatHistory.push({ role: 'user', text });
    } else {
      aiChatHistory.push({ role: 'user', text: `📷 Subí ${aiPendingReceipts.length} foto(s) de boleta.` });
    }
    if (input) input.value = '';
    renderAIChatModal();

    try {
      let parsed = null;
      if (hasPhotos) {
        aiChatHistory.push({ role: 'bot', text: '⏳ Analizando boleta...' });
        renderAIChatModal();
        parsed = await analyzeReceiptsWithVisionAPI(aiPendingReceipts, text);
        aiChatHistory.pop();
      }

      if (!parsed && text) {
        parsed = parseNaturalTextToItems(text);
      }

      if (parsed && Array.isArray(parsed.items) && parsed.items.length) {
        aiProposedAction = {
          actionType: parsed.actionType || 'COMPRA',
          storeName: parsed.storeName || 'Compra',
          items: parsed.items.map((it) => ({
            name: it.name || 'Producto',
            quantity: Number(it.quantity || 1),
            netContent: Number(it.netContent || 1),
            unit: it.unit || 'un',
            price: Number(it.price || 0)
          }))
        };
        aiChatHistory.push({
          role: 'bot',
          text:
            aiProposedAction.actionType === 'CONSUMO'
              ? `Listo, detecté ${aiProposedAction.items.length} producto(s) para descontar de tu despensa. Revisa y confirma abajo:`
              : `Listo, desglosé ${aiProposedAction.items.length} producto(s). Revisa cantidades o precios si hace falta y confirma abajo:`
        });
      } else {
        // Si subió foto sin API key de visión configurada, creamos una fila lista para completar rápido
        aiProposedAction = {
          actionType: 'COMPRA',
          storeName: 'Compra',
          items: [{ name: text || 'Producto boleta', quantity: 1, netContent: 1, unit: 'un', price: 0 }]
        };
        aiChatHistory.push({
          role: 'bot',
          text: 'Adjunté tu foto de boleta. Escribe los productos en el chat (ej: "6 aguas $4200, 500g almendras $6500") o edita la lista abajo para guardar todo junto.'
        });
      }
    } catch (err) {
      aiChatHistory.push({
        role: 'bot',
        text: `⚠️ ${err.message || 'No pude leer la imagen automáticamente.'} Puedes escribir los ítems aquí mismo (ej: "12 huevos $3800, 1L leche $1300").`
      });
    }

    renderAIChatModal();
  }

  function executeAIProposedAction() {
    if (!aiProposedAction || !aiProposedAction.items.length || !store) return;
    const st = store.getState();

    if (aiProposedAction.actionType === 'CONSUMO') {
      let appliedCount = 0;
      aiProposedAction.items.forEach((it) => {
        const prod = (st.products || []).find(
          (p) => p.mode === 'CONSUMO_RECURRENTE' && String(p.name || '').toLowerCase() === String(it.name || '').toLowerCase()
        );
        const qtyToUse = it.unit === 'un' ? Number(it.quantity || 1) : Number(it.netContent || 1);
        if (prod) {
          applyProductConsumption(prod.id, qtyToUse, selectedDate);
          appliedCount += 1;
        }
      });

      aiChatHistory.push({
        role: 'bot',
        text:
          appliedCount > 0
            ? `✅ Descontado en tu despensa (${appliedCount} producto(s) actualizado(s)).`
            : '⚠️ No encontré esos nombres exactos en tu despensa. Agrégalos primero o revisa el nombre.'
      });
      aiProposedAction = null;
      renderAIChatModal();
      return;
    }

    // Caso COMPRA
    const accId = $('ai-prop-account')?.value || (st.accounts[0] && st.accounts[0].id);
    const acc = (st.accounts || []).find((a) => String(a.id) === String(accId));
    if (!acc) return showNotice('Crea o selecciona una cuenta primero.', true);

    const storeName = ($('ai-prop-store')?.value || aiProposedAction.storeName || 'Compra').trim();
    const txDate = selectedDate || new Date().toISOString().split('T')[0];
    const meta = { storeName, date: txDate, season: 'COMUN', geo: null };

    let totalAmount = 0;
    aiProposedAction.items.forEach((it) => {
      const price = Math.max(0, Number(it.price || 0));
      totalAmount += price;
      syncItemToPantry(
        st,
        {
          name: it.name,
          price,
          quantity: it.unit === 'un' ? Math.max(1, Number(it.quantity || 1)) : 1,
          mode: 'CONSUMO_RECURRENTE',
          netContent: it.unit === 'un' ? 1 : Math.max(0.1, Number(it.netContent || 1)),
          unit: it.unit || 'un',
          storeName
        },
        meta
      );
    });

    if (totalAmount > 0) {
      acc.balance -= totalAmount;
      st.transactions.unshift({
        id: 'tx_' + Date.now() + '_' + Math.random().toString(36).slice(2, 5),
        type: 'GASTO',
        entity: acc.entity,
        accountId: acc.id,
        category: 'Alimentación',
        amount: totalAmount,
        note: `${storeName} (${aiProposedAction.items.map((i) => i.name).join(', ')})`,
        date: txDate,
        receipt: aiPendingReceipts[0] || null,
        receipts: aiPendingReceipts.slice(),
        geo: null
      });
      st.transactions.sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
    }

    store.commit();
    aiChatHistory.push({
      role: 'bot',
      text: `🎉 ¡Guardado! Se sumaron ${aiProposedAction.items.length} producto(s) a tu Despensa${totalAmount > 0 ? ` y se descontó ${fmtCLP(totalAmount)} de ${acc.name}` : ''}.`
    });
    aiProposedAction = null;
    aiPendingReceipts = [];
    renderAll();
    renderAIChatModal();
    showNotice('Compra y despensa actualizadas.');
  }

  // =========================================================================
  // PERSISTENCIA Y FOTOS
  // =========================================================================

  function persistCameraSessionSnapshot() {
    const payload = {
      activeTab,
      activeTxMode,
      quickAccount: $('quick-exp-account')?.value || '',
      quickCategory: $('quick-exp-category')?.value || '',
      quickAmount: $('quick-exp-amount')?.value || '',
      quickNote: $('quick-exp-note')?.value || '',
      quickDate: $('quick-exp-date')?.value || selectedDate,
      incAccount: $('inc-account')?.value || '',
      incCategory: $('inc-category')?.value || '',
      incAmount: $('inc-amount')?.value || '',
      incNote: $('inc-note')?.value || '',
      incDate: $('inc-date')?.value || selectedDate,
      trfFrom: $('trf-from')?.value || '',
      trfTo: $('trf-to')?.value || '',
      trfAmount: $('trf-amount')?.value || '',
      trfNote: $('trf-note')?.value || '',
      trfDate: $('trf-date')?.value || selectedDate,
      currentReceipts,
      modeReceipts,
      aiPendingReceipts
    };
    safeStorageSet(sessionStorage, CAMERA_SESSION_KEY, JSON.stringify(payload));
  }

  function restoreCameraSessionSnapshot() {
    try {
      const raw = sessionStorage.getItem(CAMERA_SESSION_KEY);
      if (!raw) return;
      const snap = JSON.parse(raw);
      if (!snap) return;

      if (snap.activeTab) activeTab = snap.activeTab;
      if (snap.activeTxMode) activeTxMode = snap.activeTxMode;
      if (Array.isArray(snap.currentReceipts)) currentReceipts = snap.currentReceipts;
      if (Array.isArray(snap.aiPendingReceipts)) aiPendingReceipts = snap.aiPendingReceipts;
      if (snap.modeReceipts) {
        modeReceipts.GASTO_RAPIDO = normalizeReceiptList(snap.modeReceipts.GASTO_RAPIDO);
        modeReceipts.INGRESO = normalizeReceiptList(snap.modeReceipts.INGRESO);
        modeReceipts.TRANSFERENCIA = normalizeReceiptList(snap.modeReceipts.TRANSFERENCIA);
      }

      if (snap.quickAccount && $('quick-exp-account')) $('quick-exp-account').value = snap.quickAccount;
      if (snap.quickCategory && $('quick-exp-category')) $('quick-exp-category').value = snap.quickCategory;
      if (snap.quickAmount && $('quick-exp-amount')) $('quick-exp-amount').value = snap.quickAmount;
      if (snap.quickNote && $('quick-exp-note')) $('quick-exp-note').value = snap.quickNote;
      if (snap.quickDate && $('quick-exp-date')) $('quick-exp-date').value = snap.quickDate;

      if (snap.incAccount && $('inc-account')) $('inc-account').value = snap.incAccount;
      if (snap.incCategory && $('inc-category')) $('inc-category').value = snap.incCategory;
      if (snap.incAmount && $('inc-amount')) $('inc-amount').value = snap.incAmount;
      if (snap.incNote && $('inc-note')) $('inc-note').value = snap.incNote;
      if (snap.incDate && $('inc-date')) $('inc-date').value = snap.incDate;

      if (snap.trfFrom && $('trf-from')) $('trf-from').value = snap.trfFrom;
      if (snap.trfTo && $('trf-to')) $('trf-to').value = snap.trfTo;
      if (snap.trfAmount && $('trf-amount')) $('trf-amount').value = snap.trfAmount;
      if (snap.trfNote && $('trf-note')) $('trf-note').value = snap.trfNote;
      if (snap.trfDate && $('trf-date')) $('trf-date').value = snap.trfDate;
    } catch (_) {}
  }

  function renderReceiptGallery(list, statusId, previewId, scopeType, modeKey) {
    const statusEl = $(statusId);
    const previewWrap = $(previewId);
    if (!statusEl || !previewWrap) return;

    const items = normalizeReceiptList(list);
    if (!items.length) {
      statusEl.textContent = '';
      previewWrap.innerHTML = '';
      previewWrap.classList.add('hidden');
      return;
    }

    statusEl.textContent = `✅ ${items.length} foto(s)/archivo(s) lista(s)`;
    previewWrap.classList.remove('hidden');

    previewWrap.innerHTML = `
      <div class="grid grid-cols-2 gap-2">
        ${items
          .map((item, idx) => {
            const rmAttrs =
              scopeType === 'draft'
                ? `data-rm-draft-idx="${idx}"`
                : `data-rm-mode="${modeKey}" data-rm-idx="${idx}"`;
            if (item.dataUrl) {
              return `
              <div class="relative rounded-xl overflow-hidden border border-slate-200 bg-white p-1.5 shadow-2xs">
                <img src="${item.dataUrl}" alt="${item.name || 'Boleta'}" class="w-full h-24 object-cover rounded-lg bg-slate-100" />
                <div class="flex items-center justify-between gap-1 pt-1 text-[10px]">
                  <span class="text-slate-700 font-semibold truncate">${item.name || `Foto ${idx + 1}`}</span>
                  <button type="button" ${rmAttrs} class="text-rose-600 font-bold px-1.5 py-0.5 rounded bg-rose-50 shrink-0">✕</button>
                </div>
              </div>
            `;
            }
            return `
            <div class="rounded-xl border border-slate-200 bg-white p-2 flex items-center justify-between gap-1 text-[10px]">
              <span class="font-semibold text-slate-700 truncate">📄 ${item.name || 'Archivo'}</span>
              <button type="button" ${rmAttrs} class="text-rose-600 font-bold px-1.5 py-0.5 rounded bg-rose-50 shrink-0">✕</button>
            </div>
          `;
          })
          .join('')}
      </div>
    `;
  }

  function renderAllReceiptGalleries() {
    renderReceiptGallery(currentReceipts, 'receipt-file-status', 'receipt-draft-preview', 'draft', null);
    ['GASTO_RAPIDO', 'INGRESO', 'TRANSFERENCIA'].forEach((m) => {
      renderReceiptGallery(modeReceipts[m], `receipt-status-${m}`, `receipt-preview-${m}`, 'mode', m);
    });
  }

  function savePurchaseDraft() {
    const baseDraft = {
      activeTab,
      activeTxMode,
      accountId: $('shop-account')?.value || '',
      storeName: $('shop-store')?.value || '',
      date: $('shop-date')?.value || selectedDate,
      season: $('shop-season')?.value || 'COMUN',
      subtotal: $('shop-subtotal')?.value || '',
      discount: $('shop-discount')?.value || '0',
      itemKind: $('item-kind-simple')?.value || 'UNIT_ITEM',
      itemName: $('item-name')?.value || '',
      itemQty: $('item-qty')?.value || '1',
      itemPrice: $('item-price')?.value || '',
      itemContent: $('item-content')?.value || '1',
      itemUnit: $('item-unit')?.value || 'un',
      cart: currentCart,
      geo: currentGeo
    };

    if (!safeStorageSet(localStorage, PURCHASE_DRAFT_KEY, JSON.stringify({ ...baseDraft, receipts: currentReceipts }))) {
      safeStorageSet(localStorage, PURCHASE_DRAFT_KEY, JSON.stringify({ ...baseDraft, receipts: [] }));
    }
    persistCameraSessionSnapshot();
  }

  function clearPurchaseDraft() {
    currentCart = [];
    currentReceipts = [];
    currentGeo = null;
    if ($('shop-store')) $('shop-store').value = '';
    if ($('shop-subtotal')) $('shop-subtotal').value = '';
    if ($('shop-discount')) $('shop-discount').value = '0';
    if ($('item-name')) $('item-name').value = '';
    if ($('item-price')) $('item-price').value = '';
    if ($('item-qty')) $('item-qty').value = '1';
    if ($('receipt-camera-input')) $('receipt-camera-input').value = '';
    if ($('receipt-file-input')) $('receipt-file-input').value = '';
    if ($('shop-geo-label')) {
      $('shop-geo-label').textContent = '';
      $('shop-geo-label').classList.add('hidden');
    }
    if ($('live-price-advisor')) $('live-price-advisor').classList.add('hidden');
    renderReceiptGallery(currentReceipts, 'receipt-file-status', 'receipt-draft-preview', 'draft', null);
    try {
      localStorage.removeItem(PURCHASE_DRAFT_KEY);
    } catch (_) {}
    persistCameraSessionSnapshot();
    renderCart();
  }

  function restorePurchaseDraft() {
    try {
      const raw = localStorage.getItem(PURCHASE_DRAFT_KEY);
      if (!raw) return;
      const d = JSON.parse(raw);
      if (!d) return;

      if (Array.isArray(d.cart)) currentCart = d.cart;
      if (d.geo) currentGeo = d.geo;
      if (!currentReceipts.length) {
        if (Array.isArray(d.receipts)) currentReceipts = d.receipts;
        else if (d.receipt) currentReceipts = [d.receipt];
      }

      if (d.accountId && $('shop-account')) {
        const sel = $('shop-account');
        if (Array.from(sel.options).some((o) => o.value === d.accountId)) sel.value = d.accountId;
      }
      if (d.storeName && $('shop-store')) $('shop-store').value = d.storeName;
      if (d.date && $('shop-date')) $('shop-date').value = d.date;
      if (d.season && $('shop-season')) $('shop-season').value = d.season;
      if (d.subtotal !== undefined && $('shop-subtotal')) $('shop-subtotal').value = d.subtotal;
      if (d.discount !== undefined && $('shop-discount')) $('shop-discount').value = d.discount;

      if (d.itemKind && $('item-kind-simple')) $('item-kind-simple').value = d.itemKind;
      if (d.itemName && $('item-name')) $('item-name').value = d.itemName;
      if (d.itemQty && $('item-qty')) $('item-qty').value = d.itemQty;
      if (d.itemPrice && $('item-price')) $('item-price').value = d.itemPrice;
      if (d.itemContent && $('item-content')) $('item-content').value = d.itemContent;
      if (d.itemUnit && $('item-unit')) $('item-unit').value = d.itemUnit;

      if (currentGeo && currentGeo.address && $('shop-geo-label')) {
        const geoEl = $('shop-geo-label');
        geoEl.textContent = `📍 ${currentGeo.address}`;
        geoEl.classList.remove('hidden');
      }

      if (d.activeTab) activeTab = d.activeTab;
      if (d.activeTxMode) activeTxMode = d.activeTxMode;
    } catch (_) {}
  }

  function syncItemToPantry(st, item, meta) {
    if (!st || !item || item.mode === 'DESGASTE_USO') return;
    st.products = Array.isArray(st.products) ? st.products : [];
    const cleanName = String(item.name || '').trim();
    if (!cleanName) return;

    const qty = Math.max(1, Number(item.quantity || 1));
    const netContent = Math.max(0.1, Number(item.netContent || 1));
    const addedStock = qty * netContent;
    const unit = item.unit || 'un';
    const price = Math.max(0, Number(item.price || 0));
    const storeName = meta?.storeName || item.storeName || 'Compra';
    const txDate = meta?.date || new Date().toISOString().split('T')[0];

    let prod = st.products.find(
      (p) => p.mode === 'CONSUMO_RECURRENTE' && String(p.name || '').toLowerCase() === cleanName.toLowerCase()
    );

    if (prod) {
      prod.stockCurrent = Number(prod.stockCurrent || 0) + addedStock;
      prod.netContent = Math.max(Number(prod.netContent || 0), addedStock, netContent);
      prod.unit = unit;
      prod.monthlyPurchases = Number(prod.monthlyPurchases || 0) + 1;
      prod.priceHistory = Array.isArray(prod.priceHistory) ? prod.priceHistory : [];
      prod.priceHistory.unshift({
        date: txDate,
        store: storeName,
        price,
        unitPrice: addedStock > 0 ? price / addedStock : price
      });
    } else {
      st.products.unshift({
        id: 'prod_' + Date.now() + '_' + Math.random().toString(36).slice(2, 5),
        name: cleanName,
        mode: 'CONSUMO_RECURRENTE',
        stockCurrent: addedStock,
        stockMin: Math.max(1, Math.round(addedStock * 0.25)),
        netContent: Math.max(addedStock, netContent),
        unit,
        dailyRate: unit === 'un' ? 1 : Math.max(1, Math.round(addedStock * 0.1)),
        monthlyPurchases: 1,
        priceHistory: [
          {
            date: txDate,
            store: storeName,
            price,
            unitPrice: addedStock > 0 ? price / addedStock : price
          }
        ],
        consumptionLog: []
      });
    }
  }

  function addExistingPantryItem(name, stockVal, unitVal, stepVal) {
    if (!store) return;
    const cleanName = String(name || '').trim();
    const stock = Math.max(0.01, Number(stockVal || 0));
    const unit = unitVal || 'un';
    const step = Math.max(0.01, Number(stepVal || (unit === 'un' ? 1 : 40)));

    if (!cleanName) return showNotice('Escribe el nombre del producto.', true);
    if (!stock || stock <= 0) return showNotice('Indica cuánto tienes actualmente.', true);

    const st = store.getState();
    st.products = Array.isArray(st.products) ? st.products : [];

    const existing = st.products.find(
      (p) => p.mode === 'CONSUMO_RECURRENTE' && String(p.name || '').toLowerCase() === cleanName.toLowerCase()
    );

    if (existing) {
      existing.stockCurrent = Math.round((Number(existing.stockCurrent || 0) + stock) * 100) / 100;
      existing.netContent = Math.max(Number(existing.netContent || 0), existing.stockCurrent);
      existing.unit = unit;
      existing.dailyRate = step;
    } else {
      st.products.unshift({
        id: 'prod_' + Date.now() + '_' + Math.random().toString(36).slice(2, 5),
        name: cleanName,
        mode: 'CONSUMO_RECURRENTE',
        stockCurrent: stock,
        stockMin: Math.max(1, Math.round(stock * 0.2)),
        netContent: stock,
        unit,
        dailyRate: step,
        monthlyPurchases: 0,
        priceHistory: [],
        consumptionLog: []
      });
    }

    store.commit();
    renderAll();
    showNotice(`${cleanName} guardado en despensa (${stock} ${unit}).`);
  }

  function applyProductConsumption(prodId, amountToConsume, consumeDate) {
    if (!store) return;
    const st = store.getState();
    const prod = (st.products || []).find((p) => String(p.id) === String(prodId));
    if (!prod) return;

    const current = Math.max(0, Number(prod.stockCurrent || 0));
    if (current <= 0) {
      showNotice(`${prod.name} ya está en 0 ${prod.unit}.`, true);
      return;
    }

    const used = Math.min(current, Math.max(0.01, Number(amountToConsume) || 0));
    const roundedUsed = Math.round(used * 100) / 100;
    const nextStock = Math.max(0, Math.round((current - roundedUsed) * 100) / 100);
    const logDate = consumeDate || selectedDate || new Date().toISOString().split('T')[0];

    prod.stockCurrent = nextStock;
    prod.consumptionLog = Array.isArray(prod.consumptionLog) ? prod.consumptionLog : [];
    prod.consumptionLog.unshift({
      amount: roundedUsed,
      date: logDate
    });

    store.commit();
    renderAll();

    if (nextStock === 0) {
      showNotice(`✅ ${prod.name} terminado (pasó a Lista de Reposición).`);
    } else {
      showNotice(`Descontaste ${roundedUsed} ${prod.unit} de ${prod.name} (quedan ${nextStock} ${prod.unit}).`);
    }
  }

  function revertTxBalance(st, tx) {
    const accounts = st.accounts || [];
    const amt = Number(tx.amount || 0);
    if (tx.type === 'GASTO') {
      const acc = accounts.find((a) => String(a.id) === String(tx.accountId));
      if (acc) acc.balance = Number(acc.balance || 0) + amt;
    } else if (tx.type === 'INGRESO') {
      const acc = accounts.find((a) => String(a.id) === String(tx.accountId));
      if (acc) acc.balance = Number(acc.balance || 0) - amt;
    } else if (tx.type === 'TRANSFERENCIA') {
      const fromAcc = accounts.find((a) => String(a.id) === String(tx.fromAccountId));
      const toAcc = accounts.find((a) => String(a.id) === String(tx.toAccountId));
      if (fromAcc) fromAcc.balance = Number(fromAcc.balance || 0) + amt;
      if (toAcc) toAcc.balance = Number(toAcc.balance || 0) - amt;
    }
  }

  function applyTxBalance(st, tx) {
    const accounts = st.accounts || [];
    const amt = Number(tx.amount || 0);
    if (tx.type === 'GASTO') {
      const acc = accounts.find((a) => String(a.id) === String(tx.accountId));
      if (acc) acc.balance = Number(acc.balance || 0) - amt;
    } else if (tx.type === 'INGRESO') {
      const acc = accounts.find((a) => String(a.id) === String(tx.accountId));
      if (acc) acc.balance = Number(acc.balance || 0) + amt;
    } else if (tx.type === 'TRANSFERENCIA') {
      const fromAcc = accounts.find((a) => String(a.id) === String(tx.fromAccountId));
      const toAcc = accounts.find((a) => String(a.id) === String(tx.toAccountId));
      if (fromAcc) fromAcc.balance = Number(fromAcc.balance || 0) - amt;
      if (toAcc) toAcc.balance = Number(toAcc.balance || 0) + amt;
    }
  }

  function deleteTransactionById(txId) {
    if (!store) return;
    const st = store.getState();
    const idx = (st.transactions || []).findIndex((t) => String(t.id) === String(txId));
    if (idx === -1) return;
    const [removed] = st.transactions.splice(idx, 1);
    revertTxBalance(st, removed);
    store.commit();
    renderAll();
    showNotice('Movimiento eliminado.');
  }

  function openEditTransactionModal(txId) {
    if (!store) return;
    const tx = (store.getState().transactions || []).find((t) => String(t.id) === String(txId));
    if (!tx) return;
    editingTxId = txId;

    if ($('edit-tx-note')) $('edit-tx-note').value = tx.note || '';
    if ($('edit-tx-amount')) $('edit-tx-amount').value = tx.amount || 0;
    if ($('edit-tx-category')) $('edit-tx-category').value = tx.category || 'Alimentación';
    if ($('edit-tx-date')) $('edit-tx-date').value = tx.date || selectedDate;
    if ($('edit-tx-remove-receipt')) $('edit-tx-remove-receipt').checked = false;

    const list = normalizeReceiptList(tx.receipts || tx.receipt);
    const prevBox = $('edit-tx-receipt-preview');
    if (prevBox) {
      if (list.length) {
        prevBox.innerHTML = `<div class="grid grid-cols-2 gap-1.5">${list
          .map((r) =>
            r.dataUrl
              ? `<img src="${r.dataUrl}" alt="${r.name || 'Boleta'}" class="w-full h-24 object-cover rounded-lg border border-slate-200 bg-slate-50" />`
              : `<div class="text-[11px] text-slate-600 bg-slate-50 p-2 rounded-lg border border-slate-200 truncate">📄 ${r.name || 'Boleta'}</div>`
          )
          .join('')}</div>`;
      } else {
        prevBox.innerHTML = `<div class="text-[11px] text-slate-400">Sin boletas adjuntas.</div>`;
      }
    }

    toggleModal('modal-edit-tx', true);
  }

  function getNormalizedItemConfig() {
    const kind = $('item-kind-simple')?.value || 'UNIT_ITEM';
    const qty = Math.max(1, Number($('item-qty')?.value || 1));

    if (kind === 'WEAR_ITEM') {
      return {
        mode: 'DESGASTE_USO',
        quantity: qty,
        netContent: 1,
        unit: 'un'
      };
    }

    if (kind === 'WEIGHT_ITEM') {
      return {
        mode: 'CONSUMO_RECURRENTE',
        quantity: qty,
        netContent: Math.max(0.1, Number($('item-content')?.value || 100)),
        unit: $('item-unit')?.value || 'g'
      };
    }

    return {
      mode: 'CONSUMO_RECURRENTE',
      quantity: qty,
      netContent: 1,
      unit: 'un'
    };
  }

  function simplifyProductRegistrationUI() {
    // Banner notorio del Chatbot IA / MCP en Registrar
    const regSection = $('view-registrar');
    if (regSection && !$('ai-banner-registrar')) {
      const banner = document.createElement('div');
      banner.id = 'ai-banner-registrar';
      banner.className = 'rounded-2xl p-3.5 text-white shadow-md flex items-center justify-between gap-3 cursor-pointer active:scale-[0.99] transition';
      banner.style.background = 'linear-gradient(135deg, #0f172a 0%, #065f46 100%)';
      banner.innerHTML = `
        <div class="space-y-0.5">
          <div class="text-xs font-extrabold flex items-center gap-1.5">
            <span>✨ Escanear Boleta con IA</span>
            <span class="text-[9px] uppercase px-1.5 py-0.5 rounded bg-white/20">Rápido</span>
          </div>
          <p class="text-[11px] text-slate-200 leading-snug">Sube una foto o dicta la compra y se desglosa sola sin anotar 1 por 1.</p>
        </div>
        <button type="button" class="px-3 py-2 rounded-xl bg-white text-slate-900 text-xs font-extrabold shrink-0 shadow-xs">
          Abrir IA
        </button>
      `;
      banner.addEventListener('click', () => openAIChatModal('Sube tu boleta o escribe: "6 aguas $4200, 12 huevos $3800"...'));
      regSection.insertBefore(banner, regSection.firstChild);
    }

    const purchaseForm = $('form-COMPRA_DETALLADA');
    if (purchaseForm) {
      if (!$('shop-date')) {
        const storeInput = $('shop-store');
        const anchor = storeInput?.parentElement?.parentElement || purchaseForm;
        const dateWrap = document.createElement('div');
        dateWrap.innerHTML = `
          <label class="block text-xs font-semibold text-slate-600 mb-1">Fecha</label>
          <input type="date" id="shop-date" value="${selectedDate}" class="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs bg-white" />
        `;
        anchor.appendChild(dateWrap);
      }

      const oldModeSel = $('item-mode');
      if (oldModeSel && !$('item-kind-simple')) {
        const modeParent = oldModeSel.parentElement;
        oldModeSel.classList.add('hidden');
        const label = modeParent.querySelector('label');
        if (label) label.textContent = '¿Cómo se mide?';

        const simpleSel = document.createElement('select');
        simpleSel.id = 'item-kind-simple';
        simpleSel.className = 'w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs bg-white font-semibold text-slate-800';
        simpleSel.innerHTML = `
          <option value="UNIT_ITEM">📦 Unidades / botellas (Ej: Agua, Leche, Huevos)</option>
          <option value="WEIGHT_ITEM">⚖️ Peso o litros (Ej: Almendras 500 g, Aceite 1 L)</option>
          <option value="WEAR_ITEM">👕 Ropa o artículo de uso</option>
        `;
        modeParent.appendChild(simpleSel);
      }

      const nameInput = $('item-name');
      if (nameInput) {
        nameInput.placeholder = 'Ej: Agua, Leche Protein, Huevos...';
      }

      const priceInput = $('item-price');
      if (priceInput && !$('item-qty')) {
        const grid = priceInput.closest('.grid');
        if (grid) {
          grid.className = 'grid grid-cols-2 gap-2';
          const qtyWrap = document.createElement('div');
          qtyWrap.innerHTML = `
            <label id="lbl-item-qty" class="block text-[11px] font-semibold text-slate-600 mb-1">Cantidad</label>
            <input type="number" id="item-qty" value="1" min="1" step="1" class="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs bg-white" />
          `;
          grid.insertBefore(qtyWrap, priceInput.parentElement);

          const priceLabel = priceInput.parentElement.querySelector('label');
          if (priceLabel) priceLabel.textContent = 'Precio total ($)';
        }
      }

      const contentField = $('field-net-content');
      const unitField = $('field-unit');
      if (contentField) {
        const lbl = contentField.querySelector('label');
        if (lbl) lbl.textContent = 'Contenido c/u';
      }
      if (unitField) {
        const lbl = unitField.querySelector('label');
        if (lbl) lbl.textContent = 'Medida';
        const unitSel = $('item-unit');
        if (unitSel) {
          unitSel.innerHTML = `
            <option value="g">g</option>
            <option value="kg">kg</option>
            <option value="ml">ml</option>
            <option value="L">L</option>
          `;
        }
      }
    }

    [
      { formId: 'form-GASTO_RAPIDO', inputId: 'quick-exp-date', btnId: 'btn-save-expense', modeKey: 'GASTO_RAPIDO' },
      { formId: 'form-INGRESO', inputId: 'inc-date', btnId: 'btn-save-income', modeKey: 'INGRESO' },
      { formId: 'form-TRANSFERENCIA', inputId: 'trf-date', btnId: 'btn-execute-transfer', modeKey: 'TRANSFERENCIA' }
    ].forEach(({ formId, inputId, btnId, modeKey }) => {
      const form = $(formId);
      if (!form) return;

      if (!$(inputId)) {
        const wrap = document.createElement('div');
        wrap.innerHTML = `
          <label class="block text-xs font-semibold text-slate-600 mb-1">Fecha</label>
          <input type="date" id="${inputId}" value="${selectedDate}" class="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs bg-white" />
        `;
        const saveBtn = $(btnId);
        if (saveBtn && saveBtn.parentElement === form) {
          form.insertBefore(wrap, saveBtn);
        } else {
          form.appendChild(wrap);
        }
      }

      if (!$(`receipt-box-${modeKey}`)) {
        const recBox = document.createElement('div');
        recBox.id = `receipt-box-${modeKey}`;
        recBox.className = 'bg-slate-50 p-2.5 rounded-xl border border-slate-200 space-y-1.5';
        recBox.innerHTML = `
          <div class="grid grid-cols-2 gap-2">
            <label class="py-2 px-2 rounded-xl bg-white border border-slate-300 text-xs font-bold text-slate-800 text-center cursor-pointer">
              📷 Foto Boleta
              <input type="file" id="receipt-cam-${modeKey}" accept="image/*" capture="environment" class="hidden" />
            </label>
            <label class="py-2 px-2 rounded-xl bg-white border border-slate-300 text-xs font-bold text-slate-800 text-center cursor-pointer">
              🖼️ Galería / PDF
              <input type="file" id="receipt-file-${modeKey}" accept="image/*,.pdf" multiple class="hidden" />
            </label>
          </div>
          <div id="receipt-status-${modeKey}" class="text-[11px] font-medium text-slate-500"></div>
          <div id="receipt-preview-${modeKey}" class="hidden"></div>
        `;
        const saveBtn = $(btnId);
        if (saveBtn && saveBtn.parentElement === form) {
          form.insertBefore(recBox, saveBtn);
        } else {
          form.appendChild(recBox);
        }
      }
    });
  }

  function ensureQuickPantryBar() {
    const pantryView = $('view-despensa');
    if (pantryView && !$('ai-banner-despensa')) {
      const banner = document.createElement('div');
      banner.id = 'ai-banner-despensa';
      banner.className = 'rounded-2xl p-3.5 text-white shadow-md flex items-center justify-between gap-3 cursor-pointer active:scale-[0.99] transition';
      banner.style.background = 'linear-gradient(135deg, #0f172a 0%, #065f46 100%)';
      banner.innerHTML = `
        <div class="space-y-0.5">
          <div class="text-xs font-extrabold">✨ Despensa por Chat o Boleta</div>
          <p class="text-[11px] text-slate-200 leading-snug">Dile "usé 2 huevos y 40g almendras" o sube tu boleta.</p>
        </div>
        <button type="button" class="px-3 py-2 rounded-xl bg-white text-slate-900 text-xs font-extrabold shrink-0">
          Usar IA
        </button>
      `;
      banner.addEventListener('click', () => openAIChatModal('Ej: "usé 1 huevo y 40g almendras" o sube una boleta...'));
      pantryView.insertBefore(banner, pantryView.firstChild);
    }

    const pantryList = $('pantry-stock-list');
    if (!pantryList) return;

    if (!$('quick-pantry-consume-card')) {
      const card = document.createElement('div');
      card.id = 'quick-pantry-consume-card';
      card.className = 'bg-slate-50 border border-slate-200 rounded-2xl p-3 space-y-2 mb-3';
      card.innerHTML = `
        <div class="flex items-center justify-between">
          <span class="text-xs font-extrabold text-slate-800">⚡ Descontar uso rápido</span>
          <span id="quick-pantry-avail-hint" class="text-[11px] font-semibold text-slate-500"></span>
        </div>
        <select id="quick-pantry-select" class="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs bg-white font-bold text-slate-800">
          <option value="">Selecciona un producto...</option>
        </select>
        <div class="flex items-center gap-2">
          <input type="number" id="quick-pantry-amount" value="1" min="0.1" step="any" placeholder="Cant." class="w-24 rounded-xl border border-slate-300 px-3 py-2 text-xs bg-white font-bold text-slate-900" />
          <span id="quick-pantry-unit-label" class="text-xs font-bold text-slate-600 min-w-[28px]">un</span>
          <button type="button" id="btn-quick-pantry-apply" class="flex-1 py-2 px-3 rounded-xl btn-accent text-xs font-bold text-center">
            Descontar
          </button>
        </div>
      `;
      pantryList.parentElement.insertBefore(card, pantryList);
    }

    if (!$('add-existing-pantry-details')) {
      const det = document.createElement('details');
      det.id = 'add-existing-pantry-details';
      det.className = 'bg-white border border-slate-200 rounded-2xl p-3 mb-3';
      det.innerHTML = `
        <summary class="text-xs font-bold text-slate-700 cursor-pointer select-none">
          ➕ Anotar manualmente lo que ya tienes en casa
        </summary>
        <div class="pt-2.5 space-y-2">
          <input type="text" id="existing-pantry-name" placeholder="Ej: Huevos, Almendras, Agua..." class="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs bg-white" />
          <div class="grid grid-cols-3 gap-2">
            <div>
              <label class="block text-[10px] font-semibold text-slate-600 mb-0.5">Stock actual</label>
              <input type="number" id="existing-pantry-stock" value="1" min="0.1" step="any" class="w-full rounded-xl border border-slate-300 px-2.5 py-1.5 text-xs bg-white" />
            </div>
            <div>
              <label class="block text-[10px] font-semibold text-slate-600 mb-0.5">Medida</label>
              <select id="existing-pantry-unit" class="w-full rounded-xl border border-slate-300 px-2 py-1.5 text-xs bg-white font-semibold">
                <option value="un">un</option>
                <option value="g">g</option>
                <option value="ml">ml</option>
                <option value="kg">kg</option>
                <option value="L">L</option>
              </select>
            </div>
            <div>
              <label class="block text-[10px] font-semibold text-slate-600 mb-0.5">Uso habitual</label>
              <input type="number" id="existing-pantry-step" value="1" min="0.1" step="any" class="w-full rounded-xl border border-slate-300 px-2.5 py-1.5 text-xs bg-white" />
            </div>
          </div>
          <button type="button" id="btn-add-existing-pantry" class="w-full py-2 rounded-xl bg-slate-900 text-white text-xs font-bold">
            Guardar en Despensa
          </button>
        </div>
      `;
      pantryList.parentElement.insertBefore(det, pantryList);
    }
  }

  function updateQuickPantryDropdown(recurrents) {
    const sel = $('quick-pantry-select');
    if (!sel) return;
    const prev = sel.value;

    sel.innerHTML = recurrents.length
      ? recurrents
          .map(
            (p) =>
              `<option value="${p.id}">${p.name} — stock: ${p.stockCurrent} ${p.unit}</option>`
          )
          .join('')
      : `<option value="">Sin productos en despensa</option>`;

    if (prev && recurrents.some((p) => String(p.id) === String(prev))) {
      sel.value = prev;
    }

    const activeProd = recurrents.find((p) => String(p.id) === String(sel.value)) || recurrents[0];
    if (activeProd) {
      if ($('quick-pantry-unit-label')) $('quick-pantry-unit-label').textContent = activeProd.unit || 'un';
      if ($('quick-pantry-avail-hint')) {
        $('quick-pantry-avail-hint').textContent = `Stock: ${activeProd.stockCurrent} ${activeProd.unit}`;
      }
      const amtInput = $('quick-pantry-amount');
      if (amtInput && (!amtInput.dataset.touched || amtInput.dataset.prodId !== String(activeProd.id))) {
        amtInput.value = activeProd.unit === 'un' ? 1 : activeProd.dailyRate || 40;
        amtInput.dataset.prodId = String(activeProd.id);
      }
    } else {
      if ($('quick-pantry-unit-label')) $('quick-pantry-unit-label').textContent = 'un';
      if ($('quick-pantry-avail-hint')) $('quick-pantry-avail-hint').textContent = '';
    }
  }

  function syncRegisterDates(isoDate) {
    ['shop-date', 'quick-exp-date', 'inc-date', 'trf-date'].forEach((id) => {
      const el = $(id);
      if (el) el.value = isoDate;
    });
    savePurchaseDraft();
  }

  function enhanceNavigationUX() {
    // Botón flotante muy notorio para abrir el Chatbot de Boletas y Despensa desde cualquier lugar
    if (!$('fab-ai-assistant')) {
      const fab = document.createElement('button');
      fab.type = 'button';
      fab.id = 'fab-ai-assistant';
      fab.className = 'fixed bottom-18 right-3.5 z-40 rounded-full px-4 py-3 text-white font-extrabold text-xs shadow-xl flex items-center gap-2 border border-white/20 active:scale-95 transition';
      fab.style.background = 'linear-gradient(135deg, #0f172a 0%, #059669 100%)';
      fab.innerHTML = `<span class="text-base leading-none">✨</span><span>Boleta / Despensa IA</span>`;
      fab.addEventListener('click', () => openAIChatModal());
      document.body.appendChild(fab);
    }

    const nav = document.querySelector('nav');
    if (nav) {
      nav.className = 'fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur border-t border-slate-200 shadow-[0_-4px_16px_rgba(15,23,42,0.06)]';
    }
    const navGrid = document.querySelector('nav .grid');
    if (navGrid && !$('nav-calendario')) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.setAttribute('data-tab', 'calendario');
      btn.id = 'nav-calendario';
      btn.className = 'tab-inactive flex flex-col items-center justify-center gap-0.5 py-2 px-1 rounded-xl transition';
      btn.innerHTML = `<span class="text-base leading-none">📅</span><span class="truncate max-w-full">Calendario</span>`;
      const cloudNav = $('nav-cloud');
      navGrid.insertBefore(btn, cloudNav || null);
      const count = navGrid.children.length;
      navGrid.className = `grid grid-cols-${Math.min(Math.max(count, 1), 6)} gap-1 text-center text-[10px] py-1.5 px-2 max-w-md mx-auto`;
    }

    const main = document.querySelector('main');
    if (main) {
      main.classList.add('pb-32');
    }
    if (main && !$('view-calendario')) {
      const sec = document.createElement('section');
      sec.id = 'view-calendario';
      sec.className = 'hidden space-y-3.5';
      sec.innerHTML = `
        <div class="bg-white rounded-2xl p-3.5 border border-slate-200 card-shadow space-y-3">
          <div class="flex items-center justify-between">
            <button type="button" id="btn-cal-prev" class="px-3 py-1.5 rounded-xl bg-slate-100 text-slate-800 text-xs font-bold active:scale-95">◀</button>
            <h3 id="cal-month-title" class="text-xs font-extrabold uppercase tracking-wider text-slate-800"></h3>
            <button type="button" id="btn-cal-next" class="px-3 py-1.5 rounded-xl bg-slate-100 text-slate-800 text-xs font-bold active:scale-95">▶</button>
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
              <button type="button" id="btn-cal-go-register" class="px-3 py-1.5 rounded-xl btn-accent text-[11px] font-bold">
                + Registrar
              </button>
            </div>
          </div>
          <div id="cal-day-tx-list" class="divide-y divide-slate-100"></div>
        </div>

        <div class="bg-white rounded-2xl p-3.5 border border-slate-200 card-shadow space-y-3">
          <div class="border-b border-slate-100 pb-2">
            <h3 class="text-xs font-extrabold uppercase tracking-wider text-slate-700">📊 Comparación Temporal</h3>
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
      <!-- MODAL CHATBOT IA / MCP BOLETAS Y DESPENSA -->
      <div id="modal-ai-assistant" class="hidden fixed inset-0 z-50 bg-slate-900/70 flex items-end sm:items-center justify-center p-2 sm:p-4">
        <div class="bg-white rounded-3xl w-full max-w-md max-h-[90vh] flex flex-col overflow-hidden shadow-2xl border border-slate-200">
          <div class="px-4 py-3 text-white flex items-center justify-between" style="background: linear-gradient(135deg, #0f172a 0%, #065f46 100%);">
            <div>
              <div class="text-sm font-extrabold flex items-center gap-1.5">✨ Asistente IA · Boletas y Despensa</div>
              <div class="text-[10px] text-slate-200">Sube tu boleta o escribe qué compraste / usaste</div>
            </div>
            <button type="button" id="btn-close-ai-assistant" class="w-8 h-8 rounded-full bg-white/15 text-white font-bold flex items-center justify-center">✕</button>
          </div>

          <div id="ai-chat-messages" class="p-3.5 space-y-2.5 overflow-y-auto flex-1 max-h-60 bg-white"></div>

          <div class="px-3.5 pb-2 bg-white space-y-2">
            <div id="ai-chat-pending-photos" class="hidden"></div>
            <div id="ai-proposed-card" class="hidden"></div>
          </div>

          <div class="p-3 bg-slate-50 border-t border-slate-200 space-y-2">
            <div class="flex items-center gap-2">
              <label class="px-3 py-2 rounded-xl bg-white border border-slate-300 text-xs font-bold text-slate-800 cursor-pointer shrink-0">
                📷 Foto Boleta
                <input type="file" id="ai-receipt-cam-input" accept="image/*" capture="environment" class="hidden" />
              </label>
              <label class="px-3 py-2 rounded-xl bg-white border border-slate-300 text-xs font-bold text-slate-800 cursor-pointer shrink-0">
                🖼️ Galería
                <input type="file" id="ai-receipt-file-input" accept="image/*" multiple class="hidden" />
              </label>
              <span class="text-[10px] text-slate-400 truncate">Desglosa productos solo</span>
            </div>
            <div class="flex items-center gap-2">
              <input type="text" id="ai-chat-input" placeholder="Ej: 6 aguas $4200, 500g almendras $6500..." class="flex-1 rounded-xl border border-slate-300 px-3 py-2.5 text-xs bg-white" />
              <button type="button" id="btn-ai-chat-send" class="px-4 py-2.5 rounded-xl btn-accent text-xs font-extrabold shrink-0">
                Enviar
              </button>
            </div>
          </div>
        </div>
      </div>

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
                <label class="block text-[11px] font-semibold text-slate-600 mb-1">Uso habitual</label>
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

      <div id="modal-edit-tx" class="hidden fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
        <div class="bg-white rounded-2xl w-full max-w-sm p-4 space-y-3 shadow-xl">
          <div class="flex justify-between items-center border-b border-slate-100 pb-2">
            <h3 class="font-bold text-slate-800 text-sm">Editar Movimiento / Boleta</h3>
            <button type="button" id="btn-close-edit-tx" class="text-slate-400 hover:text-slate-700 font-bold px-2">✕</button>
          </div>
          <div class="space-y-2.5">
            <div>
              <label class="block text-xs font-semibold text-slate-600 mb-1">Detalle / Local</label>
              <input type="text" id="edit-tx-note" class="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs" />
            </div>
            <div class="grid grid-cols-2 gap-2">
              <div>
                <label class="block text-xs font-semibold text-slate-600 mb-1">Monto ($)</label>
                <input type="number" id="edit-tx-amount" class="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs" />
              </div>
              <div>
                <label class="block text-xs font-semibold text-slate-600 mb-1">Fecha</label>
                <input type="date" id="edit-tx-date" class="w-full rounded-xl border border-slate-300 px-2.5 py-2 text-xs" />
              </div>
            </div>
            <div>
              <label class="block text-xs font-semibold text-slate-600 mb-1">Categoría</label>
              <input type="text" id="edit-tx-category" class="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs" />
            </div>
            <div id="edit-tx-receipt-preview"></div>
            <label class="flex items-center gap-2 text-xs text-rose-600 font-semibold">
              <input type="checkbox" id="edit-tx-remove-receipt" class="rounded border-slate-300" />
              <span>Quitar boletas adjuntas</span>
            </label>
            <button type="button" id="btn-save-edit-tx" class="w-full py-2.5 btn-accent rounded-xl text-xs font-bold">
              Guardar Cambios
            </button>
          </div>
        </div>
      </div>

      <div id="modal-receipt-preview" class="hidden fixed inset-0 z-50 bg-slate-900/75 flex items-center justify-center p-4">
        <div class="bg-white rounded-2xl w-full max-w-sm p-4 space-y-3 shadow-xl">
          <div class="flex justify-between items-center border-b border-slate-100 pb-2">
            <h3 class="font-bold text-slate-800 text-sm">Boletas Adjuntas</h3>
            <button type="button" id="btn-close-receipt-preview" class="text-slate-400 hover:text-slate-700 font-bold px-2">✕</button>
          </div>
          <div id="receipt-modal-body" class="text-xs text-slate-700 max-h-96 overflow-auto space-y-3"></div>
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
      <div class="space-y-1.5">
        <div class="grid grid-cols-2 gap-2">
          <label class="py-2 px-2.5 rounded-xl bg-white border border-slate-300 text-xs font-bold text-slate-800 text-center cursor-pointer">
            📷 Foto Boleta
            <input type="file" id="receipt-camera-input" accept="image/*" capture="environment" class="hidden" />
          </label>
          <label class="py-2 px-2.5 rounded-xl bg-white border border-slate-300 text-xs font-bold text-slate-800 text-center cursor-pointer">
            🖼️ Galería / PDF
            <input type="file" id="receipt-file-input" accept="image/*,.pdf" multiple class="hidden" />
          </label>
        </div>
        <div id="receipt-file-status" class="text-[11px] font-medium text-slate-500"></div>
        <div id="receipt-draft-preview" class="hidden"></div>
      </div>

      <details class="pt-1">
        <summary class="text-[11px] font-bold text-slate-500 cursor-pointer select-none">
          ⚙️ Opciones extra (descuento, oferta, ubicación)
        </summary>
        <div class="pt-2.5 space-y-2">
          <div class="grid grid-cols-2 gap-2">
            <div>
              <label class="block text-[11px] font-semibold text-slate-600 mb-1">Precio</label>
              <select id="shop-season" class="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs bg-white font-semibold">
                <option value="COMUN">🏷️ Normal</option>
                <option value="OFERTA">🔥 Oferta</option>
              </select>
            </div>
            <div>
              <label class="block text-[11px] font-semibold text-slate-600 mb-1">Ubicación</label>
              <button type="button" id="btn-locate-store" class="w-full py-1.5 px-2 rounded-lg bg-white border border-slate-300 text-xs font-bold text-slate-800 truncate">
                📍 Detectar
              </button>
            </div>
          </div>
          <div id="shop-geo-label" class="hidden text-[11px] text-slate-600 bg-white px-2.5 py-1.5 rounded-lg border border-slate-200 truncate"></div>
          <div class="grid grid-cols-2 gap-2">
            <div>
              <label class="block text-[11px] font-semibold text-slate-600 mb-1">Subtotal ($)</label>
              <input type="number" id="shop-subtotal" placeholder="Automático" class="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs bg-white" />
            </div>
            <div>
              <label class="block text-[11px] font-semibold text-slate-600 mb-1">Descuento ($)</label>
              <input type="number" id="shop-discount" value="0" min="0" class="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs bg-white" />
            </div>
          </div>
        </div>
      </details>
    `;

    if (saveBtn && saveBtn.parentElement === purchaseForm) {
      purchaseForm.insertBefore(extraBox, saveBtn);
    } else {
      purchaseForm.appendChild(extraBox);
    }
  }

  function ensureSettingsCards() {
    const cloudSection = $('view-cloud');
    if (!cloudSection) return;

    if (!$('ai-vision-key-card')) {
      const aiCard = document.createElement('div');
      aiCard.id = 'ai-vision-key-card';
      aiCard.className = 'bg-white rounded-2xl p-3.5 border border-slate-200 card-shadow space-y-2.5';
      aiCard.innerHTML = `
        <h3 class="text-xs font-extrabold uppercase tracking-wider text-slate-700">✨ IA Lector de Boletas (Opcional)</h3>
        <p class="text-[11px] text-slate-500">Pega tu API Key de Gemini (<code>AIza...</code>) u OpenAI (<code>sk-...</code>) para leer fotos de boletas automáticamente.</p>
        <input type="password" id="ai-vision-key-input" placeholder="AIzaSy... o sk-..." class="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-mono" />
        <button type="button" id="btn-save-ai-vision-key" class="w-full py-2.5 btn-accent rounded-xl text-xs font-bold">
          Guardar Clave IA
        </button>
        <div id="ai-vision-key-status" class="text-[11px] font-semibold text-slate-600"></div>
      `;
      cloudSection.insertBefore(aiCard, cloudSection.firstChild);

      const savedAiKey = localStorage.getItem(AI_KEY_STORAGE);
      if (savedAiKey && $('ai-vision-key-input') && $('ai-vision-key-status')) {
        $('ai-vision-key-input').value = savedAiKey;
        $('ai-vision-key-status').textContent = '✅ Lector IA de boletas activo.';
      }
    }

    if (!$('gmaps-api-card')) {
      const card = document.createElement('div');
      card.id = 'gmaps-api-card';
      card.className = 'bg-white rounded-2xl p-3.5 border border-slate-200 card-shadow space-y-2.5';
      card.innerHTML = `
        <h3 class="text-xs font-extrabold uppercase tracking-wider text-slate-700">📍 Google Maps Georreferencia</h3>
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
    const tx = store.getState().transactions.find((t) => String(t.id) === String(txId));
    if (!tx) return;
    const list = normalizeReceiptList(tx.receipts || tx.receipt);
    if (!list.length) return;

    const body = $('receipt-modal-body');
    if (!body) return;
    body.innerHTML = list
      .map((r) =>
        r.dataUrl
          ? `<div class="space-y-1"><img src="${r.dataUrl}" alt="${r.name || 'Boleta'}" class="w-full rounded-xl border border-slate-200" /><div class="text-[11px] text-slate-500">${r.name || 'Boleta'}</div></div>`
          : `<div class="p-3 bg-slate-50 rounded-xl border border-slate-200">Archivo: <strong>${r.name || 'Documento'}</strong></div>`
      )
      .join('');
    toggleModal('modal-receipt-preview', true);
  }

  function switchTab(tab) {
    activeTab = tab || 'cuentas';
    const savedTheme = localStorage.getItem(THEME_STORAGE_KEY);
    const vars = THEMES[savedTheme] || THEMES.emerald;

    ['cuentas', 'registrar', 'despensa', 'ropa', 'calendario', 'cloud'].forEach((t) => {
      const view = $('view-' + t);
      const nav = $('nav-' + t);
      if (view) view.classList.toggle('hidden', t !== activeTab);
      if (nav) {
        if (t === activeTab) {
          nav.className = 'tab-active flex flex-col items-center justify-center gap-0.5 py-2 px-1 rounded-xl font-extrabold transition';
          nav.style.backgroundColor = vars['--accent-soft'];
          nav.style.color = vars['--accent-text'];
        } else {
          nav.className = 'tab-inactive flex flex-col items-center justify-center gap-0.5 py-2 px-1 rounded-xl text-slate-500 font-semibold transition';
          nav.style.backgroundColor = '';
          nav.style.color = '';
        }
      }
    });
    savePurchaseDraft();
  }

  function setTxMode(mode) {
    activeTxMode = mode || 'COMPRA_DETALLADA';
    const savedTheme = localStorage.getItem(THEME_STORAGE_KEY);
    const vars = THEMES[savedTheme] || THEMES.emerald;

    ['COMPRA_DETALLADA', 'GASTO_RAPIDO', 'INGRESO', 'TRANSFERENCIA'].forEach((m) => {
      const form = $('form-' + m);
      const btn = $('mode-' + m);
      if (form) form.classList.toggle('hidden', m !== activeTxMode);
      if (btn) {
        if (m === activeTxMode) {
          btn.className = 'py-2.5 px-2 rounded-xl btn-accent text-center font-extrabold shadow-xs transition';
          btn.style.backgroundColor = vars['--accent'];
          btn.style.borderColor = vars['--accent-hover'];
          btn.style.color = '#ffffff';
        } else {
          btn.className = 'py-2.5 px-2 rounded-xl bg-slate-100 text-slate-600 hover:bg-slate-200/70 text-center font-semibold transition';
          btn.style.backgroundColor = '';
          btn.style.borderColor = '';
          btn.style.color = '';
        }
      }
    });
    savePurchaseDraft();
  }

  function toggleItemFields() {
    const kind = $('item-kind-simple')?.value || 'UNIT_ITEM';
    if ($('item-mode')) {
      $('item-mode').value = kind === 'WEAR_ITEM' ? 'DESGASTE_USO' : 'CONSUMO_RECURRENTE';
    }

    const showWeight = kind === 'WEIGHT_ITEM';
    $('field-net-content')?.classList.toggle('hidden', !showWeight);
    $('field-unit')?.classList.toggle('hidden', !showWeight);

    const qtyLbl = $('lbl-item-qty');
    if (qtyLbl) {
      qtyLbl.textContent = kind === 'WEIGHT_ITEM' ? 'Envases' : 'Cantidad';
    }

    updateAdvisor();
    savePurchaseDraft();
  }

  function updateAdvisor() {
    const advisor = $('live-price-advisor');
    if (!advisor) return;
    if (!inventory || typeof inventory.evaluateItem !== 'function') {
      advisor.classList.add('hidden');
      return;
    }
    const cfg = getNormalizedItemConfig();
    const res = inventory.evaluateItem({
      mode: cfg.mode,
      name: $('item-name')?.value || '',
      storeName: $('shop-store')?.value || '',
      price: $('item-price')?.value || '',
      quantity: cfg.quantity,
      netContent: cfg.netContent,
      unit: cfg.unit,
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

    list.innerHTML = currentCart
      .map((item, idx) => {
        const detail =
          item.mode === 'CONSUMO_RECURRENTE'
            ? item.unit === 'un'
              ? `(${item.quantity} un)`
              : `(${item.quantity} × ${item.netContent}${item.unit})`
            : item.quantity > 1
            ? `(${item.quantity} un)`
            : '(Uso)';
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
      })
      .join('');
  }

  function renderCalendarSection(state) {
    if (!calendarMod || !$('cal-days-grid')) return;
    const gridData = calendarMod.buildMonthGrid(
      calYear,
      calMonth,
      state.transactions,
      state.entityFilter,
      state.accounts
    );
    if ($('cal-month-title')) $('cal-month-title').textContent = gridData.monthLabel;

    $('cal-days-grid').innerHTML = gridData.cells
      .map((c) => {
        if (c.empty) return `<div class="h-11 rounded-lg bg-slate-50/40"></div>`;
        const isSelected = c.iso === selectedDate;
        const borderCls = isSelected
          ? 'border-slate-900 ring-1 ring-slate-900 bg-slate-100'
          : c.count > 0
          ? 'border-emerald-200 bg-emerald-50/40'
          : 'border-slate-100 bg-white';
        const subText =
          c.expense > 0
            ? `<span class="text-[9px] font-bold text-rose-600 leading-none truncate">-${calendarMod.fmtShortCLP(c.expense)}</span>`
            : c.income > 0
            ? `<span class="text-[9px] font-bold text-emerald-600 leading-none truncate">+${calendarMod.fmtShortCLP(c.income)}</span>`
            : `<span class="text-[9px] text-slate-300 leading-none">·</span>`;
        return `
        <button type="button" data-cal-day="${c.iso}" class="h-11 rounded-lg border px-1 py-1 flex flex-col items-center justify-between ${borderCls}">
          <span class="text-[11px] font-bold text-slate-800 leading-none">${c.day}</span>
          ${subText}
        </button>
      `;
      })
      .join('');

    const dayTxs = calendarMod.getDayTransactions(
      selectedDate,
      state.transactions,
      state.entityFilter,
      state.accounts
    );
    const dayExpense = dayTxs
      .filter((t) => t.type === 'GASTO')
      .reduce((s, t) => s + Number(t.amount || 0), 0);

    if ($('cal-selected-date-label')) $('cal-selected-date-label').textContent = `Fecha: ${selectedDate}`;
    if ($('cal-day-expense-badge')) $('cal-day-expense-badge').textContent = `-${fmtCLP(dayExpense)}`;

    if ($('cal-day-tx-list')) {
      $('cal-day-tx-list').innerHTML = dayTxs.length
        ? dayTxs
            .map((t) => {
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
            })
            .join('')
        : `<div class="py-2 text-xs text-slate-400">Sin movimientos registrados en esta fecha.</div>`;
    }

    const comp = calendarMod.getComparativeStats(
      selectedDate,
      calYear,
      calMonth,
      state.transactions,
      state.entityFilter,
      state.accounts
    );
    if ($('cal-comp-subtitle')) {
      $('cal-comp-subtitle').textContent = `Corte comparativo al día ${comp.refDay} de cada período`;
    }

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
        btn.className =
          flt === f
            ? 'px-2 py-1 rounded-lg bg-white text-slate-900 shadow-sm'
            : 'px-2 py-1 rounded-lg text-slate-300';
      }
    });

    const filteredAccounts = (state.accounts || []).filter((a) => f === 'ALL' || a.entity === f);
    const totalBal = filteredAccounts.reduce((acc, a) => acc + Number(a.balance || 0), 0);

    if ($('summary-scope-label')) {
      $('summary-scope-label').textContent =
        f === 'ALL'
          ? 'Patrimonio Consolidado'
          : f === 'PERSONAL'
          ? 'Patrimonio Personal'
          : 'Capital Empresa';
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

    const incMonth = filteredTx
      .filter((t) => t.type === 'INGRESO')
      .reduce((s, t) => s + Number(t.amount || 0), 0);
    const expMonth = filteredTx
      .filter((t) => t.type === 'GASTO')
      .reduce((s, t) => s + Number(t.amount || 0), 0);
    if ($('month-income-display')) $('month-income-display').textContent = '+' + fmtCLP(incMonth);
    if ($('month-expense-display')) $('month-expense-display').textContent = '-' + fmtCLP(expMonth);
    if ($('month-net-display')) $('month-net-display').textContent = fmtCLP(incMonth - expMonth);

    if ($('accounts-list')) {
      $('accounts-list').innerHTML = filteredAccounts
        .map(
          (acc) => `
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
      `
        )
        .join('');
    }

    const accOptions = (state.accounts || [])
      .map((a) => `<option value="${a.id}">[${a.entity}] ${a.name} (${fmtCLP(a.balance)})</option>`)
      .join('');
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
      $('budgets-list').innerHTML = filteredBudgets
        .map((b) => {
          const spent = filteredTx
            .filter((t) => t.type === 'GASTO' && t.category === b.category)
            .reduce((s, t) => s + Number(t.amount || 0), 0);
          const pct = Math.min(100, Math.round((spent / Math.max(1, b.limit)) * 100));
          const barColor = pct >= 90 ? 'bg-rose-500' : pct >= 70 ? 'bg-amber-500' : 'bg-emerald-500';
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
        })
        .join('');
    }

    if ($('tx-count-badge')) $('tx-count-badge').textContent = filteredTx.length;
    if ($('transactions-list')) {
      $('transactions-list').innerHTML = filteredTx
        .slice(0, 20)
        .map((t) => {
          const isTrf = t.type === 'TRANSFERENCIA';
          const isInc = t.type === 'INGRESO';
          const color = isTrf ? 'text-indigo-600' : isInc ? 'text-emerald-600' : 'text-rose-600';
          const sign = isTrf ? '🔄 ' : isInc ? '+' : '-';
          const rList = normalizeReceiptList(t.receipts || t.receipt);
          const receiptBtn = rList.length
            ? `<button type="button" data-view-receipt="${t.id}" class="inline-flex items-center gap-1 text-[10px] font-bold bg-slate-100 text-slate-700 px-2 py-0.5 rounded-md">🧾 Boletas (${rList.length})</button>`
            : '';
          return `
          <div class="py-2 flex items-center justify-between text-xs gap-2">
            <div class="min-w-0">
              <div class="font-bold text-slate-800 truncate">${t.note}</div>
              <div class="text-[10px] text-slate-400">${t.date} · ${isTrf ? 'Transferencia' : t.category}</div>
              <div class="flex items-center gap-1.5 mt-1">
                ${receiptBtn}
                <button type="button" data-edit-tx="${t.id}" class="text-[10px] font-bold bg-slate-100 text-slate-700 px-2 py-0.5 rounded-md">✎ Editar</button>
                <button type="button" data-del-tx="${t.id}" class="text-[10px] font-bold bg-rose-50 text-rose-600 px-2 py-0.5 rounded-md">🗑 Borrar</button>
              </div>
            </div>
            <div class="font-extrabold text-xs shrink-0 ${color}">${sign}${fmtCLP(t.amount)}</div>
          </div>
        `;
        })
        .join('');
    }

    const products = state.products || [];
    const recurrents = products.filter((p) => p.mode === 'CONSUMO_RECURRENTE');
    if ($('products-datalist')) {
      $('products-datalist').innerHTML = products.map((p) => `<option value="${p.name}">`).join('');
    }

    updateQuickPantryDropdown(recurrents);

    if ($('bulk-suggestions-list')) {
      const bulkCandidates = recurrents.filter((p) => (p.monthlyPurchases || 0) >= 3);
      $('bulk-suggestions-list').innerHTML = bulkCandidates.length
        ? bulkCandidates
            .map(
              (p) =>
                `<div>• <strong>${p.name}</strong> (~${p.monthlyPurchases}x/mes): conviene formato mayorista.</div>`
            )
            .join('')
        : '<div>Aquí verás sugerencias de ahorro al registrar compras frecuentes.</div>';
    }

    const lowStock = recurrents.filter((p) => Number(p.stockCurrent || 0) <= Number(p.stockMin || 0));
    const replaceWear = products.filter((p) => p.mode === 'DESGASTE_USO' && p.status === 'REEMPLAZAR');
    const smartItems = [
      ...lowStock.map((p) => {
        const best = (p.priceHistory || []).slice().sort((a, b) => a.unitPrice - b.unitPrice)[0];
        return {
          name: p.name,
          reason: Number(p.stockCurrent || 0) <= 0 ? 'Agotado' : `Queda ${p.stockCurrent}${p.unit}`,
          bestStore: best ? `Mejor: ${best.store}` : 'Sin historial'
        };
      }),
      ...replaceWear.map((p) => ({
        name: p.name,
        reason: `Reemplazo (${p.usesCount} usos)`,
        bestStore: `Antes: ${p.store}`
      }))
    ];

    if ($('smart-list-badge')) $('smart-list-badge').textContent = `${smartItems.length} ítems`;
    if ($('smart-shopping-list')) {
      $('smart-shopping-list').innerHTML = smartItems.length
        ? smartItems
            .map(
              (i) => `
            <div class="flex items-center justify-between bg-slate-50 border border-slate-200 px-3 py-2 rounded-xl text-xs gap-2">
              <div>
                <div class="font-bold text-slate-800">${i.name}</div>
                <div class="text-[10px] text-slate-500">${i.reason}</div>
              </div>
              <span class="badge-accent font-bold px-2 py-1 rounded-lg text-[10px] shrink-0">🏆 ${i.bestStore}</span>
            </div>
          `
            )
            .join('')
        : '<div class="text-xs text-slate-400">Todo abastecido.</div>';
    }

    if ($('pantry-stock-list')) {
      $('pantry-stock-list').innerHTML = recurrents.length
        ? recurrents
            .map((p) => {
              const current = Math.max(0, Number(p.stockCurrent || 0));
              const total = Math.max(1, Number(p.netContent || current || 1));
              const pct = Math.min(100, Math.round((current / total) * 100));
              const barColor = pct <= 25 ? 'bg-rose-500' : pct <= 50 ? 'bg-amber-500' : 'bg-emerald-500';

              return `
          <div class="border border-slate-200 rounded-xl p-2.5 bg-white space-y-1.5">
            <div class="flex justify-between items-center text-xs gap-2">
              <div class="min-w-0">
                <span class="font-extrabold text-slate-900 truncate">${p.name}</span>
                <span class="text-xs font-bold text-slate-600 ml-1.5">${current} ${p.unit}</span>
              </div>
              <div class="flex items-center gap-1 shrink-0">
                <button type="button" data-edit-prod="${p.id}" title="Editar" class="bg-slate-100 text-slate-700 px-2 py-1 rounded-lg font-bold text-[11px]">✎</button>
                <button type="button" data-del-prod="${p.id}" title="Borrar" class="bg-rose-50 text-rose-600 px-2 py-1 rounded-lg font-bold text-[11px]">🗑</button>
              </div>
            </div>
            <div class="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
              <div class="${barColor} h-full rounded-full transition-all" style="width: ${pct}%"></div>
            </div>
          </div>
        `;
            })
            .join('')
        : '<div class="text-xs text-slate-400">Sin productos en despensa aún.</div>';
    }

    if ($('wearables-list')) {
      const wearables = products.filter((p) => p.mode === 'DESGASTE_USO');
      $('wearables-list').innerHTML = wearables.length
        ? wearables
            .map((w) => {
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
            })
            .join('')
        : '<div class="text-xs text-slate-400">Sin artículos por uso registrados.</div>';
    }

    renderCart();
    renderCalendarSection(state);
    renderAllReceiptGalleries();
  }

  function bindEvents() {
    try { enhanceNavigationUX(); } catch (_) {}
    try { simplifyProductRegistrationUI(); } catch (_) {}
    try { ensureQuickPantryBar(); } catch (_) {}
    try { ensureEditModals(); } catch (_) {}
    try { ensurePurchaseExtras(); } catch (_) {}
    try { ensureSettingsCards(); } catch (_) {}
    try { ensureInvestCategoryOption(); } catch (_) {}

    window.addEventListener('pagehide', persistCameraSessionSnapshot);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') {
        persistCameraSessionSnapshot();
      } else if (document.visibilityState === 'visible') {
        restoreCameraSessionSnapshot();
        switchTab(activeTab);
        setTxMode(activeTxMode);
        renderAllReceiptGalleries();
        renderAIChatModal();
      }
    });

    // Eventos del Chatbot IA / MCP
    on('btn-close-ai-assistant', 'click', () => toggleModal('modal-ai-assistant', false));
    on('btn-ai-chat-send', 'click', processAIChatSubmission);
    on('ai-chat-input', 'keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        processAIChatSubmission();
      }
    });

    const handleAIChatPhotos = async (e) => {
      const files = e.target.files;
      if (!files || !files.length) return;
      showNotice('Cargando boleta...');
      const added = await readFilesAsList(files);
      aiPendingReceipts = aiPendingReceipts.concat(added);
      e.target.value = '';
      persistCameraSessionSnapshot();
      renderAIChatModal();
      await processAIChatSubmission();
    };

    on('ai-receipt-cam-input', 'click', persistCameraSessionSnapshot);
    on('ai-receipt-file-input', 'click', persistCameraSessionSnapshot);
    on('ai-receipt-cam-input', 'change', handleAIChatPhotos);
    on('ai-receipt-file-input', 'change', handleAIChatPhotos);

    on('ai-chat-pending-photos', 'click', (e) => {
      const rmBtn = e.target.closest('[data-ai-rm-photo]');
      if (!rmBtn) return;
      const idx = Number(rmBtn.getAttribute('data-ai-rm-photo'));
      if (!Number.isNaN(idx)) {
        aiPendingReceipts.splice(idx, 1);
        persistCameraSessionSnapshot();
        renderAIChatModal();
      }
    });

    on('ai-proposed-card', 'input', (e) => {
      if (!aiProposedAction) return;
      const idx = Number(e.target.getAttribute('data-ai-idx'));
      const field = e.target.getAttribute('data-ai-field');
      if (Number.isNaN(idx) || !field || !aiProposedAction.items[idx]) return;
      const item = aiProposedAction.items[idx];
      if (field === 'name') item.name = e.target.value;
      if (field === 'price') item.price = Number(e.target.value || 0);
      if (field === 'amount') {
        const val = Math.max(0.01, Number(e.target.value || 1));
        if (item.unit === 'un') item.quantity = val;
        else item.netContent = val;
      }
    });

    on('ai-proposed-card', 'change', (e) => {
      if (!aiProposedAction) return;
      const idx = Number(e.target.getAttribute('data-ai-idx'));
      const field = e.target.getAttribute('data-ai-field');
      if (!Number.isNaN(idx) && field === 'unit' && aiProposedAction.items[idx]) {
        const item = aiProposedAction.items[idx];
        const currentAmt = item.unit === 'un' ? item.quantity : item.netContent;
        item.unit = e.target.value;
        if (item.unit === 'un') {
          item.quantity = currentAmt;
          item.netContent = 1;
        } else {
          item.quantity = 1;
          item.netContent = currentAmt;
        }
        renderAIChatModal();
      }
    });

    on('ai-proposed-card', 'click', (e) => {
      if (e.target.closest('#btn-ai-add-row') && aiProposedAction) {
        aiProposedAction.items.push({ name: '', quantity: 1, netContent: 1, unit: 'un', price: 0 });
        renderAIChatModal();
        return;
      }
      const delRow = e.target.closest('[data-ai-del-row]');
      if (delRow && aiProposedAction) {
        const idx = Number(delRow.getAttribute('data-ai-del-row'));
        if (!Number.isNaN(idx)) {
          aiProposedAction.items.splice(idx, 1);
          renderAIChatModal();
        }
        return;
      }
      if (e.target.closest('#btn-ai-confirm-action')) {
        executeAIProposedAction();
      }
    });

    document.querySelectorAll('[data-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const flt = btn.getAttribute('data-filter') || 'ALL';
        if (store && typeof store.setEntityFilter === 'function') {
          store.setEntityFilter(flt);
        } else if (store && typeof store.getState === 'function') {
          store.getState().entityFilter = flt;
          if (typeof store.commit === 'function') store.commit();
        }
        renderAll();
      });
    });

    document.querySelectorAll('[data-tab]').forEach((btn) => {
      btn.addEventListener('click', () => switchTab(btn.getAttribute('data-tab')));
    });

    document.querySelectorAll('[data-txmode]').forEach((btn) => {
      btn.addEventListener('click', () => setTxMode(btn.getAttribute('data-txmode')));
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
      if ($('new-acc-balance')) $('new-acc-balance').value = '0';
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
      if (calMonth < 0) {
        calMonth = 11;
        calYear -= 1;
      }
      renderAll();
    });

    on('btn-cal-next', 'click', () => {
      calMonth += 1;
      if (calMonth > 11) {
        calMonth = 0;
        calYear += 1;
      }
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
      if (recBtn) return openReceiptPreview(recBtn.getAttribute('data-view-receipt'));

      const editTxBtn = e.target.closest('[data-edit-tx]');
      if (editTxBtn) return openEditTransactionModal(editTxBtn.getAttribute('data-edit-tx'));

      const delTxBtn = e.target.closest('[data-del-tx]');
      if (delTxBtn) return deleteTransactionById(delTxBtn.getAttribute('data-del-tx'));
    });

    on('btn-close-receipt-preview', 'click', () => toggleModal('modal-receipt-preview', false));

    on('btn-close-edit-tx', 'click', () => {
      editingTxId = null;
      toggleModal('modal-edit-tx', false);
    });

    on('btn-save-edit-tx', 'click', () => {
      if (!editingTxId || !store) return;
      const st = store.getState();
      const tx = (st.transactions || []).find((t) => String(t.id) === String(editingTxId));
      if (!tx) return;

      const newNote = ($('edit-tx-note')?.value || '').trim();
      const newAmount = Number($('edit-tx-amount')?.value || 0);
      const newCat = ($('edit-tx-category')?.value || tx.category || 'Alimentación').trim();
      const newDate = $('edit-tx-date')?.value || tx.date;
      const removeReceipt = Boolean($('edit-tx-remove-receipt')?.checked);

      if (!newNote) return showNotice('Ingresa un detalle.', true);
      if (!newAmount || newAmount <= 0) return showNotice('Ingresa un monto válido.', true);

      revertTxBalance(st, tx);
      tx.note = newNote;
      tx.amount = newAmount;
      tx.category = newCat;
      tx.date = newDate;
      if (removeReceipt) {
        tx.receipt = null;
        tx.receipts = [];
      }
      applyTxBalance(st, tx);

      st.transactions.sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
      store.commit();
      editingTxId = null;
      toggleModal('modal-edit-tx', false);
      renderAll();
      showNotice('Movimiento actualizado.');
    });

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

    ['shop-store', 'item-name', 'item-price', 'item-content', 'item-qty'].forEach((id) => {
      on(id, 'input', () => {
        updateAdvisor();
        savePurchaseDraft();
      });
    });
    on('item-unit', 'change', () => {
      updateAdvisor();
      savePurchaseDraft();
    });
    on('item-kind-simple', 'change', toggleItemFields);
    on('shop-season', 'change', () => {
      updateAdvisor();
      savePurchaseDraft();
    });
    on('shop-account', 'change', savePurchaseDraft);
    on('shop-date', 'change', savePurchaseDraft);

    ['shop-subtotal', 'shop-discount'].forEach((id) => {
      on(id, 'input', () => {
        renderCart();
        savePurchaseDraft();
      });
    });

    ['quick-exp-account', 'quick-exp-category', 'quick-exp-amount', 'quick-exp-note', 'quick-exp-date',
     'inc-account', 'inc-category', 'inc-amount', 'inc-note', 'inc-date',
     'trf-from', 'trf-to', 'trf-amount', 'trf-note', 'trf-date'].forEach((id) => {
      on(id, 'input', persistCameraSessionSnapshot);
      on(id, 'change', persistCameraSessionSnapshot);
    });

    const handleDraftFiles = async (e) => {
      const files = e.target.files;
      if (!files || !files.length) return;
      showNotice('Procesando foto...');
      const added = await readFilesAsList(files);
      currentReceipts = currentReceipts.concat(added);
      e.target.value = '';
      renderReceiptGallery(currentReceipts, 'receipt-file-status', 'receipt-draft-preview', 'draft', null);
      savePurchaseDraft();
      showNotice(`${added.length} foto(s) agregada(s).`);
    };

    on('receipt-camera-input', 'click', persistCameraSessionSnapshot);
    on('receipt-file-input', 'click', persistCameraSessionSnapshot);
    on('receipt-camera-input', 'change', handleDraftFiles);
    on('receipt-file-input', 'change', handleDraftFiles);

    on('receipt-draft-preview', 'click', (e) => {
      const rmBtn = e.target.closest('[data-rm-draft-idx]');
      if (!rmBtn) return;
      const idx = Number(rmBtn.getAttribute('data-rm-draft-idx'));
      if (!Number.isNaN(idx)) {
        currentReceipts.splice(idx, 1);
        renderReceiptGallery(currentReceipts, 'receipt-file-status', 'receipt-draft-preview', 'draft', null);
        savePurchaseDraft();
        showNotice('Foto quitada.');
      }
    });

    ['GASTO_RAPIDO', 'INGRESO', 'TRANSFERENCIA'].forEach((modeKey) => {
      const onFileMode = async (e) => {
        const files = e.target.files;
        if (!files || !files.length) return;
        showNotice('Procesando foto...');
        const added = await readFilesAsList(files);
        modeReceipts[modeKey] = (modeReceipts[modeKey] || []).concat(added);
        e.target.value = '';
        renderReceiptGallery(modeReceipts[modeKey], `receipt-status-${modeKey}`, `receipt-preview-${modeKey}`, 'mode', modeKey);
        persistCameraSessionSnapshot();
        showNotice(`${added.length} foto(s) agregada(s).`);
      };
      on(`receipt-cam-${modeKey}`, 'click', persistCameraSessionSnapshot);
      on(`receipt-file-${modeKey}`, 'click', persistCameraSessionSnapshot);
      on(`receipt-cam-${modeKey}`, 'change', onFileMode);
      on(`receipt-file-${modeKey}`, 'change', onFileMode);
      on(`receipt-preview-${modeKey}`, 'click', (e) => {
        const rmBtn = e.target.closest('[data-rm-mode]');
        if (!rmBtn) return;
        const idx = Number(rmBtn.getAttribute('data-rm-idx'));
        if (!Number.isNaN(idx)) {
          modeReceipts[modeKey].splice(idx, 1);
          renderReceiptGallery(modeReceipts[modeKey], `receipt-status-${modeKey}`, `receipt-preview-${modeKey}`, 'mode', modeKey);
          persistCameraSessionSnapshot();
          showNotice('Foto quitada.');
        }
      });
    });

    on('btn-locate-store', 'click', async () => {
      if (!geoReceipt) return showNotice('Módulo de geolocalización no disponible.', true);
      const apiKey = localStorage.getItem(GMAPS_KEY_STORAGE);
      if (!apiKey) return showNotice('Configura tu API Key de Google Maps en Tema/App.', true);
      try {
        showNotice('Detectando ubicación...');
        const loc = await geoReceipt.geocodeCurrentLocation(apiKey);
        currentGeo = loc;
        const geoEl = $('shop-geo-label');
        if (geoEl) {
          geoEl.textContent = `📍 ${loc.address}`;
          geoEl.classList.remove('hidden');
        }
        savePurchaseDraft();
        showNotice('Ubicación detectada.');
      } catch (err) {
        showNotice(err.message || 'Error al obtener ubicación.', true);
      }
    });

    on('btn-add-cart-item', 'click', () => {
      const name = ($('item-name')?.value || '').trim();
      const price = Number($('item-price')?.value || 0);
      const cfg = getNormalizedItemConfig();

      if (!name) return showNotice('Escribe el nombre del producto.', true);
      if (!price || price <= 0) return showNotice('Escribe el precio.', true);

      currentCart.push({
        name,
        price,
        quantity: cfg.quantity,
        mode: cfg.mode,
        netContent: cfg.netContent,
        unit: cfg.unit,
        storeName: ($('shop-store')?.value || '').trim(),
        season: $('shop-season')?.value || 'COMUN'
      });

      if ($('item-name')) $('item-name').value = '';
      if ($('item-price')) $('item-price').value = '';
      if ($('item-qty')) $('item-qty').value = '1';
      if ($('live-price-advisor')) $('live-price-advisor').classList.add('hidden');

      renderCart();
      savePurchaseDraft();
    });

    on('cart-items-list', 'click', (e) => {
      const rmBtn = e.target.closest('[data-remove-cart]');
      if (!rmBtn) return;
      const idx = Number(rmBtn.getAttribute('data-remove-cart'));
      if (!Number.isNaN(idx)) {
        currentCart.splice(idx, 1);
        renderCart();
        savePurchaseDraft();
      }
    });

    on('btn-save-purchase', 'click', () => {
      if (!store) return;
      const st = store.getState();
      const accId = $('shop-account')?.value;
      const acc = (st.accounts || []).find((a) => String(a.id) === String(accId));
      if (!acc) return showNotice('Selecciona con qué cuenta pagaste.', true);

      const itemsSum = currentCart.reduce((s, i) => s + Number(i.price || 0), 0);
      const directName = ($('item-name')?.value || '').trim();
      const directPrice = Number($('item-price')?.value || 0);
      const subVal = $('shop-subtotal')?.value;
      const subtotal =
        subVal !== undefined && subVal !== ''
          ? Number(subVal)
          : itemsSum > 0
          ? itemsSum
          : directPrice;
      const discount = Math.max(0, Number($('shop-discount')?.value || 0));
      const finalAmount = Math.max(0, subtotal - discount);

      if (!finalAmount || finalAmount <= 0) {
        return showNotice('Agrega al menos un producto o indica un monto.', true);
      }

      const txDate = $('shop-date')?.value || selectedDate || new Date().toISOString().split('T')[0];
      const storeName = ($('shop-store')?.value || '').trim() || 'Compra';
      const meta = {
        storeName,
        date: txDate,
        season: $('shop-season')?.value || 'COMUN',
        geo: currentGeo
      };

      const cfg = getNormalizedItemConfig();
      if (currentCart.length) {
        currentCart.forEach((it) => syncItemToPantry(st, it, meta));
      } else if (cfg.mode !== 'DESGASTE_USO' && (directName || /almuerzo/i.test(storeName))) {
        syncItemToPantry(
          st,
          {
            name: directName || storeName || 'Almuerzo',
            price: finalAmount,
            quantity: cfg.quantity,
            mode: 'CONSUMO_RECURRENTE',
            netContent: cfg.netContent,
            unit: cfg.unit,
            storeName
          },
          meta
        );
      }

      if (inventory && typeof inventory.registerPurchaseItems === 'function') {
        try {
          inventory.registerPurchaseItems(currentCart, meta);
        } catch (_) {}
      }

      acc.balance -= finalAmount;
      const summaryNote = currentCart.length
        ? `${storeName} (${currentCart.map((i) => i.name).join(', ')})`
        : directName
        ? `${storeName} - ${directName}`
        : storeName;

      st.transactions.unshift({
        id: 'tx_' + Date.now() + '_' + Math.random().toString(36).slice(2, 5),
        type: 'GASTO',
        entity: acc.entity,
        accountId: acc.id,
        category: 'Alimentación',
        amount: finalAmount,
        note: summaryNote,
        date: txDate,
        receipt: currentReceipts[0] || null,
        receipts: currentReceipts.slice(),
        geo: currentGeo || null
      });
      st.transactions.sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
      store.commit();
      clearPurchaseDraft();
      renderAll();
      showNotice('Compra guardada y enviada a Despensa.');
    });

    on('btn-save-expense', 'click', () => {
      if (!finance || !store) return;
      const cat = $('quick-exp-category')?.value || 'Alimentación';
      const amt = Number($('quick-exp-amount')?.value || 0);
      const note = ($('quick-exp-note')?.value || '').trim();
      const txDate = $('quick-exp-date')?.value || selectedDate;

      const res = finance.addSimpleTransaction(
        'GASTO',
        $('quick-exp-account')?.value,
        cat,
        amt,
        note,
        txDate
      );
      if (!res.ok) return showNotice(res.message, true);

      const st = store.getState();
      const attached = modeReceipts.GASTO_RAPIDO || [];
      if (attached.length && st.transactions && st.transactions[0]) {
        st.transactions[0].receipt = attached[0];
        st.transactions[0].receipts = attached.slice();
      }

      if (cat === 'Alimentación' || /almuerzo|comida|colaci[oó]n/i.test(note)) {
        syncItemToPantry(
          st,
          {
            name: note || 'Almuerzo',
            price: amt,
            quantity: 1,
            mode: 'CONSUMO_RECURRENTE',
            netContent: 1,
            unit: 'un',
            storeName: note || 'Almuerzo'
          },
          { storeName: note || 'Almuerzo', date: txDate }
        );
      }
      store.commit();

      modeReceipts.GASTO_RAPIDO = [];
      persistCameraSessionSnapshot();
      renderReceiptGallery(modeReceipts.GASTO_RAPIDO, 'receipt-status-GASTO_RAPIDO', 'receipt-preview-GASTO_RAPIDO', 'mode', 'GASTO_RAPIDO');

      if ($('quick-exp-amount')) $('quick-exp-amount').value = '';
      if ($('quick-exp-note')) $('quick-exp-note').value = '';
      renderAll();
      showNotice('Gasto registrado.');
    });

    on('btn-save-income', 'click', () => {
      if (!finance || !store) return;
      const res = finance.addSimpleTransaction(
        'INGRESO',
        $('inc-account')?.value,
        $('inc-category')?.value,
        $('inc-amount')?.value,
        $('inc-note')?.value,
        $('inc-date')?.value || selectedDate
      );
      if (!res.ok) return showNotice(res.message, true);

      const st = store.getState();
      const attached = modeReceipts.INGRESO || [];
      if (attached.length && st.transactions && st.transactions[0]) {
        st.transactions[0].receipt = attached[0];
        st.transactions[0].receipts = attached.slice();
        store.commit();
      }
      modeReceipts.INGRESO = [];
      persistCameraSessionSnapshot();
      renderReceiptGallery(modeReceipts.INGRESO, 'receipt-status-INGRESO', 'receipt-preview-INGRESO', 'mode', 'INGRESO');

      if ($('inc-amount')) $('inc-amount').value = '';
      if ($('inc-note')) $('inc-note').value = '';
      renderAll();
      showNotice('Ingreso registrado.');
    });

    on('btn-execute-transfer', 'click', () => {
      if (!finance || !store) return;
      const res = finance.transferBetweenAccounts(
        $('trf-from')?.value,
        $('trf-to')?.value,
        $('trf-amount')?.value,
        $('trf-note')?.value,
        $('trf-date')?.value || selectedDate
      );
      if (!res.ok) return showNotice(res.message, true);

      const st = store.getState();
      const attached = modeReceipts.TRANSFERENCIA || [];
      if (attached.length && st.transactions && st.transactions[0]) {
        st.transactions[0].receipt = attached[0];
        st.transactions[0].receipts = attached.slice();
        store.commit();
      }
      modeReceipts.TRANSFERENCIA = [];
      persistCameraSessionSnapshot();
      renderReceiptGallery(modeReceipts.TRANSFERENCIA, 'receipt-status-TRANSFERENCIA', 'receipt-preview-TRANSFERENCIA', 'mode', 'TRANSFERENCIA');

      if ($('trf-amount')) $('trf-amount').value = '';
      if ($('trf-note')) $('trf-note').value = '';
      renderAll();
      showNotice('Transferencia ejecutada.');
    });

    on('btn-add-existing-pantry', 'click', () => {
      const name = $('existing-pantry-name')?.value || '';
      const stock = $('existing-pantry-stock')?.value || '1';
      const unit = $('existing-pantry-unit')?.value || 'un';
      const step = $('existing-pantry-step')?.value || (unit === 'un' ? '1' : '40');

      addExistingPantryItem(name, stock, unit, step);
      if ($('existing-pantry-name')) $('existing-pantry-name').value = '';
    });

    on('quick-pantry-select', 'change', () => {
      if (!store) return;
      const pid = $('quick-pantry-select')?.value;
      const prod = (store.getState().products || []).find((p) => String(p.id) === String(pid));
      if (!prod) return;
      if ($('quick-pantry-unit-label')) $('quick-pantry-unit-label').textContent = prod.unit || 'un';
      if ($('quick-pantry-avail-hint')) {
        $('quick-pantry-avail-hint').textContent = `Stock: ${prod.stockCurrent} ${prod.unit}`;
      }
      const amtInput = $('quick-pantry-amount');
      if (amtInput) {
        amtInput.value = prod.unit === 'un' ? 1 : prod.dailyRate || 40;
        amtInput.dataset.prodId = String(prod.id);
        delete amtInput.dataset.touched;
      }
    });

    on('quick-pantry-amount', 'input', () => {
      const amtInput = $('quick-pantry-amount');
      if (amtInput) amtInput.dataset.touched = '1';
    });

    on('btn-quick-pantry-apply', 'click', () => {
      const pid = $('quick-pantry-select')?.value;
      const amount = Number($('quick-pantry-amount')?.value || 0);
      if (!pid) return showNotice('Elige un producto de la lista.', true);
      if (!amount || amount <= 0) return showNotice('Escribe cuánto usaste.', true);
      applyProductConsumption(pid, amount, selectedDate);
    });

    on('pantry-stock-list', 'click', (e) => {
      const editBtn = e.target.closest('[data-edit-prod]');
      if (editBtn) return openEditProductModal(editBtn.getAttribute('data-edit-prod'));

      const delBtn = e.target.closest('[data-del-prod]');
      if (delBtn) {
        const pid = delBtn.getAttribute('data-del-prod');
        if (inventory && typeof inventory.deleteProduct === 'function') {
          inventory.deleteProduct(pid);
        } else if (store) {
          const st = store.getState();
          st.products = (st.products || []).filter((p) => String(p.id) !== String(pid));
          store.commit();
        }
        renderAll();
        showNotice('Producto eliminado.');
      }
    });

    on('wearables-list', 'click', (e) => {
      if (!inventory) return;
      const useBtn = e.target.closest('[data-wear-use]');
      if (useBtn && typeof inventory.incrementWearUse === 'function') {
        inventory.incrementWearUse(useBtn.getAttribute('data-wear-use'));
        return;
      }
      const repBtn = e.target.closest('[data-wear-rep]');
      if (repBtn && typeof inventory.toggleWearReplace === 'function') {
        inventory.toggleWearReplace(repBtn.getAttribute('data-wear-rep'));
        return;
      }
      const editBtn = e.target.closest('[data-edit-prod]');
      if (editBtn) return openEditProductModal(editBtn.getAttribute('data-edit-prod'));

      const delBtn = e.target.closest('[data-del-prod]');
      if (delBtn && typeof inventory.deleteProduct === 'function') {
        inventory.deleteProduct(delBtn.getAttribute('data-del-prod'));
        showNotice('Artículo eliminado.');
      }
    });

    document.querySelectorAll('.theme-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const t = btn.getAttribute('data-theme');
        applyTheme(t);
        setTxMode(activeTxMode);
        switchTab(activeTab);
        showNotice(`Tema ${t} aplicado.`);
      });
    });

    document.querySelectorAll('.preset-emoji-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        applyBrandIcon(btn.getAttribute('data-emoji'));
        showNotice('Ícono actualizado.');
      });
    });

    on('icon-upload-input', 'change', (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = (ev) => {
        if (ev.target?.result) {
          applyBrandIcon(ev.target.result);
          showNotice('Imagen de ícono guardada.');
        }
      };
      reader.readAsDataURL(file);
    });

    on('wallet-csv-input', 'change', (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file || !finance) return;
      const reader = new FileReader();
      reader.onload = (ev) => {
        const count = finance.importWalletCSVText(ev.target?.result || '');
        if ($('csv-import-feedback')) {
          $('csv-import-feedback').textContent = `✅ ${count} movimiento(s) importado(s).`;
        }
        showNotice(`Importados ${count} movimientos.`);
      };
      reader.readAsText(file);
    });

    on('btn-save-ai-vision-key', 'click', () => {
      const val = ($('ai-vision-key-input')?.value || '').trim();
      if (!val) return showNotice('Ingresa una API Key válida.', true);
      safeStorageSet(localStorage, AI_KEY_STORAGE, val);
      if ($('ai-vision-key-status')) $('ai-vision-key-status').textContent = '✅ Lector IA de boletas activo.';
      showNotice('Clave IA guardada.');
    });

    on('btn-save-gmaps-key', 'click', () => {
      const val = ($('gmaps-key-input')?.value || '').trim();
      if (!val) return showNotice('Ingresa una API Key válida.', true);
      safeStorageSet(localStorage, GMAPS_KEY_STORAGE, val);
      if ($('gmaps-key-status')) $('gmaps-key-status').textContent = '✅ Clave de Google Maps configurada.';
      showNotice('Clave de Google Maps guardada.');
    });

    on('btn-save-fb', 'click', () => {
      const raw = ($('firebase-config-input')?.value || '').trim();
      if (!raw) return showNotice('Pega tu configuración JSON de Firebase.', true);
      try {
        const parsed = JSON.parse(raw);
        safeStorageSet(localStorage, 'smartfinanzas_fb_cfg', JSON.stringify(parsed));
        if (typeof window.__initFirebase === 'function') window.__initFirebase(parsed);
        showNotice('Configuración de Firebase guardada.');
      } catch (_) {
        showNotice('JSON de Firebase inválido.', true);
      }
    });

    on('btn-login-google', 'click', () => {
      if (typeof window.__googleLogin === 'function') {
        window.__googleLogin();
      } else {
        showNotice('Configura Firebase primero.', true);
      }
    });
  }

  function init() {
    restoreAppearance();
    bindEvents();
    restoreCameraSessionSnapshot();
    restorePurchaseDraft();
    toggleItemFields();
    switchTab(activeTab);
    setTxMode(activeTxMode);
    renderAll();

    if (store && typeof store.subscribe === 'function') {
      store.subscribe(() => renderAll());
    }
  }

  window.AppModules.ui = {
    init,
    renderAll,
    switchTab,
    setTxMode,
    openAIChatModal,
    showNotice
  };
})();
