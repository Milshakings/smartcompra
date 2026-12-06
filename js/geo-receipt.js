(function () {
  window.AppModules = window.AppModules || {};

  function readReceiptFile(file) {
    return new Promise((resolve) => {
      if (!file) return resolve(null);
      if (file.type === 'application/pdf') {
        resolve({
          name: file.name,
          mimeType: file.type,
          size: file.size,
          dataUrl: null
        });
        return;
      }

      const reader = new FileReader();
      reader.onload = (ev) => {
        const img = new Image();
        img.onload = () => {
          const maxW = 900;
          const scale = img.width > maxW ? maxW / img.width : 1;
          const canvas = document.createElement('canvas');
          canvas.width = Math.round(img.width * scale);
          canvas.height = Math.round(img.height * scale);
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          resolve({
            name: file.name,
            mimeType: 'image/jpeg',
            size: file.size,
            dataUrl: canvas.toDataURL('image/jpeg', 0.72)
          });
        };
        img.onerror = () => resolve({ name: file.name, mimeType: file.type, dataUrl: ev.target.result });
        img.src = ev.target.result;
      };
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(file);
    });
  }

  function getCurrentCoords() {
    return new Promise((resolve, reject) => {
      if (!navigator.geolocation) {
        reject(new Error('Geolocalización no soportada en este navegador'));
        return;
      }
      navigator.geolocation.getCurrentPosition(
        (pos) => resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
        (err) => reject(new Error(err.message || 'No se pudo obtener ubicación')),
        { enableHighAccuracy: true, timeout: 10000 }
      );
    });
  }

  async function geocodeCurrentLocation(apiKey) {
    const cleanKey = (apiKey || '').trim();
    if (!cleanKey) throw new Error('Ingresa tu Google Maps API Key');

    const coords = await getCurrentCoords();
    const url = `https://maps.googleapis.com/maps/api/geocode/json?latlng=${coords.lat},${coords.lng}&key=${encodeURIComponent(cleanKey)}`;
    const resp = await fetch(url);
    const data = await resp.json();

    if (data.status !== 'OK' || !data.results || !data.results.length) {
      throw new Error(data.error_message || ('Geocoding sin resultados: ' + data.status));
    }

    const first = data.results[0];
    return {
      lat: coords.lat,
      lng: coords.lng,
      address: first.formatted_address
    };
  }

  function loadGoogleMapsScript(apiKey) {
    return new Promise((resolve, reject) => {
      const cleanKey = (apiKey || '').trim();
      if (!cleanKey) return reject(new Error('Falta Google Maps API Key'));
      if (window.google && window.google.maps) return resolve(window.google.maps);

      const existing = document.getElementById('google-maps-sdk');
      if (existing) {
        existing.addEventListener('load', () => resolve(window.google.maps));
        existing.addEventListener('error', () => reject(new Error('Error cargando Google Maps')));
        return;
      }

      const script = document.createElement('script');
      script.id = 'google-maps-sdk';
      script.async = true;
      script.defer = true;
      script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(cleanKey)}&libraries=places`;
      script.onload = () => resolve(window.google.maps);
      script.onerror = () => reject(new Error('No se pudo cargar Google Maps JS API'));
      document.head.appendChild(script);
    });
  }

  window.AppModules.geoReceipt = {
    readReceiptFile,
    getCurrentCoords,
    geocodeCurrentLocation,
    loadGoogleMapsScript
  };
})();
