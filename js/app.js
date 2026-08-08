/* Property Location Web Map
 * ---------------------------------------------------------------
 * Rebuilt from a qgis2web export into a clean, single-purpose
 * Leaflet map. All landmark data lives in /data/*.geojson.
 * ------------------------------------------------------------- */

const CATEGORY_CONFIG = {
  schools: {
    label: "Schools",
    file: "data/schools.geojson",
    color: "#3d6e93",
    defaultOn: true,
    tag: "School",
  },
  churches: {
    label: "Places of Worship",
    file: "data/churches.geojson",
    color: "#8b3a46",
    defaultOn: true,
    tag: "Worship",
  },
  grocery_stores: {
    label: "Grocery Stores",
    file: "data/grocery_stores.geojson",
    color: "#6b4c7a",
    defaultOn: true,
    tag: "Grocery",
  },
  bus_stops: {
    label: "Bus Stops",
    file: "data/bus_stops.geojson",
    color: "#c97a3d",
    defaultOn: false, // dense layer (184 points) — off by default to keep the map legible
    tag: "Transit",
  },
};

const PROPERTY_FILE = "data/property.geojson";
const BUFFER_FILE = "data/buffer.geojson";

const map = L.map("map", {
  zoomControl: false,
  attributionControl: true,
}).setView([37.422, -122.0841], 14);

L.control.zoom({ position: "bottomleft" }).addTo(map);

L.tileLayer(
  "https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png",
  {
    attribution:
      '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>',
    maxZoom: 19,
  }
).addTo(map);

const layerGroups = {};
const layerCounts = {};

function popupHtml(name, distance, tag, color) {
  const dist = typeof distance === "number" ? `${distance.toFixed(1)} mi from property` : "";
  return `
    <div class="popup-title">${name || "Unnamed location"}</div>
    <p class="popup-meta">${dist}</p>
    <span class="popup-tag" style="background:${color}">${tag}</span>
  `;
}

function loadCategory(key, cfg) {
  return fetch(cfg.file)
    .then((r) => r.json())
    .then((geojson) => {
      const layer = L.geoJSON(geojson, {
        pointToLayer: (feature, latlng) =>
          L.circleMarker(latlng, {
            radius: 5.5,
            weight: 1.4,
            color: "#fff",
            fillColor: cfg.color,
            fillOpacity: 0.9,
          }),
        onEachFeature: (feature, layer) => {
          const p = feature.properties || {};
          layer.bindPopup(
            popupHtml(p.name, p.distance_from_property_mi, cfg.tag, cfg.color)
          );
        },
      });

      layerGroups[key] = layer;
      layerCounts[key] = (geojson.features || []).length;

      if (cfg.defaultOn) layer.addTo(map);
      return layer;
    })
    .catch((err) => {
      console.error(`Failed to load ${cfg.file}`, err);
      layerCounts[key] = 0;
    });
}

function propertyIcon() {
  return L.divIcon({
    className: "",
    html: '<div class="property-marker"><div class="ring"></div><div class="core"></div></div>',
    iconSize: [22, 22],
    iconAnchor: [11, 11],
  });
}

let bufferLayer = null;

function loadProperty() {
  return fetch(PROPERTY_FILE)
    .then((r) => r.json())
    .then((geojson) => {
      const feature = geojson.features[0];
      const [lon, lat] = feature.geometry.coordinates;
      const name = feature.properties.name || "Property";

      L.marker([lat, lon], { icon: propertyIcon(), zIndexOffset: 1000 })
        .addTo(map)
        .bindPopup(
          `<div class="popup-title">${name}</div><p class="popup-meta">Subject property</p>`
        )
        .openPopup();
    })
    .catch((err) => console.error("Failed to load property location", err));
}

function loadBuffer() {
  return fetch(BUFFER_FILE)
    .then((r) => r.json())
    .then((geojson) => {
      bufferLayer = L.geoJSON(geojson, {
        style: {
          color: "#c9a227",
          weight: 2,
          dashArray: "6 6",
          fillColor: "#c9a227",
          fillOpacity: 0.05,
        },
      }).addTo(map);
      bufferLayer.setStyle({ opacity: 0 });
      requestAnimationFrame(() => {
        const path = bufferLayer.getLayers()[0]?._path;
        if (path) {
          path.style.transition = "opacity 900ms ease";
        }
        bufferLayer.setStyle({ opacity: 1 });
      });
    })
    .catch((err) => console.error("Failed to load radius buffer", err));
}

function buildLegend() {
  const list = document.getElementById("layer-list");
  list.innerHTML = "";

  Object.entries(CATEGORY_CONFIG).forEach(([key, cfg]) => {
    const row = document.createElement("label");
    row.className = "layer-row";

    const count = layerCounts[key] ?? "\u2013";

    row.innerHTML = `
      <span class="swatch" style="--sw:${cfg.color}"></span>
      <span class="label">${cfg.label}</span>
      <span class="count">${count}</span>
      <span class="switch">
        <input type="checkbox" data-key="${key}" ${cfg.defaultOn ? "checked" : ""}>
        <span class="slider"></span>
      </span>
    `;
    list.appendChild(row);
  });

  // Radius ring toggle
  const ringRow = document.createElement("label");
  ringRow.className = "layer-row";
  ringRow.innerHTML = `
    <span class="swatch ring"></span>
    <span class="label">2 Mile Radius</span>
    <span class="count"></span>
    <span class="switch">
      <input type="checkbox" data-key="__buffer" checked>
      <span class="slider"></span>
    </span>
  `;
  list.appendChild(ringRow);

  list.addEventListener("change", (e) => {
    const key = e.target.getAttribute("data-key");
    if (!key) return;
    const on = e.target.checked;

    if (key === "__buffer") {
      if (!bufferLayer) return;
      if (on) map.addLayer(bufferLayer);
      else map.removeLayer(bufferLayer);
      return;
    }

    const layer = layerGroups[key];
    if (!layer) return;
    if (on) map.addLayer(layer);
    else map.removeLayer(layer);
  });
}

function initMobilePanel() {
  const panel = document.getElementById("panel");
  const openBtn = document.getElementById("panel-toggle");
  const closeBtn = document.getElementById("panel-close");

  openBtn.addEventListener("click", () => panel.classList.add("open"));
  closeBtn.addEventListener("click", () => panel.classList.remove("open"));
}

async function init() {
  try {
    await Promise.all([
      loadProperty(),
      loadBuffer(),
      ...Object.entries(CATEGORY_CONFIG).map(([key, cfg]) => loadCategory(key, cfg)),
    ]);
  } catch (err) {
    console.error("One or more layers failed to load:", err);
  } finally {
    // Always build the legend panel and wire up controls, even if a
    // data layer failed to load — a missing layer shouldn't take the
    // whole UI down with it.
    buildLegend();
    initMobilePanel();
  }
}

init();
