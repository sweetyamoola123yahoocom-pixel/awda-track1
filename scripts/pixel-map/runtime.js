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
  // Roads, retro pixel-art style. Every road is a stack of lines drawn into the low-resolution
  // canvas, so they come out chunky like the buildings:
  //   highways (motorway, trunk)      dark pixel asphalt, light curbs, 3 rows of white lane dashes
  //   main roads (primary, secondary) dark pixel asphalt, light curbs, yellow dashed centre line
  //   streets (tertiary)              grey pixel asphalt, light curbs, white dashed centre line
  //   residential / alleys            plain light grey (minor, service), no markings
  //   desert tracks (track)           sandy-brown dirt with darker edges
  //   park footpaths (path)           light sandy paths (the walkway layers above)
  // Widths are CSS pixels at zoom 12 and 18 (one map pixel = PIXEL / devicePixelRatio of them).
  var ROAD_CLASSES = ['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'minor', 'service', 'track'];
  var ROAD_GROUPS = {
    highway: ['motorway', 'trunk'],
    major: ['primary', 'secondary'],
    street: ['tertiary'],
    residential: ['minor', 'service'],
    track: ['track'],
  };
  var ROAD_W = { // [zoom 12, zoom 18]
    motorway: [3, 44], trunk: [3, 44],
    primary: [2.2, 32], secondary: [2.2, 32],
    tertiary: [1.5, 22],
    minor: [0.9, 13],
    service: [0.6, 10],
    track: [1, 16],
  };
  var CURBED = ROAD_GROUPS.highway.concat(ROAD_GROUPS.major, ROAD_GROUPS.street);
  /** Road width for `classes`, times `mult` (a number, or class -> number). */
  function roadWidth(mult, classes) {
    var list = classes || ROAD_CLASSES;
    function at(i) {
      var m = ['match', ['get', 'class']];
      list.forEach(function (c) {
        m.push(c, ROAD_W[c][i] * (typeof mult === 'number' ? mult : mult[c] || 1));
      });
      m.push(0);
      return m;
    }
    return ['interpolate', ['exponential', 1.6], ['zoom'], 12, at(0), 18, at(1)];
  }
  /** Distance from the centre of a highway to its outer lane lines (a quarter of its width). */
  function laneOffset(sign) {
    return ['interpolate', ['exponential', 1.6], ['zoom'], 12, sign * ROAD_W.motorway[0] * 0.26, 18, sign * ROAD_W.motorway[1] * 0.26];
  }
  /** Lane markings stay about one map pixel thick at our close-up camera. */
  var MARK_W = ['interpolate', ['linear'], ['zoom'], 14, 0.8, 16, 2, 18, 4];
  function isRoad(classes) {
    return ['all', ['match', ['get', 'class'], classes, true, false], ['!=', ['get', 'brunnel'], 'tunnel']];
  }
  function roadLayer(id, classes, paint, extra) {
    var l = {
      id: id,
      type: 'line',
      source: 'omt',
      'source-layer': 'transportation',
      filter: isRoad(classes),
      layout: { 'line-cap': 'butt', 'line-join': 'miter' },
      paint: paint,
    };
    if (extra) Object.keys(extra).forEach(function (k) { l[k] = extra[k]; });
    return l;
  }
  function markings(id, classes, colour, dash, offset) {
    var paint = { 'line-color': colour, 'line-width': MARK_W, 'line-dasharray': dash };
    if (offset) paint['line-offset'] = offset;
    return roadLayer(id, classes, paint, { minzoom: 14.5 });
  }
  var MARK_WHITE = '#F4F1E8';
  var MARK_YELLOW = '#E8B931';

  // Land types decide the look (OpenMapTiles classes):
  //  - city parks & gardens: pale park sand with lawns, tree clusters, hedge edge
  //  - farms / orchards / plantations: sand with neat rows of date palms
  //  - wetland (mangroves): mud with clusters of mangrove bushes
  //  - wood, scrub, other grass: open desert with scattered ghaf trees and shrubs
  // Nature reserves and protected areas get no fill of their own: their land type shows.
  var sub = ['coalesce', ['get', 'subclass'], ''];
  var LC = {
    park: ['all', ['==', ['get', 'class'], 'grass'], ['match', sub, ['park', 'garden', 'village_green', 'recreation_ground'], true, false]],
    farm: ['any', ['==', ['get', 'class'], 'farmland'], ['match', sub, ['orchard', 'plantation', 'vineyard', 'farmland', 'farm'], true, false]],
    wet: ['==', ['get', 'class'], 'wetland'],
  };
  LC.nature = ['all', ['match', ['get', 'class'], ['wood', 'grass'], true, false], ['!', LC.park], ['!', LC.farm]];
  LC.desert = ['all', ['!', LC.park], ['!', LC.farm], ['!', LC.wet]];
  var PARK_CLASS = ['==', ['get', 'class'], 'park'];
  var PARK_LANDUSE = ['match', ['get', 'class'], ['park', 'garden', 'recreation_ground', 'playground', 'pitch'], true, false];

  // Building style per building: mostly sand / beige / white / terracotta (BUILDINGS[0..3]);
  // teal glass (BUILDINGS[4]) only for about a third of the towers over 60 m.
  var GLASS = BUILDINGS.length - 1;
  var idNum = ['to-number', ['id'], 0];
  var h0 = ['max', ['coalesce', ['get', 'render_height'], 6], 3]; // never flat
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
  var spriteSize = ['interpolate', ['exponential', 2], ['zoom'], 14, 0.45, 15.2, 0.75, 16.6, 1, 18.5, 3];

  var style = {
    version: 8,
    sources: {
      omt: { type: 'vector', url: 'https://tiles.openfreemap.org/planet' },
      deco: { type: 'geojson', data: { type: 'FeatureCollection', features: [] } },
      lawns: { type: 'geojson', data: { type: 'FeatureCollection', features: [] } },
      hs: { type: 'geojson', data: { type: 'FeatureCollection', features: [] } },
      'hs-c': { type: 'geojson', data: { type: 'FeatureCollection', features: [] } },
      'hs-burst': { type: 'geojson', data: { type: 'FeatureCollection', features: [] } },
    },
    light: { anchor: 'viewport', color: '#FFF3DD', intensity: 0.38, position: [1.3, 210, 35] },
    layers: [
      { id: 'ground', type: 'background', paint: { 'background-pattern': 'sand' } },
      { id: 'lc-desert', type: 'fill', source: 'omt', 'source-layer': 'landcover', filter: LC.desert, paint: { 'fill-pattern': 'desert' } },
      { id: 'lc-farm', type: 'fill', source: 'omt', 'source-layer': 'landcover', filter: LC.farm, paint: { 'fill-pattern': 'farm-sand' } },
      { id: 'lc-wet', type: 'fill', source: 'omt', 'source-layer': 'landcover', filter: LC.wet, paint: { 'fill-pattern': 'mud' } },
      { id: 'lc-park', type: 'fill', source: 'omt', 'source-layer': 'landcover', filter: LC.park, paint: { 'fill-pattern': 'park-sand' } },
      { id: 'park-landuse', type: 'fill', source: 'omt', 'source-layer': 'landuse', filter: PARK_LANDUSE, paint: { 'fill-pattern': 'park-sand' } },
      { id: 'parks', type: 'fill', source: 'omt', 'source-layer': 'park', filter: PARK_CLASS, paint: { 'fill-pattern': 'park-sand' } },
      // Lawns: whole small parks, and patches under tree clusters in big ones (made below).
      { id: 'lawns', type: 'fill', source: 'lawns', paint: { 'fill-pattern': 'grass' } },
      {
        id: 'lc-park-hedges',
        type: 'line',
        source: 'omt',
        'source-layer': 'landcover',
        filter: LC.park,
        paint: { 'line-pattern': 'hedge', 'line-width': ['interpolate', ['linear'], ['zoom'], 14, 1.5, 18, 7] },
      },
      {
        id: 'park-hedges',
        type: 'line',
        source: 'omt',
        'source-layer': 'park',
        filter: PARK_CLASS,
        paint: { 'line-pattern': 'hedge', 'line-width': ['interpolate', ['linear'], ['zoom'], 14, 1.5, 18, 7] },
      },
      {
        id: 'park-landuse-hedges',
        type: 'line',
        source: 'omt',
        'source-layer': 'landuse',
        filter: PARK_LANDUSE,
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
      // Roads, bottom to top: every edge first (so crossings join cleanly), then curbs, surfaces
      // and lane markings.
      roadLayer('road-edges', ROAD_CLASSES, {
        'line-color': [
          'match', ['get', 'class'],
          'track', '#8E6B40', // darker pixel edge of the dirt track
          ['minor', 'service'], '#B3AB9C',
          '#9C8259', // dark outer edge of the curb, against the sand
        ],
        'line-width': roadWidth({ motorway: 1.42, trunk: 1.42, primary: 1.42, secondary: 1.42, tertiary: 1.45, minor: 1.3, service: 1.3, track: 1.4 }),
      }),
      roadLayer('road-curbs', CURBED, { 'line-color': '#E8DFCB', 'line-width': roadWidth(1.28, CURBED) }),
      roadLayer('road-residential', ROAD_GROUPS.residential, {
        'line-color': '#CFCAC0',
        'line-width': roadWidth(1, ROAD_GROUPS.residential),
      }),
      // One fixed texture per layer: choosing the texture per feature does not draw in this MapLibre.
      roadLayer('road-track', ROAD_GROUPS.track, { 'line-pattern': 'dirt', 'line-width': roadWidth(1, ROAD_GROUPS.track) }),
      roadLayer('road-street', ROAD_GROUPS.street, { 'line-pattern': 'asphalt', 'line-width': roadWidth(1, ROAD_GROUPS.street) }),
      roadLayer('road-main', ROAD_GROUPS.highway.concat(ROAD_GROUPS.major), {
        'line-pattern': 'asphalt-dark',
        'line-width': roadWidth(1, ROAD_GROUPS.highway.concat(ROAD_GROUPS.major)),
      }),
      markings('road-mark-highway', ROAD_GROUPS.highway, MARK_WHITE, [3, 3]),
      markings('road-mark-highway-l', ROAD_GROUPS.highway, MARK_WHITE, [3, 3], laneOffset(-1)),
      markings('road-mark-highway-r', ROAD_GROUPS.highway, MARK_WHITE, [3, 3], laneOffset(1)),
      markings('road-mark-major', ROAD_GROUPS.major, MARK_YELLOW, [3, 3]),
      markings('road-mark-street', ROAD_GROUPS.street, MARK_WHITE, [2, 3]),
      // Hotspots on the ground: soft fill, glow bands inside the edge, chunky ring.
      {
        id: 'hs-fill',
        type: 'fill',
        source: 'hs',
        filter: ['==', ['get', 'part'], 'fill'],
        paint: { 'fill-color': ['case', ['get', 'special'], '#E8B931', '#2BA3A0'], 'fill-opacity': ['case', ['get', 'target'], 0.24, 0.14] },
      },
      {
        id: 'hs-glow',
        type: 'line',
        source: 'hs',
        filter: ['==', ['get', 'part'], 'glow'],
        paint: {
          'line-color': ['case', ['get', 'special'], '#F2C94C', '#3FC1BC'],
          'line-width': 7,
          'line-opacity': ['*', ['get', 'o'], ['case', ['get', 'target'], 1.5, 1]],
        },
      },
      {
        id: 'hs-ring',
        type: 'line',
        source: 'hs',
        filter: ['==', ['get', 'part'], 'ring'],
        paint: {
          'line-color': ['case', ['get', 'special'], '#C99A1E', '#0F5257'],
          'line-width': ['case', ['get', 'target'], 7, 4],
        },
      },
      {
        id: 'hs-burst',
        type: 'line',
        source: 'hs-burst',
        paint: {
          'line-color': ['case', ['get', 'special'], '#F2C94C', '#3FC1BC'],
          'line-width': 8,
          'line-opacity': ['get', 'o'],
        },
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
        {
          // A pixel totem standing in the middle of every hotspot (teal or gold), bobbing.
          id: 'hs-totems',
          type: 'symbol',
          source: 'hs-c',
          layout: {
            'icon-image': ['case', ['get', 'special'], 'sp-totem-gold', 'sp-totem-teal'],
            'icon-anchor': 'bottom',
            'icon-size': [
              'interpolate', ['exponential', 2], ['zoom'],
              13, ['case', ['get', 'target'], 0.55, 0.45],
              15.2, ['case', ['get', 'target'], 1.25, 1],
              18, ['case', ['get', 'target'], 3.4, 2.8],
            ],
            'icon-pitch-alignment': 'viewport',
            'icon-rotation-alignment': 'viewport',
            'icon-allow-overlap': true,
            'icon-ignore-placement': true,
          },
          paint: { 'icon-translate': [0, 0], 'icon-translate-anchor': 'viewport' },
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
      addGuardian();
      scatter();
      setInterval(scatter, 1500); // re-check now and then as new tiles arrive
    });
    map.on('idle', scatter);
    map.on('moveend', keepTilted);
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
    map.on('render', placeLabels);
    setInterval(animateHotspots, 90);
    if (INIT.locked) {
      // Locked camera: the player can't drag, zoom, rotate or tilt the map (taps still work).
      ['dragPan', 'scrollZoom', 'boxZoom', 'dragRotate', 'keyboard', 'doubleClickZoom', 'touchZoomRotate', 'touchPitch'].forEach(
        function (h) {
          if (map[h]) map[h].disable();
        },
      );
      setupGestures();
    }
    requestAnimationFrame(cameraFrame);
    if (window.DG_PENDING) window.DG_PENDING.forEach(receive);
    window.DG_PENDING = null;
  }

  // ───────────────────────── land sprites, scattered by land type ─────────────────────────
  // Every spot is decided by a fixed world grid (cell coordinates + the area's id), so sprites
  // never jump when the map moves or tiles reload. Each land type has its own budget, and only
  // the sprites nearest the map centre are kept, so it stays smooth.
  var SPRITES = window.DG_SPRITES || [];
  var SMALL_PARK_M2 = 15000; // up to this size a park is one whole lawn
  var FOUNTAIN_M2 = 6000; // parks bigger than this get a fountain in the middle
  var MAX_SPRITES = 440;
  var BUDGET = { park: 200, farm: 200, wet: 110, nature: 70 };
  var RANGE = { park: 1000, farm: 650, wet: 650, nature: 650 }; // metres from the map centre
  var TREES = [['sp-tree', 34], ['sp-palm', 28], ['sp-ghaf', 14], ['sp-bush', 24]];
  var FURNITURE = [['sp-bench', 40], ['sp-lamp', 35], ['sp-flowers', 25]];
  var lastScatter = '';

  function hash3(a, b, c) {
    var h = (Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263) + Math.imul(c | 0, 1274126177)) | 0;
    h = Math.imul(h ^ (h >>> 13), 1103515245);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  }
  function pick(list, r) {
    var total = 0, i;
    for (i = 0; i < list.length; i++) total += list[i][1];
    var t = r * total;
    for (i = 0; i < list.length; i++) {
      t -= list[i][1];
      if (t < 0) return list[i][0];
    }
    return list[0][0];
  }
  var PARK_MIX = SPRITES.map(function (sp) {
    return [sp.id, sp.weight];
  });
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
  function insideAny(pt, pieces) {
    for (var i = 0; i < pieces.length; i++) {
      var b = pieces[i].box;
      if (pt[0] >= b[0] && pt[0] <= b[2] && pt[1] >= b[1] && pt[1] <= b[3] && inside(pt, pieces[i].rings)) return true;
    }
    return false;
  }

  function query(sourceLayer, filter) {
    if (window.DG_TEST_QUERY) return window.DG_TEST_QUERY(sourceLayer, filter); // desktop test page only
    return map.querySourceFeatures('omt', { sourceLayer: sourceLayer, filter: filter });
  }

  /**
   * Real size of an area: sample a 16 x 16 grid over all its pieces. (Adding up piece sizes
   * would count twice where tiles of two zoom levels both hold the same park.)
   */
  function areaOf(g, kx) {
    var b = [Infinity, Infinity, -Infinity, -Infinity];
    g.pieces.forEach(function (p) {
      b = [Math.min(b[0], p.box[0]), Math.min(b[1], p.box[1]), Math.max(b[2], p.box[2]), Math.max(b[3], p.box[3])];
    });
    var hit = 0, N = 16;
    for (var i = 0; i < N; i++) {
      for (var j = 0; j < N; j++) {
        if (insideAny([b[0] + ((i + 0.5) / N) * (b[2] - b[0]), b[1] + ((j + 0.5) / N) * (b[3] - b[1])], g.pieces)) hit++;
      }
    }
    return (hit / (N * N)) * (b[2] - b[0]) * kx * (b[3] - b[1]) * 111320;
  }

  /** Join the pieces of one area (split across map tiles) by id. */
  function groups(feats, kx) {
    var out = {}, list = [];
    feats.forEach(function (f, n) {
      var key = typeof f.id === 'number' ? 'i' + f.id : 'n' + n;
      var g = out[key];
      if (!g) {
        g = out[key] = { salt: typeof f.id === 'number' ? f.id % 1000003 : 0, pieces: [], area: 0, cls: f.properties.class };
        list.push(g);
      }
      var polys = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.type === 'MultiPolygon' ? f.geometry.coordinates : [];
      polys.forEach(function (rings) {
        var outer = rings[0], box = [Infinity, Infinity, -Infinity, -Infinity], a = 0, sx = 0, sy = 0;
        for (var i = 0; i < outer.length; i++) {
          var x = outer[i][0], y = outer[i][1], nx = outer[(i + 1) % outer.length];
          if (x < box[0]) box[0] = x;
          if (y < box[1]) box[1] = y;
          if (x > box[2]) box[2] = x;
          if (y > box[3]) box[3] = y;
          a += x * nx[1] - nx[0] * y;
          sx += x;
          sy += y;
        }
        a = Math.abs(a / 2) * kx * 111320;
        g.area += a;
        g.pieces.push({ rings: rings, box: box, area: a, mid: [sx / outer.length, sy / outer.length] });
      });
    });
    return list;
  }

  function scatter() {
    if (!map || !map.getSource('deco') || map.getZoom() < 14) return;
    var c = map.getCenter();
    var src = {
      park: query('landcover', LC.park).concat(query('park', PARK_CLASS), query('landuse', PARK_LANDUSE)),
      farm: query('landcover', LC.farm),
      wet: query('landcover', LC.wet),
      nature: query('landcover', LC.nature),
    };
    var count = src.park.length + src.farm.length + src.wet.length + src.nature.length;
    var key = count + ':' + Math.round(c.lng * 300) + ':' + Math.round(c.lat * 300);
    if (key === lastScatter) return;
    lastScatter = key;

    var kx = 111320 * Math.cos((c.lat * Math.PI) / 180);
    var kGrid = 111320 * Math.max(Math.cos((Math.round(c.lat) * Math.PI) / 180), 0.2); // fixed per degree: stable grid
    var lawns = [];
    var cand = { park: [], farm: [], wet: [], nature: [] };
    var used = {};

    function dist2(pt) {
      var dx = (pt[0] - c.lng) * kx, dy = (pt[1] - c.lat) * 111320;
      return dx * dx + dy * dy;
    }
    function add(type, pt, kind) {
      cand[type].push({ d: dist2(pt), kind: kind, pt: pt });
    }
    /** Visit the cells (size wM x hM metres) of a world grid that fall in range and in the piece. */
    function eachCell(piece, wM, hM, range, fn) {
      var dLng = wM / kGrid, dLat = hM / 111320;
      var rx = range / kx, ry = range / 111320, b = piece.box;
      var x0 = Math.max(b[0], c.lng - rx), x1 = Math.min(b[2], c.lng + rx);
      var y0 = Math.max(b[1], c.lat - ry), y1 = Math.min(b[3], c.lat + ry);
      if (x0 > x1 || y0 > y1) return;
      for (var gx = Math.floor(x0 / dLng); gx <= Math.floor(x1 / dLng); gx++) {
        for (var gy = Math.floor(y0 / dLat); gy <= Math.floor(y1 / dLat); gy++) fn(gx, gy, dLng, dLat);
      }
    }
    function blob(center, rM, salt) {
      var ring = [];
      for (var i = 0; i < 10; i++) {
        var a = (i / 10) * Math.PI * 2, r = rM * (0.75 + 0.4 * hash3(salt, i, 5));
        ring.push([center[0] + (Math.cos(a) * r) / kx, center[1] + (Math.sin(a) * r) / 111320]);
      }
      ring.push(ring[0]);
      return ring;
    }

    // Parks
    groups(src.park, kx).forEach(function (g) {
      g.area = areaOf(g, kx);
      var pitch = g.cls === 'pitch';
      var small = pitch || g.area < SMALL_PARK_M2;
      g.pieces.forEach(function (piece) {
        if (small) lawns.push({ type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: piece.rings } });
        if (pitch) return; // sports pitches stay clear
        if (small) {
          eachCell(piece, 11, 11, RANGE.park, function (gx, gy, dLng, dLat) {
            if (used['p' + gx + ',' + gy] || hash3(gx, gy, 1) > 0.28) return;
            var pt = [(gx + 0.15 + 0.7 * hash3(gx, gy, 7)) * dLng, (gy + 0.15 + 0.7 * hash3(gx, gy, 13)) * dLat];
            if (!inside(pt, piece.rings)) return;
            used['p' + gx + ',' + gy] = 1;
            add('park', pt, pick(PARK_MIX, hash3(gx, gy, 29 + (g.salt % 7))));
          });
          return;
        }
        // Big park: lawn patches with a tree cluster on each, paths between, a few benches & lamps.
        eachCell(piece, 34, 34, RANGE.park, function (gx, gy, dLng, dLat) {
          if (used['c' + gx + ',' + gy] || hash3(gx, gy, g.salt + 3) > 0.5) return;
          var center = [(gx + 0.25 + 0.5 * hash3(gx, gy, 41)) * dLng, (gy + 0.25 + 0.5 * hash3(gx, gy, 43)) * dLat];
          var r = 11 + 7 * hash3(gx, gy, 47), ring = null;
          for (var tries = 0; tries < 2 && !ring; tries++, r *= 0.65) {
            var test = blob(center, r, gx * 31 + gy);
            if (test.every(function (p) { return inside(p, piece.rings); })) ring = test;
          }
          if (!ring) return;
          used['c' + gx + ',' + gy] = 1;
          lawns.push({ type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [ring] } });
          var step = 6 / 111320;
          for (var ix = -3; ix <= 3; ix++) {
            for (var iy = -3; iy <= 3; iy++) {
              var pt = [center[0] + (ix * 6) / kx + (hash3(gx * 7 + ix, gy * 7 + iy, 51) - 0.5) * 3 / kx, center[1] + iy * step];
              var dx = (pt[0] - center[0]) * kx, dy = (pt[1] - center[1]) * 111320;
              if (dx * dx + dy * dy > r * r * 0.6 || hash3(gx * 7 + ix, gy * 7 + iy, 53) > 0.55) continue;
              add('park', pt, pick(TREES, hash3(gx * 7 + ix, gy * 7 + iy, 57)));
            }
          }
        });
        eachCell(piece, 15, 15, RANGE.park, function (gx, gy, dLng, dLat) {
          if (hash3(gx, gy, 61) > 0.07) return;
          var pt = [(gx + 0.5) * dLng, (gy + 0.5) * dLat];
          if (inside(pt, piece.rings)) add('park', pt, pick(FURNITURE, hash3(gx, gy, 67)));
        });
      });
      if (!pitch && g.area > FOUNTAIN_M2) {
        var big = g.pieces.reduce(function (a, b) {
          return b.area > a.area ? b : a;
        });
        if (inside(big.mid, big.rings) && dist2(big.mid) < RANGE.park * RANGE.park) {
          var fc = big.mid;
          cand.park = cand.park.filter(function (s) {
            var dx = (s.pt[0] - fc[0]) * kx, dy = (s.pt[1] - fc[1]) * 111320;
            return dx * dx + dy * dy > 100;
          });
          cand.park.push({ d: 0, kind: 'sp-fountain', pt: fc }); // always kept
          lawns.push({ type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [blob(fc, 8, 99)] } });
        }
      }
    });

    // Farms: neat rows of date palms (8 m apart in a row, rows 10 m apart). When there are more
    // than the budget, keep every 2nd or 4th row and column instead of a crowded circle: still
    // neat rows, and the kept palms are always a subset, so nothing moves.
    var farmPts = [];
    groups(src.farm, kx).forEach(function (g) {
      g.pieces.forEach(function (piece) {
        eachCell(piece, 8, 10, RANGE.farm, function (gx, gy, dLng, dLat) {
          if (used['f' + gx + ',' + gy]) return;
          var pt = [(gx + 0.5) * dLng, (gy + 0.5) * dLat];
          if (!inside(pt, piece.rings)) return;
          used['f' + gx + ',' + gy] = 1;
          farmPts.push({ gx: gx, gy: gy, pt: pt });
        });
      });
    });
    var every = 1;
    while (every < 8 && farmPts.length / (every * every) > BUDGET.farm * 1.6) every *= 2;
    farmPts.forEach(function (f) {
      if (f.gx % every === 0 && f.gy % every === 0) add('farm', f.pt, 'sp-palm');
    });

    // Wetland: clusters of mangrove bushes on the mud.
    groups(src.wet, kx).forEach(function (g) {
      g.pieces.forEach(function (piece) {
        eachCell(piece, 28, 28, RANGE.wet, function (gx, gy, dLng, dLat) {
          if (used['w' + gx + ',' + gy] || hash3(gx, gy, 71) > 0.6) return;
          used['w' + gx + ',' + gy] = 1;
          var center = [(gx + 0.25 + 0.5 * hash3(gx, gy, 73)) * dLng, (gy + 0.25 + 0.5 * hash3(gx, gy, 79)) * dLat];
          var r = 6 + 5 * hash3(gx, gy, 83);
          for (var ix = -2; ix <= 2; ix++) {
            for (var iy = -2; iy <= 2; iy++) {
              if (ix * ix + iy * iy > 5 || hash3(gx * 5 + ix, gy * 5 + iy, 89) > 0.7) continue;
              var pt = [center[0] + (ix * r * 0.45) / kx, center[1] + (iy * r * 0.45) / 111320];
              if (inside(pt, piece.rings)) add('wet', pt, 'sp-mangrove');
            }
          }
        });
      });
    });

    // Wood, scrub and other natural ground: open desert with scattered ghaf trees and shrubs.
    groups(src.nature, kx).forEach(function (g) {
      g.pieces.forEach(function (piece) {
        eachCell(piece, 22, 22, RANGE.nature, function (gx, gy, dLng, dLat) {
          if (used['n' + gx + ',' + gy] || hash3(gx, gy, 97) > 0.3) return;
          var pt = [(gx + 0.15 + 0.7 * hash3(gx, gy, 101)) * dLng, (gy + 0.15 + 0.7 * hash3(gx, gy, 103)) * dLat];
          if (!inside(pt, piece.rings)) return;
          used['n' + gx + ',' + gy] = 1;
          add('nature', pt, hash3(gx, gy, 107) < 0.35 ? 'sp-ghaf' : 'sp-shrub');
        });
      });
    });

    // Keep the nearest sprites of each kind, then the nearest overall.
    var out = [];
    Object.keys(cand).forEach(function (type) {
      cand[type].sort(function (a, b) {
        return a.d - b.d;
      });
      out = out.concat(cand[type].slice(0, BUDGET[type]));
    });
    out.sort(function (a, b) {
      return a.d - b.d;
    });
    map.getSource('deco').setData({
      type: 'FeatureCollection',
      features: out.slice(0, MAX_SPRITES).map(function (s) {
        return { type: 'Feature', properties: { kind: s.kind }, geometry: { type: 'Point', coordinates: s.pt } };
      }),
    });
    map.getSource('lawns').setData({ type: 'FeatureCollection', features: lawns });
  }

  // Keep buildings 3D: when zoomed in close, never look straight down (that makes buildings
  // look like flat squares). Far out (overview) a flat view is fine.
  var MIN_PITCH_ZOOM = 15;
  var CLOSE_PITCH = 50;
  function closePitch(zoom, pitch) {
    return zoom >= MIN_PITCH_ZOOM ? Math.max(pitch || 0, CLOSE_PITCH) : pitch;
  }
  function keepTilted() {
    if (map.isMoving()) return;
    if (map.getZoom() >= MIN_PITCH_ZOOM && map.getPitch() < CLOSE_PITCH - 5) map.easeTo({ pitch: CLOSE_PITCH, duration: 450 });
  }

  // ───────────────────────── hotspots, drawn inside the pixel map ─────────────────────────
  // Ring + soft glow on the ground and a bobbing totem in the middle are map layers, so they get
  // the same chunky pixels. Name labels stay sharp page elements, shown only when they fit.
  var zones = [];
  var selectedId = null;
  var targetId = null;
  var playerAt = null;
  var rules = { nearM: 4000, box: { w: 168, h: 46 }, playerBox: { w: 80, h: 110 } };
  var labels = {}; // zone id -> { el, marker }
  var LABEL_LIFT = 56; // css px between the hotspot centre and the label's bottom (totem height)

  function circleRing(z, r) {
    var pts = [];
    var kx = 111320 * Math.cos((z.lat * Math.PI) / 180);
    for (var i = 0; i <= 72; i++) {
      var a = (i / 72) * Math.PI * 2;
      pts.push([z.lng + (r * Math.sin(a)) / kx, z.lat + (r * Math.cos(a)) / 111320]);
    }
    return pts;
  }

  function hotspotGeo() {
    var f = [], c = [];
    zones.forEach(function (z) {
      var props = { special: !!z.is_special, target: z.id === targetId };
      f.push({ type: 'Feature', properties: Object.assign({ part: 'fill' }, props), geometry: { type: 'Polygon', coordinates: [circleRing(z, z.radius_m)] } });
      // Glow: bands just inside the ring, fading inwards (dithered by the pixels).
      [[10, 0.55], [22, 0.32], [36, 0.16]].forEach(function (g) {
        if (z.radius_m - g[0] < 20) return;
        f.push({
          type: 'Feature',
          properties: Object.assign({ part: 'glow', o: g[1] }, props),
          geometry: { type: 'LineString', coordinates: circleRing(z, z.radius_m - g[0]) },
        });
      });
      f.push({ type: 'Feature', properties: Object.assign({ part: 'ring' }, props), geometry: { type: 'LineString', coordinates: circleRing(z, z.radius_m) } });
      c.push({ type: 'Feature', properties: props, geometry: { type: 'Point', coordinates: [z.lng, z.lat] } });
    });
    map.getSource('hs').setData({ type: 'FeatureCollection', features: f });
    map.getSource('hs-c').setData({ type: 'FeatureCollection', features: c });
  }

  // A newly chosen target's ring pulses out once (a ring growing and fading, in chunky pixels).
  var BURST_MS = 1100;
  var burst = null;
  var burstShown = false;
  function updateBurst() {
    var src = map && map.getSource('hs-burst');
    if (!src) return;
    var z = burst && zones.find(function (x) {
      return x.id === burst.id;
    });
    var k = burst ? (Date.now() - burst.start) / BURST_MS : 1;
    if (!z || k >= 1) {
      burst = null;
      if (burstShown) src.setData({ type: 'FeatureCollection', features: [] });
      burstShown = false;
      return;
    }
    var e = 1 - Math.pow(1 - k, 3);
    src.setData({
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          properties: { special: !!z.is_special, o: 1 - k },
          geometry: { type: 'LineString', coordinates: circleRing(z, z.radius_m * (1 + 0.45 * e)) },
        },
      ],
    });
    burstShown = true;
  }

  // Totems bob gently; the target's glow pulses brighter.
  var pulseStart = Date.now();
  function animateHotspots() {
    if (!map || !map.getLayer('hs-totems') || zones.length === 0) return;
    var t = (Date.now() - pulseStart) / 1000;
    map.setPaintProperty('hs-totems', 'icon-translate', [0, -Math.round(2 + 2 * Math.sin(t * 2.4))]);
    if (!targetId) return;
    var p = 0.5 + 0.5 * Math.sin(t * 3.2);
    map.setPaintProperty('hs-fill', 'fill-opacity', ['case', ['get', 'target'], 0.16 + 0.16 * p, 0.14]);
    map.setPaintProperty('hs-glow', 'line-opacity', ['*', ['get', 'o'], ['case', ['get', 'target'], 1 + 0.8 * p, 1]]);
  }

  function distM(a, b) {
    var kx = 111320 * Math.cos((a[1] * Math.PI) / 180);
    var dx = (a[0] - b[0]) * kx, dy = (a[1] - b[1]) * 111320;
    return Math.sqrt(dx * dx + dy * dy);
  }

  // Full label cards only for nearby hotspots: nearest first (target first of all), never
  // overlapping each other or the guardian.
  var lastLabels = 0;
  function placeLabels() {
    if (!map || Date.now() - lastLabels < 150) return;
    lastLabels = Date.now();
    var W = map.getContainer().clientWidth, H = map.getContainer().clientHeight;
    var pp = playerAt ? map.project(playerAt) : null;
    var guard = pp ? { x: pp.x - rules.playerBox.w / 2, y: pp.y - rules.playerBox.h, w: rules.playerBox.w, h: rules.playerBox.h } : null;
    var items = zones
      .map(function (z) {
        var p = map.project([z.lng, z.lat]);
        return { z: z, x: p.x, y: p.y - LABEL_LIFT - rules.box.h / 2, d: playerAt ? distM(playerAt, [z.lng, z.lat]) : 0, t: z.id === targetId };
      })
      .sort(function (a, b) {
        return Number(b.t) - Number(a.t) || a.d - b.d;
      });
    var placed = [];
    function hit(a, b) {
      return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
    }
    items.forEach(function (it) {
      var box = { x: it.x - rules.box.w / 2, y: it.y - rules.box.h / 2, w: rules.box.w, h: rules.box.h };
      var show =
        (it.d <= rules.nearM || it.t) &&
        box.x + box.w > 0 && box.y + box.h > 0 && box.x < W && box.y < H &&
        !(guard && hit(box, guard)) &&
        !placed.some(function (p) {
          return hit(p, box);
        });
      if (show) placed.push(box);
      var l = labels[it.z.id];
      if (l) l.el.style.display = show ? '' : 'none';
    });
  }

  // ───────────────────────── markers (sharp page elements) ─────────────────────────
  var markers = [];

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
    zones = m.zones || [];
    selectedId = m.selectedId || null;
    var newTarget = m.targetId || null;
    if (newTarget && newTarget !== targetId && !m.reduceMotion) burst = { id: newTarget, start: Date.now() };
    targetId = newTarget;
    if (m.rules) rules = m.rules;
    markers.forEach(function (mk) {
      mk.remove();
    });
    markers = [];
    labels = {};
    zones.forEach(function (z) {
      var el = document.createElement('div');
      el.className =
        'dg-label ' + (z.is_special ? 'dg-label-special' : 'dg-label-personal') + (z.id === targetId ? ' dg-label-target' : '');
      el.dir = 'auto';
      el.style.display = 'none';
      el.innerHTML = '<b>' + (z.is_special ? '★ ' : '') + esc(z.title) + '</b><span>' + esc(z.sub) + '</span>';
      tap(el, { type: 'zone', id: z.id });
      var mk = new maplibregl.Marker({ element: el, anchor: 'bottom', offset: [0, -LABEL_LIFT] }).setLngLat([z.lng, z.lat]).addTo(map);
      markers.push(mk);
      labels[z.id] = { el: el, marker: mk };
    });
    (m.reports || []).forEach(function (r) {
      var el = document.createElement('div');
      el.className = 'dg-flag' + (r.id === selectedId ? ' dg-selected' : '');
      el.innerHTML = INIT.flagSvg || '';
      tap(el, { type: 'report', id: r.id });
      markers.push(new maplibregl.Marker({ element: el, anchor: 'bottom' }).setLngLat([r.lng, r.lat]).addTo(map));
    });
    if (map.getSource('hs')) hotspotGeo();
    lastLabels = 0;
    placeLabels();
  }


  // ───────────────────────── game camera: follow + finger orbit + small pinch zoom ─────────────────────────
  // The page owns the camera's bearing and zoom (so turning it with a finger has no delay) and
  // smoothly follows the player's position sent by the app. It reports the bearing back.
  var BASE_ZOOM = INIT.zoom || 16.2;
  var ZOOM_RANGE = INIT.zoomRange || 0.5;
  var DEG_PER_PX = INIT.degPerPoint || 0.35;
  var cam = { center: null, bearing: INIT.bearing || 0, zoom: BASE_ZOOM, padTop: 0 };
  var goal = { center: null, bearing: cam.bearing, zoom: cam.zoom };
  var fingers = {}; // pointerId -> {x, y}
  var pinchDist = 0;
  var turning = false;
  var lastReported = null;
  var tween = null; // a timed glide of the bearing: { from, to, start, dur }
  function easeInOut(p) {
    return p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
  }

  function norm(d) {
    return ((d % 360) + 360) % 360;
  }
  function diff(a, b) {
    return ((a - b + 540) % 360) - 180;
  }

  function reportBearing() {
    if (lastReported != null && Math.abs(diff(cam.bearing, lastReported)) < 0.7) return;
    lastReported = cam.bearing;
    post({ type: 'bearing', deg: cam.bearing });
  }

  // ───────────────────────── the 3D guardian ─────────────────────────
  // GPS fixes go through the mover (smooth walking, no drift); the camera follows where he is drawn.
  // If the 3D layer can't draw, the app keeps showing its 2D sprite in the middle of the screen.
  var mover = new window.DGAvatar.Mover();
  var guardian3d = false;
  var frameNo = 0;
  var lastFrameT = 0;
  function addGuardian() {
    if (!window.DG_AVATAR_TEX || INIT.avatar3d === false) return;
    try {
      map.addLayer(
        window.DGAvatar.layer({
          mover: mover,
          texture: window.DG_AVATAR_TEX,
          uv: window.DG_AVATAR_UV,
          heightPx: INIT.avatarPx || 64,
          onResult: function (ok, why) {
            guardian3d = ok;
            post({ type: 'avatar', ok: ok, message: why });
            if (!ok && map.getLayer('dg-guardian')) map.removeLayer('dg-guardian');
          },
        }),
      );
    } catch (e) {
      post({ type: 'avatar', ok: false, message: String(e && e.message) });
    }
  }

  function cameraFrame() {
    requestAnimationFrame(cameraFrame);
    var nowT = performance.now();
    var dt = lastFrameT ? Math.min(0.1, (nowT - lastFrameT) / 1000) : 0;
    lastFrameT = nowT;
    var at = mover.step(dt);
    if (at) {
      goal.center = at;
      playerAt = at;
    }
    if (!map || !goal.center) return;
    // He keeps animating while the camera is still: redraw ~30 times a second while walking,
    // ~12 while standing (enough for breathing, and kind to phone batteries).
    frameNo++;
    if (guardian3d && frameNo % (mover.walk > 0.02 ? 2 : 5) === 0) map.triggerRepaint();
    if (!cam.center) cam.center = goal.center.slice();
    var k = 0.12; // follow smoothing per frame
    var moved = false;
    var dx = goal.center[0] - cam.center[0], dy = goal.center[1] - cam.center[1];
    if (Math.abs(dx) > 1e-8 || Math.abs(dy) > 1e-8) {
      cam.center = [cam.center[0] + dx * k, cam.center[1] + dy * k];
      moved = true;
    }
    if (tween) {
      var tp = Math.min(1, (Date.now() - tween.start) / tween.dur);
      goal.bearing = norm(tween.from + (tween.to - tween.from) * easeInOut(tp));
      cam.bearing = goal.bearing;
      moved = true;
      if (tp >= 1) tween = null;
    }
    updateBurst();
    var db = diff(goal.bearing, cam.bearing);
    if (Math.abs(db) > 0.05) {
      cam.bearing = norm(cam.bearing + (turning ? db : db * 0.2));
      moved = true;
    }
    var dz = goal.zoom - cam.zoom;
    if (Math.abs(dz) > 0.002) {
      cam.zoom += turning ? dz : dz * 0.2;
      moved = true;
    }
    if (!moved) return;
    map.jumpTo({
      center: cam.center,
      bearing: cam.bearing,
      zoom: cam.zoom,
      pitch: INIT.pitch || 55,
      padding: { top: cam.padTop, bottom: 0, left: 0, right: 0 },
    });
    reportBearing();
  }

  function playerPoint() {
    return playerAt ? map.project(playerAt) : { x: map.getContainer().clientWidth / 2, y: map.getContainer().clientHeight / 2 };
  }

  function setupGestures() {
    var el = map.getCanvasContainer();
    el.style.touchAction = 'none';
    function pts() {
      return Object.keys(fingers).map(function (k) {
        return fingers[k];
      });
    }
    el.addEventListener('pointerdown', function (e) {
      fingers[e.pointerId] = { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY };
      var p = pts();
      if (p.length === 2) pinchDist = Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y);
    });
    el.addEventListener('pointermove', function (e) {
      var f = fingers[e.pointerId];
      if (!f) return;
      var prev = { x: f.x, y: f.y };
      f.x = e.clientX;
      f.y = e.clientY;
      var p = pts();
      if (p.length === 1) {
        if (!turning && Math.hypot(f.x - f.sx, f.y - f.sy) < 8) return; // still a tap
        turning = true;
        tween = null;
        var c = playerPoint();
        var r = Math.hypot(f.x - c.x, f.y - c.y);
        var d;
        if (r < 60) d = -(f.x - prev.x) * DEG_PER_PX;
        else d = -diff((Math.atan2(f.y - c.y, f.x - c.x) * 180) / Math.PI, (Math.atan2(prev.y - c.y, prev.x - c.x) * 180) / Math.PI);
        goal.bearing = norm(goal.bearing + d);
      } else if (p.length === 2) {
        turning = true;
        var dist = Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y);
        if (pinchDist > 0 && dist > 0) {
          var z = goal.zoom + Math.log2(dist / pinchDist);
          goal.zoom = Math.max(BASE_ZOOM - ZOOM_RANGE, Math.min(BASE_ZOOM + ZOOM_RANGE, z));
        }
        pinchDist = dist;
      }
      e.preventDefault();
    });
    function up(e) {
      delete fingers[e.pointerId];
      var p = pts();
      if (p.length < 2) pinchDist = 0;
      if (p.length === 0) setTimeout(function () {
        turning = false;
      }, 0);
    }
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    // Desktop test page: mouse wheel zooms within the same small range.
    el.addEventListener(
      'wheel',
      function (e) {
        e.preventDefault();
        goal.zoom = Math.max(BASE_ZOOM - ZOOM_RANGE, Math.min(BASE_ZOOM + ZOOM_RANGE, goal.zoom - e.deltaY * 0.002));
      },
      { passive: false },
    );
    // A drag must not count as a tap on the map or a label.
    el.addEventListener(
      'click',
      function (e) {
        if (turning) e.stopPropagation();
      },
      true,
    );
  }

  // ───────────────────────── messages from the app ─────────────────────────
  function receive(m) {
    if (!map) {
      (window.DG_PENDING = window.DG_PENDING || []).push(m);
      return;
    }
    if (m.type === 'follow') {
      mover.fix(m.center, m.speed);
      cam.padTop = m.padTop || 0;
    } else if (m.type === 'simulate') {
      mover.simulate(!!m.on);
    } else if (m.type === 'turn') {
      if (!m.duration) {
        tween = null;
        goal.bearing = norm(m.bearing);
        cam.bearing = goal.bearing;
      } else {
        tween = { from: cam.bearing, to: cam.bearing + diff(m.bearing, cam.bearing), start: Date.now(), dur: m.duration };
      }
    } else if (m.type === 'reset') {
      goal.bearing = INIT.bearing || 0;
      goal.zoom = BASE_ZOOM;
    } else if (m.type === 'data') {
      setData(m);
    }
  }
  window.DG = {
    receive: receive,
    getMover: function () {
      return mover;
    },
    getMap: function () {
      return map;
    },
  };
})();
