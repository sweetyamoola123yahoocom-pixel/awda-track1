// Runs INSIDE the WebView (plain browser JavaScript, not React Native).
// Packed into src/screens/map/pixel-map-html.ts by scripts/build-pixel-map.mjs.
//
// How it stays pixelated: MapLibre draws the map into a canvas at about 1/4 of the screen's
// real resolution (pixelRatio), and CSS `image-rendering: pixelated` enlarges that canvas
// with nearest-neighbour scaling. Zones, labels, pins and the character are drawn on top
// as normal sharp page elements, so they are NOT pixelated.
//
// Talking to the app: the app calls window.DG.receive({...}); we answer with
// window.ReactNativeWebView.postMessage(JSON).
/* global maplibregl */
(function () {
  'use strict';
  var INIT = window.DG_INIT || {};
  var TEX = window.DG_TEXTURES || {};
  var BUILDINGS = window.DG_BUILDINGS || [];
  var PIXEL = INIT.pixelSize || 4; // size of one map pixel, in real screen pixels
  var DPR = window.devicePixelRatio || 1;
  var RATIO = Math.max(0.2, DPR / PIXEL);

  function post(msg) {
    if (window.ReactNativeWebView) window.ReactNativeWebView.postMessage(JSON.stringify(msg));
  }
  window.onerror = function (message) {
    post({ type: 'error', message: String(message) });
  };

  // ───────────────────────── style ─────────────────────────
  var ROAD_CLASSES = ['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'minor', 'service', 'track'];
  function roadWidth(scale) {
    var w = function (z) {
      return [
        'match', ['get', 'class'],
        ['motorway', 'trunk'], z === 12 ? 2.5 : 30,
        ['primary', 'secondary'], z === 12 ? 1.8 : 24,
        'tertiary', z === 12 ? 1.2 : 18,
        ['service', 'track'], z === 12 ? 0.4 : 7,
        z === 12 ? 0.6 : 12,
      ];
    };
    var a = w(12), b = w(18);
    if (scale !== 1) {
      a = ['*', a, scale];
      b = ['*', b, scale];
    }
    return ['interpolate', ['exponential', 1.6], ['zoom'], 12, a, 18, b];
  }

  // Pick a wall style per building so the city isn't uniform; tall towers get glass.
  var variant = [
    'case',
    ['>', ['coalesce', ['get', 'render_height'], 0], 45], 3,
    ['%', ['+', ['to-number', ['id'], 0], ['round', ['*', ['coalesce', ['get', 'render_height'], 6], 3]]], BUILDINGS.length],
  ];
  function byVariant(key) {
    var m = ['match', ['to-number', variant, 0]];
    BUILDINGS.forEach(function (b, i) {
      m.push(i, b[key]);
    });
    m.push(BUILDINGS[0][key]);
    return m;
  }
  var height = ['coalesce', ['get', 'render_height'], 6];
  var base = ['coalesce', ['get', 'render_min_height'], 0];

  var style = {
    version: 8,
    sources: {
      omt: { type: 'vector', url: 'https://tiles.openfreemap.org/planet' },
    },
    light: { anchor: 'viewport', color: '#FFF3DD', intensity: 0.38, position: [1.3, 210, 35] },
    layers: [
      { id: 'ground', type: 'background', paint: { 'background-pattern': 'sand' } },
      {
        id: 'greens',
        type: 'fill',
        source: 'omt',
        'source-layer': 'landcover',
        filter: ['match', ['get', 'class'], ['grass', 'wood', 'farmland'], true, false],
        paint: { 'fill-pattern': ['match', ['get', 'class'], 'wood', 'woods', 'grass'] },
      },
      {
        id: 'green-landuse',
        type: 'fill',
        source: 'omt',
        'source-layer': 'landuse',
        filter: ['match', ['get', 'class'], ['grass', 'park', 'cemetery', 'recreation_ground', 'playground', 'garden', 'pitch'], true, false],
        paint: { 'fill-pattern': 'grass' },
      },
      { id: 'parks', type: 'fill', source: 'omt', 'source-layer': 'park', paint: { 'fill-pattern': 'grass' } },
      { id: 'water', type: 'fill', source: 'omt', 'source-layer': 'water', paint: { 'fill-pattern': 'water' } },
      {
        id: 'waterways',
        type: 'line',
        source: 'omt',
        'source-layer': 'waterway',
        paint: { 'line-color': '#2F7480', 'line-width': ['interpolate', ['linear'], ['zoom'], 12, 1, 18, 6] },
      },
      {
        id: 'paths',
        type: 'line',
        source: 'omt',
        'source-layer': 'transportation',
        filter: ['==', ['get', 'class'], 'path'],
        paint: { 'line-color': '#D5B67E', 'line-width': ['interpolate', ['linear'], ['zoom'], 14, 1, 18, 4] },
      },
      {
        id: 'road-edges',
        type: 'line',
        source: 'omt',
        'source-layer': 'transportation',
        filter: ['all', ['match', ['get', 'class'], ROAD_CLASSES, true, false], ['!=', ['get', 'brunnel'], 'tunnel']],
        layout: { 'line-cap': 'butt', 'line-join': 'miter' },
        paint: { 'line-color': '#B99A68', 'line-width': roadWidth(1.25) },
      },
      {
        id: 'roads',
        type: 'line',
        source: 'omt',
        'source-layer': 'transportation',
        filter: ['all', ['match', ['get', 'class'], ROAD_CLASSES, true, false], ['!=', ['get', 'brunnel'], 'tunnel']],
        layout: { 'line-cap': 'butt', 'line-join': 'miter' },
        paint: { 'line-pattern': 'paving', 'line-width': roadWidth(1) },
      },
    ]
      // One wall layer per building style: MapLibre skips drawing a wall texture chosen per
      // building, but a fixed texture per layer works, so each layer takes its share of buildings.
      .concat(
        BUILDINGS.map(function (b, i) {
          return {
            id: 'walls-' + i,
            type: 'fill-extrusion',
            source: 'omt',
            'source-layer': 'building',
            minzoom: 13,
            filter: ['all', ['!=', ['get', 'hide_3d'], true], ['==', ['to-number', variant, 0], i]],
            paint: {
              'fill-extrusion-pattern': b.id,
              'fill-extrusion-height': height,
              'fill-extrusion-base': base,
              'fill-extrusion-vertical-gradient': true,
            },
          };
        }),
      )
      .concat([
      {
        // Thin darker cap on top of every building, so roofs and walls look different.
        id: 'roofs',
        type: 'fill-extrusion',
        source: 'omt',
        'source-layer': 'building',
        minzoom: 13,
        filter: ['!=', ['get', 'hide_3d'], true],
        paint: {
          'fill-extrusion-color': byVariant('roof'),
          'fill-extrusion-base': ['max', base, ['-', height, 1.2]],
          'fill-extrusion-height': ['+', height, 0.6],
          'fill-extrusion-vertical-gradient': false,
        },
      },
      // No symbol layers at all: no POIs, shops, transit, street names or labels.
    ]),
  };

  // ───────────────────────── textures ─────────────────────────
  var images = {};
  var waiting = Object.keys(TEX).map(function (name) {
    return new Promise(function (resolve) {
      var img = new Image();
      img.onload = function () {
        images[name] = img;
        resolve();
      };
      img.onerror = resolve;
      img.src = TEX[name];
    });
  });

  var map;
  Promise.all(waiting).then(start);

  function start() {
    try {
      map = new maplibregl.Map({
        container: 'map',
        style: style,
        center: INIT.center || [53.78, 23.13],
        zoom: INIT.zoom || 16.6,
        pitch: INIT.pitch || 55,
        bearing: 0,
        pixelRatio: RATIO,
        antialias: false,
        fadeDuration: 0,
        maxPitch: 65,
        touchPitch: false,
        attributionControl: { compact: true },
      });
    } catch (e) {
      post({ type: 'fatal', message: String(e && e.message) });
      return;
    }
    // One texture pixel = one map pixel (they are enlarged together). Add every texture as
    // soon as the style exists (the background never asks for its texture by itself).
    function addImage(id) {
      var img = images[id];
      if (img && !map.hasImage(id)) map.addImage(id, img, { pixelRatio: RATIO });
    }
    map.on('style.load', function () {
      Object.keys(images).forEach(addImage);
    });
    map.on('styleimagemissing', function (e) {
      addImage(e.id);
    });
    map.on('load', function () {
      post({ type: 'ready', pixelRatio: RATIO });
    });
    map.on('error', function (e) {
      post({ type: 'error', message: String(e && e.error && e.error.message) });
    });
    map.on('click', function () {
      post({ type: 'press' });
    });
    ['dragstart', 'rotatestart', 'zoomstart', 'pitchstart'].forEach(function (ev) {
      map.on(ev, function (e) {
        if (e && e.originalEvent) post({ type: 'drag' });
      });
    });
    map.on('render', drawZones);
    if (window.DG_PENDING) window.DG_PENDING.forEach(receive);
    window.DG_PENDING = null;
  }

  // ───────────────────────── sharp zone outlines (SVG on top) ─────────────────────────
  var svg = document.getElementById('zones');
  var zones = [];
  var selectedId = null;

  function ring(z) {
    var pts = [];
    var kx = 111320 * Math.cos((z.lat * Math.PI) / 180);
    for (var i = 0; i < 72; i++) {
      var a = (i / 72) * Math.PI * 2;
      pts.push([z.lng + (z.radius_m * Math.sin(a)) / kx, z.lat + (z.radius_m * Math.cos(a)) / 111320]);
    }
    return pts;
  }

  function drawZones() {
    if (!map) return;
    var out = '';
    for (var i = 0; i < zones.length; i++) {
      var z = zones[i];
      var d = '';
      for (var k = 0; k < z.ring.length; k++) {
        var p = map.project(z.ring[k]);
        d += (k ? 'L' : 'M') + p.x.toFixed(1) + ' ' + p.y.toFixed(1);
      }
      var sel = z.id === selectedId;
      var stroke = z.is_special ? '#E8B931' : '#0F5257';
      var fill = z.is_special ? 'rgba(232,185,49,0.22)' : sel ? 'rgba(43,163,160,0.30)' : 'rgba(43,163,160,0.17)';
      out += '<path d="' + d + 'Z" fill="' + fill + '" stroke="' + stroke + '" stroke-width="' + (sel ? 4 : 2.5) + '" stroke-linejoin="round"/>';
    }
    svg.innerHTML = out;
  }

  // ───────────────────────── markers (sharp page elements) ─────────────────────────
  var markers = [];
  var player = null;

  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function tap(el, msg) {
    el.addEventListener('click', function (ev) {
      ev.stopPropagation();
      post(msg);
    });
  }

  function setData(m) {
    zones = (m.zones || []).map(function (z) {
      return Object.assign({}, z, { ring: ring(z) });
    });
    selectedId = m.selectedId || null;
    markers.forEach(function (mk) {
      mk.remove();
    });
    markers = [];
    (m.zones || []).forEach(function (z) {
      var el = document.createElement('div');
      el.className = 'dg-label ' + (z.is_special ? 'dg-label-special' : 'dg-label-personal');
      el.dir = 'auto';
      el.innerHTML = '<b>' + (z.is_special ? '★ ' : '') + esc(z.title) + '</b><span>' + esc(z.sub) + '</span>';
      tap(el, { type: 'zone', id: z.id });
      markers.push(new maplibregl.Marker({ element: el, anchor: 'center' }).setLngLat([z.lng, z.lat]).addTo(map));
    });
    (m.reports || []).forEach(function (r) {
      var el = document.createElement('div');
      el.className = 'dg-flag' + (r.id === selectedId ? ' dg-selected' : '');
      el.innerHTML = INIT.flagSvg || '';
      tap(el, { type: 'report', id: r.id });
      markers.push(new maplibregl.Marker({ element: el, anchor: 'bottom' }).setLngLat([r.lng, r.lat]).addTo(map));
    });
    drawZones();
  }

  function setPlayer(m) {
    if (!m.visible) {
      if (player) player.remove();
      player = null;
      return;
    }
    if (!player) {
      var el = document.createElement('div');
      el.className = 'dg-player';
      el.innerHTML = '<div class="dg-ring"></div><div class="dg-body">' + (INIT.guardianSvg || '') + '</div>';
      player = new maplibregl.Marker({ element: el, anchor: 'bottom' });
      player.setLngLat(m.at).addTo(map);
    }
    player.setLngLat(m.at);
    player.getElement().classList.toggle('dg-walking', !!m.walking);
  }

  // ───────────────────────── messages from the app ─────────────────────────
  function receive(m) {
    if (!map) {
      (window.DG_PENDING = window.DG_PENDING || []).push(m);
      return;
    }
    if (m.type === 'camera') {
      map.easeTo({
        center: m.center,
        bearing: m.bearing,
        pitch: m.pitch,
        zoom: m.zoom,
        padding: { top: m.padTop || 0, bottom: 0, left: 0, right: 0 },
        duration: m.duration,
        easing: function (t) {
          return t;
        },
      });
    } else if (m.type === 'fit') {
      var b = new maplibregl.LngLatBounds();
      m.points.forEach(function (p) {
        b.extend(p);
      });
      map.setPadding({ top: 0, bottom: 0, left: 0, right: 0 });
      map.fitBounds(b, { padding: m.padding, bearing: 0, pitch: 0, duration: 650, maxZoom: m.maxZoom || 16 });
    } else if (m.type === 'data') {
      setData(m);
    } else if (m.type === 'player') {
      setPlayer(m);
    }
  }
  window.DG = {
    receive: receive,
    getMap: function () {
      return map;
    },
  };
})();
