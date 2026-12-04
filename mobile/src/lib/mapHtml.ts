// A small Leaflet + OpenStreetMap page, shown inside the app (a WebView on
// phones, an iframe on web): you in red, donors in blue. Same map stack as the
// website. Leaflet comes from the CDN with integrity hashes, so a changed file
// is refused.
//
// The page is loaded once. Later positions are passed in with draw(...) (see
// mapUpdateScript and DonorMap), so your pin moves without the map reloading.

export type MapPoint = { lat: number; lng: number };
export type MapDonor = MapPoint & { name: string; bloodGroup?: string; distance?: string };

// JSON inside <script>: escape "<" so a donor name can't close the tag.
export function mapData(me: MapPoint | null, donors: MapDonor[]): string {
  return JSON.stringify({ me, donors }).replace(/</g, '\\u003c');
}

// JavaScript that redraws an already-loaded map page with new data.
export function mapUpdateScript(me: MapPoint | null, donors: MapDonor[]): string {
  return `window.draw && window.draw(${mapData(me, donors)}); true;`;
}

export function mapHtml(me: MapPoint | null, donors: MapDonor[]): string {
  return `<!DOCTYPE html>
<html><head>
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1">
<link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css"
  integrity="sha256-p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY=" crossorigin="anonymous">
<script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"
  integrity="sha256-20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo=" crossorigin="anonymous"></script>
<style>
  html, body, #map { height: 100%; margin: 0; }
  .leaflet-popup-content { font: 13px -apple-system, Roboto, sans-serif; }
  .go { display: inline-block; margin-top: 6px; padding: 4px 10px; border-radius: 6px; background: #C8102E; color: #fff !important; text-decoration: none; font-weight: 600; }
</style>
</head><body><div id="map"></div>
<script>
  var map = L.map('map', { zoomControl: true, attributionControl: true });
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
  }).addTo(map);
  var layer = L.layerGroup().addTo(map);
  var points = [];
  var lastFit = null;

  function donorPopup(d) {
    // Built from text, never HTML, so names can't inject markup.
    var box = document.createElement('div');
    var name = document.createElement('strong');
    name.textContent = d.name;
    box.appendChild(name);
    box.appendChild(document.createElement('br'));
    box.appendChild(document.createTextNode('Blood group ' + (d.bloodGroup || '–') + (d.distance ? ' · ' + d.distance + ' km' : '')));
    box.appendChild(document.createElement('br'));
    var go = document.createElement('a');
    go.className = 'go';
    go.textContent = 'Directions';
    go.href = 'https://www.google.com/maps/dir/?api=1&destination=' + d.lat + ',' + d.lng;
    go.target = '_blank';
    box.appendChild(go);
    return box;
  }

  function fit() {
    if (points.length > 1) map.fitBounds(points, { padding: [30, 30], maxZoom: 15 });
    else if (points.length === 1) map.setView(points[0], 14);
    else map.setView([22.5, 79], 4); // India, until a location is known
  }

  // Draws you and the donors. Re-zooms only when the donors change or you
  // moved about 100 m or more, so small GPS updates don't move the map.
  window.draw = function (data) {
    layer.clearLayers();
    points = [];
    if (data.me) {
      var me = [data.me.lat, data.me.lng];
      points.push(me);
      L.circleMarker(me, { radius: 9, color: '#fff', weight: 3, fillColor: '#C8102E', fillOpacity: 1 })
        .addTo(layer).bindPopup('You are here');
    }
    data.donors.forEach(function (d) {
      var at = [d.lat, d.lng];
      points.push(at);
      L.circleMarker(at, { radius: 8, color: '#fff', weight: 2, fillColor: '#2563EB', fillOpacity: 1 })
        .addTo(layer).bindPopup(donorPopup(d));
    });
    var key = (data.me ? data.me.lat.toFixed(3) + ',' + data.me.lng.toFixed(3) : '') + '|' +
      data.donors.map(function (d) { return d.lat + ',' + d.lng; }).join(';');
    if (key !== lastFit) {
      lastFit = key;
      fit();
    }
  };

  // On web the app sends updates with postMessage (the iframe has no
  // injectJavaScript).
  window.addEventListener('message', function (event) {
    if (event.data && event.data.type === 'thalai-map') window.draw(event.data.data);
  });

  window.draw(${mapData(me, donors)});
  // The app can create this page before its screen is laid out (size 0), so
  // redraw whenever the map's size changes.
  new ResizeObserver(function () {
    map.invalidateSize();
    fit();
  }).observe(document.getElementById('map'));
</script>
</body></html>`;
}
