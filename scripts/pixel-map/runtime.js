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
  var PIXEL = INIT.pixelSize || 6; // size of one map pixel, in real screen pixels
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

  // Only real parks are green: OpenMapTiles' "park" layer plus these landuse classes.
  var PARK_LANDUSE = ['park', 'garden', 'playground', 'pitch', 'recreation_ground'];
  var parkLanduse = ['match', ['get', 'class'], PARK_LANDUSE, true, false];

  // Building style per building: mostly sand / beige / white / terracotta (BUILDINGS[0..3]);
  // teal glass (BUILDINGS[4]) only for about a third of the towers over 60 m.
  var GLASS = BUILDINGS.length - 1;
  var idNum = ['to-number', ['id'], 0];
  var h0 = ['coalesce', ['get', 'render_height'], 6];
  var variant = [
    'case',
    ['all', ['>', h0, 60], ['==', ['%', idNum, 3], 0]], GLASS,
    ['%', ['+', idNum, ['round', ['*', h0, 3]]], GLASS],
  ];
  function byVariant(key) {
    var m = ['match', ['to-number', variant, 0]];
    BUILDINGS.forEach(function (b, i) {
      m.push(i, b[key]);
    });
    m.push(BUILDINGS[0][key]);
    return m;
  }
  var height = h0;
  var base = ['coalesce', ['get', 'render_min_height'], 0];
  var spriteSize = ['interpolate', ['exponential', 2], ['zoom'], 14, 0.3, 16.6, 1, 18.5, 3];

  var style = {
    version: 8,
    sources: {
      omt: { type: 'vector', url: 'https://tiles.openfreemap.org/planet' },
      deco: { type: 'geojson', data: { type: 'FeatureCollection', features: [] } },
    },
    light: { anchor: 'viewport', color: '#FFF3DD', intensity: 0.38, position: [1.3, 210, 35] },
    layers: [
      { id: 'ground', type: 'background', paint: { 'background-pattern': 'sand' } },
      {
        // Desert scrub, grass, sand, farmland outside parks: sand with a few dry shrubs.
        id: 'desert',
        type: 'fill',
        source: 'omt',
        'source-layer': 'landcover',
        paint: { 'fill-pattern': 'desert' },
      },
      { id: 'park-landuse', type: 'fill', source: 'omt', 'source-layer': 'landuse', filter: parkLanduse, paint: { 'fill-pattern': 'grass' } },
      { id: 'parks', type: 'fill', source: 'omt', 'source-layer': 'park', paint: { 'fill-pattern': 'grass' } },
      {
        id: 'park-hedges',
        type: 'line',
        source: 'omt',
        'source-layer': 'park',
        paint: { 'line-pattern': 'hedge', 'line-width': ['interpolate', ['linear'], ['zoom'], 14, 1.5, 18, 7] },
      },
      {
        id: 'park-landuse-hedges',
        type: 'line',
        source: 'omt',
        'source-layer': 'landuse',
        filter: parkLanduse,
        paint: { 'line-pattern': 'hedge', 'line-width': ['interpolate', ['linear'], ['zoom'], 14, 1.5, 18, 7] },
      },
      { id: 'water', type: 'fill', source: 'omt', 'source-layer': 'water', paint: { 'fill-pattern': 'water' } },
      {
        id: 'waterways',
        type: 'line',
        source: 'omt',
        'source-layer': 'waterway',
        paint: { 'line-color': '#2F7480', 'line-width': ['interpolate', ['linear'], ['zoom'], 12, 1, 18, 6] },
      },
      {
        id: 'walkway-edges',
        type: 'line',
        source: 'omt',
        'source-layer': 'transportation',
        filter: ['==', ['get', 'class'], 'path'],
        paint: { 'line-color': '#C9B188', 'line-width': ['interpolate', ['linear'], ['zoom'], 14, 1.6, 18, 10] },
      },
      {
        id: 'walkways',
        type: 'line',
        source: 'omt',
        'source-layer': 'transportation',
        filter: ['==', ['get', 'class'], 'path'],
        paint: { 'line-pattern': 'walkway', 'line-width': ['interpolate', ['linear'], ['zoom'], 14, 1, 18, 7] },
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
        {
          // Upright park sprites (trees, palms, benches...) that always face the camera.
          id: 'park-sprites',
          type: 'symbol',
          source: 'deco',
          minzoom: 14,
          layout: {
            'icon-image': ['get', 'kind'],
            'icon-anchor': 'bottom',
            'icon-size': spriteSize,
            'icon-pitch-alignment': 'viewport',
            'icon-rotation-alignment': 'viewport',
            'icon-allow-overlap': true,
            'icon-ignore-placement': true,
            'symbol-z-order': 'viewport-y',
          },
        },
        // No text layers at all: no POIs, shops, transit, street names or labels.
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
      scatterParks();
      setInterval(scatterParks, 1500); // re-check now and then as new park tiles arrive
    });
    map.on('idle', scatterParks);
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

  // ───────────────────────── park sprites, scattered inside park shapes ─────────────────────────
  // A fixed world grid (about CELL_M metres) is laid over each park. Every cell decides from its
  // own coordinates and the park's id whether it holds a sprite and which one, so sprites never
  // jump around when the map moves or tiles reload. Hard caps keep it smooth.
  var SPRITES = window.DG_SPRITES || [];
  var SPRITE_WEIGHT = SPRITES.reduce(function (a, s) {
    return a + s.weight;
  }, 0);
  var CELL_M = 11;
  var PLACE_CHANCE = 0.28; // share of grid cells that hold a sprite
  var MAX_SPRITES = 320; // the nearest ones to the map centre are kept
  var RANGE_M = 1400; // only parks this close to the map centre
  var FOUNTAIN_M2 = 6000; // parks bigger than this get a fountain in the middle
  var lastScatter = '';

  function hash3(a, b, c) {
    var h = (Math.imul(a, 374761393) + Math.imul(b, 668265263) + Math.imul(c, 1274126177)) | 0;
    h = Math.imul(h ^ (h >>> 13), 1103515245);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  }
  function pickSprite(r) {
    var t = r * SPRITE_WEIGHT;
    for (var i = 0; i < SPRITES.length; i++) {
      t -= SPRITES[i].weight;
      if (t < 0) return SPRITES[i].id;
    }
    return SPRITES[0].id;
  }
  function inside(pt, rings) {
    var hit = false;
    for (var r = 0; r < rings.length; r++) {
      var ring = rings[r];
      for (var i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        var xi = ring[i][0], yi = ring[i][1], xj = ring[j][0], yj = ring[j][1];
        if (yi > pt[1] !== yj > pt[1] && pt[0] < ((xj - xi) * (pt[1] - yi)) / (yj - yi) + xi) hit = !hit;
      }
    }
    return hit;
  }
  function polygonsOf(geom) {
    if (geom.type === 'Polygon') return [geom.coordinates];
    if (geom.type === 'MultiPolygon') return geom.coordinates;
    return [];
  }

  function scatterParks() {
    if (!map || !map.getSource('deco') || map.getZoom() < 14) return;
    var c = map.getCenter();
    var feats = window.DG_TEST_PARKS
      ? window.DG_TEST_PARKS() // desktop test page only (no OpenFreeMap there)
      : map
          .querySourceFeatures('omt', { sourceLayer: 'park' })
          .concat(map.querySourceFeatures('omt', { sourceLayer: 'landuse', filter: parkLanduse }));
    var key = feats.length + ':' + Math.round(c.lng * 300) + ':' + Math.round(c.lat * 300);
    if (key === lastScatter) return;
    lastScatter = key;

    var latRef = Math.round(c.lat); // grid size fixed per degree of latitude: stable while moving
    var dLat = CELL_M / 111320;
    var dLng = CELL_M / (111320 * Math.max(Math.cos((latRef * Math.PI) / 180), 0.2));
    var kx = 111320 * Math.cos((c.lat * Math.PI) / 180);
    var out = [];
    var used = {};
    var fountains = [];
    var fountainKeys = {};

    for (var f = 0; f < feats.length; f++) {
      var parkId = typeof feats[f].id === 'number' ? feats[f].id % 100000 : 0;
      var polys = polygonsOf(feats[f].geometry);
      for (var p = 0; p < polys.length; p++) {
        var rings = polys[p];
        var outer = rings[0];
        var minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity, area = 0, sx = 0, sy = 0;
        for (var i = 0; i < outer.length; i++) {
          var x = outer[i][0], y = outer[i][1];
          if (x < minX) minX = x;
          if (y < minY) minY = y;
          if (x > maxX) maxX = x;
          if (y > maxY) maxY = y;
          sx += x;
          sy += y;
          var n = outer[(i + 1) % outer.length];
          area += (x * n[1] - n[0] * y) * kx * 111320;
        }
        area = Math.abs(area / 2);
        var mx = ((minX + maxX) / 2 - c.lng) * kx, my = ((minY + maxY) / 2 - c.lat) * 111320;
        if (Math.sqrt(mx * mx + my * my) > RANGE_M) continue;

        if (area > FOUNTAIN_M2) {
          var cen = [sx / outer.length, sy / outer.length];
          var fk = parkId ? 'id' + parkId : Math.round(cen[0] * 3000) + ',' + Math.round(cen[1] * 3000);
          if (!fountainKeys[fk] && inside(cen, rings)) {
            fountainKeys[fk] = 1;
            fountains.push(cen);
          }
        }

        // Only look at the part of the park within range of the map centre.
        var rx = RANGE_M / kx, ry = RANGE_M / 111320;
        var x0 = Math.max(minX, c.lng - rx), x1 = Math.min(maxX, c.lng + rx);
        var y0 = Math.max(minY, c.lat - ry), y1 = Math.min(maxY, c.lat + ry);
        for (var gx = Math.floor(x0 / dLng); gx <= Math.floor(x1 / dLng); gx++) {
          for (var gy = Math.floor(y0 / dLat); gy <= Math.floor(y1 / dLat); gy++) {
            var cell = gx + ',' + gy;
            if (used[cell] || hash3(gx, gy, 1) > PLACE_CHANCE) continue;
            var pt = [(gx + 0.15 + 0.7 * hash3(gx, gy, 7)) * dLng, (gy + 0.15 + 0.7 * hash3(gx, gy, 13)) * dLat];
            if (!inside(pt, rings)) continue;
            used[cell] = 1;
            var ddx = (pt[0] - c.lng) * kx, ddy = (pt[1] - c.lat) * 111320;
            out.push({
              type: 'Feature',
              d: ddx * ddx + ddy * ddy,
              properties: { kind: pickSprite(hash3(gx, gy, 29 + (parkId % 7))) },
              geometry: { type: 'Point', coordinates: pt },
            });
          }
        }
      }
    }

    // Keep only the nearest sprites, so it stays smooth.
    out.sort(function (a, b) {
      return a.d - b.d;
    });
    out = out.slice(0, MAX_SPRITES);

    // Fountains, with a little clear space around them.
    fountains.forEach(function (fc) {
      out = out.filter(function (s) {
        var dx = (s.geometry.coordinates[0] - fc[0]) * kx, dy = (s.geometry.coordinates[1] - fc[1]) * 111320;
        return dx * dx + dy * dy > 81;
      });
      out.push({ type: 'Feature', properties: { kind: 'sp-fountain' }, geometry: { type: 'Point', coordinates: fc } });
    });
    map.getSource('deco').setData({ type: 'FeatureCollection', features: out });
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
