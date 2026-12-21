import { formatDistance } from './location.js';

export class RestaurantMap {
  constructor(containerId, { onPickLocation, onSelectRestaurant } = {}) {
    this.containerId = containerId;
    this.onPickLocation = onPickLocation;
    this.onSelectRestaurant = onSelectRestaurant;

    this.map = null;
    this.userMarker = null;
    this.radiusCircle = null;
    this.markersLayer = null;
    this.markerById = new Map();
    this.pickMode = false;
  }

  init(center, radiusMeters = 1000) {
    if (typeof window.L === 'undefined') {
      console.warn('Leaflet 尚未載入成功');
      return;
    }

    const L = window.L;
    this.map = L.map(this.containerId, {
      zoomControl: true,
      scrollWheelZoom: true,
    }).setView([center.lat, center.lng], 15);

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a>',
    }).addTo(this.map);

    this.markersLayer = L.layerGroup().addTo(this.map);

    this.map.on('click', (e) => {
      if (this.pickMode && this.onPickLocation) {
        this.onPickLocation({ lat: e.latlng.lat, lng: e.latlng.lng });
      }
    });

    this.setUserLocation(center, radiusMeters, { pan: false, isReal: false });
  }

  setPickMode(enabled) {
    this.pickMode = Boolean(enabled);
    const el = this.map?.getContainer();
    if (el) {
      el.classList.toggle('map-pick-cursor', this.pickMode);
    }
  }

  setUserLocation(center, radiusMeters = 1000, { pan = true, isReal = true } = {}) {
    if (!this.map || !window.L) return;
    const L = window.L;

    const icon = L.divIcon({
      className: 'user-pin-wrapper',
      html: `<div class="user-pin ${isReal ? 'is-real' : 'is-preview'}"><span></span></div>`,
      iconSize: [26, 26],
      iconAnchor: [13, 13],
    });

    if (this.userMarker) {
      this.userMarker.setLatLng([center.lat, center.lng]);
      this.userMarker.setIcon(icon);
    } else {
      this.userMarker = L.marker([center.lat, center.lng], { icon, zIndexOffset: 1000 }).addTo(this.map);
    }

    this.userMarker.bindPopup(
      isReal ? '<strong>你的目前位置</strong><br/>以此為中心搜尋周圍餐點' : '<strong>預設瀏覽視野</strong><br/>請點「使用目前定位」或直接點擊地圖選位'
    );

    this.updateRadius(center, radiusMeters);

    if (pan) {
      this.fitToRadius(center, radiusMeters);
    }
  }

  updateRadius(center, radiusMeters = 1000) {
    if (!this.map || !window.L) return;
    const L = window.L;
    if (this.radiusCircle) {
      this.radiusCircle.setLatLng([center.lat, center.lng]);
      this.radiusCircle.setRadius(radiusMeters);
    } else {
      this.radiusCircle = L.circle([center.lat, center.lng], {
        radius: radiusMeters,
        color: '#D95D39',
        weight: 1.5,
        dashArray: '6, 6',
        fillColor: '#D95D39',
        fillOpacity: 0.08,
        interactive: false,
      }).addTo(this.map);
    }
  }

  fitToRadius(center, radiusMeters) {
    if (!this.map || !this.radiusCircle) return;
    this.map.setView([center.lat, center.lng]);
    const bounds = this.radiusCircle.getBounds();
    this.map.fitBounds(bounds, { padding: [24, 24], maxZoom: 16 });
  }

  renderRestaurants(restaurants, selectedId = null) {
    if (!this.map || !this.markersLayer || !window.L) return;
    const L = window.L;

    this.markersLayer.clearLayers();
    this.markerById.clear();

    restaurants.forEach((r, idx) => {
      const isSelected = r.id === selectedId;
      const icon = L.divIcon({
        className: 'shop-pin-wrapper',
        html: `<div class="shop-pin ${isSelected ? 'is-selected' : ''} ${r.isDemo ? 'is-demo' : ''}">${idx + 1}</div>`,
        iconSize: [30, 30],
        iconAnchor: [15, 30],
        popupAnchor: [0, -28],
      });

      const marker = L.marker([r.lat, r.lng], {
        icon,
        zIndexOffset: isSelected ? 900 : 100 - idx,
      });

      const metaLine = [
        formatDistance(r.distanceMeters),
        r.rating != null ? `${r.rating.toFixed(1)}★` : '無星等',
        r.avgPrice != null ? `$${r.avgPrice}` : '無價位',
      ].join(' · ');

      const popupHtml = `
        <div class="map-popup">
          <div class="map-popup-title">${escapeHtml(r.name)}</div>
          <div class="map-popup-meta">${escapeHtml(metaLine)}</div>
          <div class="map-popup-score">需求匹配度 ${r.matchScore}%</div>
        </div>
      `;

      marker.bindPopup(popupHtml);
      marker.on('click', () => {
        if (this.onSelectRestaurant) this.onSelectRestaurant(r.id, { fromMap: true });
      });

      marker.addTo(this.markersLayer);
      this.markerById.set(r.id, { marker, restaurant: r, idx });
    });
  }

  highlightRestaurant(id, { openPopup = true, pan = true } = {}) {
    if (!this.map) return;
    for (const [mid, entry] of this.markerById.entries()) {
      const isSelected = mid === id;
      const L = window.L;
      entry.marker.setIcon(
        L.divIcon({
          className: 'shop-pin-wrapper',
          html: `<div class="shop-pin ${isSelected ? 'is-selected' : ''} ${entry.restaurant.isDemo ? 'is-demo' : ''}">${entry.idx + 1}</div>`,
          iconSize: [30, 30],
          iconAnchor: [15, 30],
          popupAnchor: [0, -28],
        })
      );
      entry.marker.setZIndexOffset(isSelected ? 900 : 100 - entry.idx);

      if (isSelected) {
        if (pan) {
          this.map.panTo([entry.restaurant.lat, entry.restaurant.lng], { animate: true, duration: 0.4 });
        }
        if (openPopup) {
          entry.marker.openPopup();
        }
      }
    }
  }

  invalidateSize() {
    if (this.map) {
      setTimeout(() => this.map.invalidateSize(), 120);
    }
  }
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
