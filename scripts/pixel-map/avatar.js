// The 3D guardian on the pixel map: a small low-poly chibi Emirati man (white kandoora, white
// ghutra, black agal, brown sandals) built here from boxes and prisms, textured with the pixel
// sheet from textures.mjs, and drawn inside MapLibre as a 3D custom layer. Because he is drawn
// into the map's own low-resolution canvas he gets the same chunky pixels as the buildings, and
// the map's depth buffer hides him correctly behind buildings.
//
// Also here: the "mover", which turns jumpy GPS fixes (every 1-2 s) into smooth walking, works out
// which way he faces from consecutive fixes (never the compass) and ignores GPS drift.
// Exposes window.DGAvatar = { Mover, layer }.
(function () {
  'use strict';

  // ───────────────────────── tiny 4×4 matrix helpers (column-major, like WebGL) ─────────────────────────
  function ident() {
    return [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
  }
  function mul(a, b) {
    var o = new Array(16);
    for (var c = 0; c < 4; c++) {
      for (var r = 0; r < 4; r++) {
        var s = 0;
        for (var k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k];
        o[c * 4 + r] = s;
      }
    }
    return o;
  }
  function chain() {
    var m = arguments[0];
    for (var i = 1; i < arguments.length; i++) m = mul(m, arguments[i]);
    return m;
  }
  function trans(x, y, z) {
    var m = ident();
    m[12] = x;
    m[13] = y;
    m[14] = z;
    return m;
  }
  function scl(x, y, z) {
    var m = ident();
    m[0] = x;
    m[5] = y;
    m[10] = z;
    return m;
  }
  function rotX(a) {
    var c = Math.cos(a), s = Math.sin(a);
    return [1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1];
  }
  function rotY(a) {
    var c = Math.cos(a), s = Math.sin(a);
    return [c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1];
  }
  function rotZ(a) {
    var c = Math.cos(a), s = Math.sin(a);
    return [c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
  }
  /** Rotation m around the point (x, y, z). */
  function about(x, y, z, m) {
    return chain(trans(x, y, z), m, trans(-x, -y, -z));
  }

  // ───────────────────────── the model ─────────────────────────
  // Model units: about 1.03 tall, x = his right, y = forward (the way he faces), z = up.
  // Every vertex belongs to one "bone" (a body part that moves as one piece).
  var BONE = { ground: 0, torso: 1, skirt: 2, head: 3, armL: 4, armR: 5, footL: 6, footR: 7 };
  var BONES = 8;
  var MODEL_H = 1.03;

  function buildModel(UV) {
    var v = [];
    var SHEET = 64;
    function uvOf(region) {
      var e = 0.02; // stay inside the region so neighbouring colours never bleed in
      return [(region[0] + e) / SHEET, (region[1] + e) / SHEET, (region[0] + region[2] - e) / SHEET, (region[1] + region[3] - e) / SHEET];
    }
    function vert(p, n, u, vv, bone) {
      v.push(p[0], p[1], p[2], n[0], n[1], n[2], u, vv, bone);
    }
    // One flat quad: corners top-left, top-right, bottom-right, bottom-left as seen from outside.
    function quad(tl, tr, br, bl, n, region, bone, u0f, u1f) {
      var r = uvOf(region);
      var u0 = r[0] + (r[2] - r[0]) * (u0f || 0), u1 = r[0] + (r[2] - r[0]) * (u1f == null ? 1 : u1f);
      vert(tl, n, u0, r[1], bone);
      vert(bl, n, u0, r[3], bone);
      vert(br, n, u1, r[3], bone);
      vert(tl, n, u0, r[1], bone);
      vert(br, n, u1, r[3], bone);
      vert(tr, n, u1, r[1], bone);
    }
    // A box; `skin` gives each side's texture region (front, back, right, left, top, bottom).
    function box(x0, y0, z0, x1, y1, z1, bone, s) {
      quad([x1, y1, z1], [x0, y1, z1], [x0, y1, z0], [x1, y1, z0], [0, 1, 0], s.front || s.all, bone);
      quad([x0, y0, z1], [x1, y0, z1], [x1, y0, z0], [x0, y0, z0], [0, -1, 0], s.back || s.all, bone);
      quad([x1, y0, z1], [x1, y1, z1], [x1, y1, z0], [x1, y0, z0], [1, 0, 0], s.right || s.side || s.all, bone);
      quad([x0, y1, z1], [x0, y0, z1], [x0, y0, z0], [x0, y1, z0], [-1, 0, 0], s.left || s.side || s.all, bone);
      quad([x0, y1, z1], [x1, y1, z1], [x1, y0, z1], [x0, y0, z1], [0, 0, 1], s.top || s.all, bone);
      quad([x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [0, 0, -1], s.bottom || s.all, bone);
    }
    // A tapered n-sided prism round the z axis (the kandoora), `depth` squashes it front-to-back.
    function prism(n, z0, r0, z1, r1, depth, bone, region, capTop, capBottom) {
      var rr = uvOf(region);
      for (var i = 0; i < n; i++) {
        var a0 = (i / n) * Math.PI * 2, a1 = ((i + 1) / n) * Math.PI * 2;
        var b0 = [Math.sin(a0) * r0, Math.cos(a0) * r0 * depth, z0], b1 = [Math.sin(a1) * r0, Math.cos(a1) * r0 * depth, z0];
        var t0 = [Math.sin(a0) * r1, Math.cos(a0) * r1 * depth, z1], t1 = [Math.sin(a1) * r1, Math.cos(a1) * r1 * depth, z1];
        var am = (a0 + a1) / 2;
        var nn = [Math.sin(am), Math.cos(am) / depth, (r0 - r1) / (z1 - z0)];
        var l = Math.hypot(nn[0], nn[1], nn[2]);
        nn = [nn[0] / l, nn[1] / l, nn[2] / l];
        quad(t1, t0, b0, b1, nn, region, bone, ((i * 2) % n) / n, (((i * 2) % n) + 2) / n);
        var cu = (rr[0] + rr[2]) / 2, cv = (rr[1] + rr[3]) / 2;
        if (capTop) {
          vert([0, 0, z1], [0, 0, 1], cu, cv, bone);
          vert(t0, [0, 0, 1], rr[0], rr[1], bone);
          vert(t1, [0, 0, 1], rr[2], rr[1], bone);
        }
        if (capBottom) {
          vert([0, 0, z0], [0, 0, -1], cu, cv, bone);
          vert(b1, [0, 0, -1], rr[0], rr[3], bone);
          vert(b0, [0, 0, -1], rr[2], rr[3], bone);
        }
      }
    }

    var K = UV.kandoora, G = UV.ghutra, A = UV.agal, S = UV.skin, SA = UV.sandal, F = UV.face, SL = UV.sleeve, H = UV.hair;
    // Sandals (feet) — each its own bone so they can step.
    box(0.035, -0.07, 0, 0.145, 0.13, 0.045, BONE.footR, { all: SA, top: SA });
    box(-0.145, -0.07, 0, -0.035, 0.13, 0.045, BONE.footL, { all: SA, top: SA });
    // Kandoora: a flared skirt that sways at the hem, and the upper body.
    prism(16, 0.03, 0.235, 0.32, 0.2, 0.86, BONE.skirt, K, false, true);
    prism(16, 0.32, 0.2, 0.6, 0.18, 0.86, BONE.torso, K, true, false);
    // Arms: sleeves with the hand at the bottom, pivoting at the shoulder.
    box(0.17, -0.05, 0.3, 0.26, 0.05, 0.585, BONE.armR, { side: SL, front: SL, back: SL, top: K, bottom: S });
    box(-0.26, -0.05, 0.3, -0.17, 0.05, 0.585, BONE.armL, { side: SL, front: SL, back: SL, top: K, bottom: S });
    // Big chibi head with the face on the front.
    box(-0.2, -0.18, 0.6, 0.2, 0.18, 0.98, BONE.head, { all: S, front: F, top: H });
    // Ghutra: cap on top, side panels draping to the shoulders, a flap down the back.
    box(-0.225, -0.205, 0.905, 0.225, 0.2, 1.03, BONE.head, { all: G });
    box(0.2, -0.205, 0.54, 0.235, 0.17, 0.92, BONE.head, { all: G });
    box(-0.235, -0.205, 0.54, -0.2, 0.17, 0.92, BONE.head, { all: G });
    box(-0.235, -0.245, 0.46, 0.235, -0.18, 0.93, BONE.head, { all: G });
    // Agal: the black double cord round the ghutra.
    box(-0.237, -0.218, 0.955, 0.237, 0.212, 0.99, BONE.head, { all: A });
    box(-0.2, -0.19, 1.03, 0.2, 0.17, 1.045, BONE.head, { all: A, top: G });

    // A soft round shadow on the ground under him.
    var sh = [];
    for (var i = 0; i < 14; i++) {
      var a0 = (i / 14) * Math.PI * 2, a1 = ((i + 1) / 14) * Math.PI * 2;
      [[0, 0], [Math.sin(a0) * 0.3, Math.cos(a0) * 0.24], [Math.sin(a1) * 0.3, Math.cos(a1) * 0.24]].forEach(function (p) {
        sh.push(p[0], p[1], 0.004, 0, 0, 1, 0, 0, BONE.ground);
      });
    }
    return { body: new Float32Array(v), shadow: new Float32Array(sh) };
  }

  // ───────────────────────── animation: idle ⇄ walking ─────────────────────────
  /** Bone matrices for time t (s), walk blend w (0 idle … 1 walking), walk phase ph, facing (deg). */
  function poseBones(t, w, ph, facing) {
    var iw = 1 - w;
    var breathe = 0.012 * Math.sin(t * 2.1);
    var bob = iw * 0.006 * Math.sin(t * 2.1) + w * 0.035 * Math.abs(Math.sin(ph));
    var lean = w * 0.09;
    var swing = w * 0.65 * Math.sin(ph) + iw * 0.05 * Math.sin(t * 2.1);
    // Idle: now and then he glances left and right.
    var look = iw * 0.35 * Math.sin(t * 0.55) * Math.max(0, Math.sin(t * 0.21) * 1.6 - 0.3);
    var tilt = w * 0.05 * Math.sin(ph * 2);
    var hemX = w * 0.07 * Math.sin(ph * 2 + 1), hemY = w * 0.06 * Math.sin(ph);

    var yaw = rotZ((-facing * Math.PI) / 180);
    var root = chain(yaw, trans(0, 0, bob), about(0, 0, 0.05, rotX(-lean)));
    var b = [];
    b[BONE.ground] = ident();
    b[BONE.torso] = chain(root, trans(0, 0, 0.32), scl(1, 1, 1 + breathe), trans(0, 0, -0.32));
    b[BONE.skirt] = chain(root, about(0, 0, 0.32, chain(rotX(hemX), rotY(hemY))));
    b[BONE.head] = chain(root, trans(0, 0, breathe * 0.28), about(0, 0, 0.6, chain(rotZ(look), rotY(tilt))));
    b[BONE.armR] = chain(root, about(0.215, 0, 0.56, chain(rotX(-swing), rotY(-0.06 - iw * 0.02))));
    b[BONE.armL] = chain(root, about(-0.215, 0, 0.56, chain(rotX(swing), rotY(0.06 + iw * 0.02))));
    // Feet stay on the ground (not on the bobbing body): one steps forward while the other goes back.
    var step = 0.1 * w * Math.sin(ph);
    b[BONE.footR] = chain(yaw, trans(0, step, w * 0.05 * Math.max(0, Math.cos(ph))));
    b[BONE.footL] = chain(yaw, trans(0, -step, w * 0.05 * Math.max(0, -Math.cos(ph))));
    var out = new Float32Array(BONES * 16);
    for (var i = 0; i < BONES; i++) out.set(b[i], i * 16);
    return out;
  }

  // ───────────────────────── the mover: GPS fixes → smooth walking ─────────────────────────
  var M_PER_DEG = 111320;
  function distM(a, b) {
    var kx = M_PER_DEG * Math.cos((a[1] * Math.PI) / 180);
    var dx = (a[0] - b[0]) * kx, dy = (a[1] - b[1]) * M_PER_DEG;
    return Math.sqrt(dx * dx + dy * dy);
  }
  function bearingDeg(a, b) {
    var dx = (b[0] - a[0]) * Math.cos((a[1] * Math.PI) / 180), dy = b[1] - a[1];
    return ((Math.atan2(dx, dy) * 180) / Math.PI + 360) % 360;
  }
  function angDiff(a, b) {
    return ((a - b + 540) % 360) - 180;
  }

  var JITTER_M = 4; // a fix closer than this to the last one is GPS drift (unless the phone says we move)
  var MOVING_MS = 0.5; // the phone's speed above which even small steps count as walking
  var TELEPORT_M = 80; // further than this: jump there (first fix, demo place, GPS was lost)
  var SIM_R = 9; // "Simulate walking": circle radius (m) and speed (m/s)
  var SIM_V = 1.1;

  function Mover() {
    this.pos = null; // where he is drawn now [lng, lat]
    this.target = null; // where he is walking to
    this.anchor = null; // the last fix we accepted
    this.anchorT = 0;
    this.real = null; // the last real GPS fix (kept while simulating)
    this.speed = 0; // m/s between the last two accepted fixes
    this.cur = 0; // m/s he is moving at right now
    this.facing = 0; // degrees, 0 = north (smoothed)
    this.heading = 0; // degrees, the way he should face
    this.walk = 0; // 0 idle … 1 walking (blended smoothly)
    this.phase = 0;
    this.lastMove = 0;
    this.sim = null;
  }
  Mover.prototype.fix = function (ll, gpsSpeed, fromSim) {
    if (!ll) return;
    if (!fromSim) {
      this.real = ll;
      if (this.sim) return; // simulating: ignore the real GPS until the toggle is off
    }
    var now = Date.now();
    if (!this.pos || distM(this.pos, ll) > TELEPORT_M) {
      this.pos = ll.slice();
      this.target = ll.slice();
      this.anchor = ll.slice();
      this.anchorT = now;
      return;
    }
    var d = distM(this.anchor, ll);
    var moving = gpsSpeed != null && gpsSpeed > MOVING_MS;
    if (d < (moving ? 1 : JITTER_M)) return; // standing still: GPS drift, stay idle
    var dt = Math.max(0.5, (now - this.anchorT) / 1000);
    this.heading = bearingDeg(this.anchor, ll);
    this.speed = Math.min(6, Math.max(0.6, d / dt));
    this.anchor = ll.slice();
    this.anchorT = now;
    this.target = ll.slice();
  };
  /** Advance by dt seconds; returns where to draw him (or null before the first fix). */
  Mover.prototype.step = function (dt) {
    if (!this.pos) return null;
    var rem = distM(this.pos, this.target);
    if (rem > 0.05) {
      // Walk at the speed the GPS shows, a bit faster if we have fallen behind.
      var v = Math.max(this.speed, rem / 2.5);
      var k = Math.min(1, (v * dt) / rem);
      this.pos = [this.pos[0] + (this.target[0] - this.pos[0]) * k, this.pos[1] + (this.target[1] - this.pos[1]) * k];
      this.cur = v;
      this.lastMove = Date.now();
    }
    // Keep walking for a moment between fixes so he doesn't stop and start every second.
    var walking = Date.now() - this.lastMove < 700;
    var goal = walking ? 1 : 0;
    this.walk += (goal - this.walk) * Math.min(1, dt * 5);
    this.facing = (this.facing + angDiff(this.heading, this.facing) * Math.min(1, dt * 6) + 360) % 360;
    // Steps per second follow the real speed (about 1.7 steps/s at a normal 1.1 m/s walk).
    var cadence = Math.min(3, Math.max(1.1, 0.75 + this.cur * 0.85));
    if (this.walk > 0.01) this.phase += dt * Math.PI * 2 * cadence * 0.5;
    return this.pos;
  };
  /** Test mode: walk slowly in a small circle round where he stands. */
  Mover.prototype.simulate = function (on) {
    var self = this;
    if (on && !this.sim && this.pos) {
      var c = this.pos.slice(), ang = 0;
      var kx = M_PER_DEG * Math.cos((c[1] * Math.PI) / 180);
      var at = function () {
        return [c[0] + (Math.sin(ang) * SIM_R) / kx, c[1] + ((Math.cos(ang) - 1) * SIM_R) / M_PER_DEG];
      };
      this.sim = setInterval(function () {
        ang += (SIM_V * 1.5) / SIM_R; // a fake fix every 1.5 s, like real GPS
        self.fix(at(), SIM_V, true);
      }, 1500);
    } else if (!on && this.sim) {
      clearInterval(this.sim);
      this.sim = null;
      if (this.real) this.fix(this.real, 1, true); // walk back to the real position
    }
  };

  // ───────────────────────── the MapLibre 3D layer ─────────────────────────
  var VS = [
    'attribute vec3 aPos; attribute vec3 aNorm; attribute vec2 aUv; attribute float aBone;',
    'uniform mat4 uMvp; uniform mat4 uBones[' + BONES + '];',
    'varying vec2 vUv; varying float vLight;',
    'void main() {',
    '  mat4 b = uBones[int(aBone + 0.5)];',
    '  vec3 n = normalize((b * vec4(aNorm, 0.0)).xyz);',
    '  float d = max(dot(n, normalize(vec3(0.35, -0.45, 0.82))), 0.0);',
    '  vLight = floor((0.6 + 0.4 * d) * 8.0 + 0.5) / 8.0;', // a few flat light steps, like pixel art
    '  vUv = aUv;',
    '  gl_Position = uMvp * (b * vec4(aPos, 1.0));',
    '}',
  ].join('\n');
  var FS = [
    'precision mediump float;',
    'uniform sampler2D uTex; uniform float uShadow;',
    'varying vec2 vUv; varying float vLight;',
    'void main() {',
    '  if (uShadow > 0.5) { gl_FragColor = vec4(0.08, 0.05, 0.02, 1.0) * 0.3; return; }',
    '  gl_FragColor = vec4(texture2D(uTex, vUv).rgb * vLight, 1.0);',
    '}',
  ].join('\n');

  /**
   * The custom layer. opts: { mover, texture (data URL), uv (regions), heightPx, onResult(ok, why) }.
   * onResult(true) once he has really been drawn; onResult(false) if WebGL can't draw him.
   */
  function layer(opts) {
    var gl0, prog, loc, body, shadow, tex, ready = false, dead = false, told = false, theMap;
    var startT = Date.now();
    function fail(why) {
      if (dead) return;
      dead = true;
      told = true;
      opts.onResult(false, why);
    }
    function compile(gl, type, src) {
      var s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error('shader: ' + gl.getShaderInfoLog(s));
      return s;
    }
    function upload(gl, data) {
      var b = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, b);
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
      return { buf: b, count: data.length / 9 };
    }
    function attribs(gl, m) {
      gl.bindBuffer(gl.ARRAY_BUFFER, m.buf);
      var st = 9 * 4;
      gl.enableVertexAttribArray(loc.aPos);
      gl.vertexAttribPointer(loc.aPos, 3, gl.FLOAT, false, st, 0);
      gl.enableVertexAttribArray(loc.aNorm);
      gl.vertexAttribPointer(loc.aNorm, 3, gl.FLOAT, false, st, 12);
      gl.enableVertexAttribArray(loc.aUv);
      gl.vertexAttribPointer(loc.aUv, 2, gl.FLOAT, false, st, 24);
      gl.enableVertexAttribArray(loc.aBone);
      gl.vertexAttribPointer(loc.aBone, 1, gl.FLOAT, false, st, 32);
    }
    return {
      id: 'dg-guardian',
      type: 'custom',
      renderingMode: '3d',
      onAdd: function (map, gl) {
        theMap = map;
        gl0 = gl;
        try {
          prog = gl.createProgram();
          gl.attachShader(prog, compile(gl, gl.VERTEX_SHADER, VS));
          gl.attachShader(prog, compile(gl, gl.FRAGMENT_SHADER, FS));
          gl.linkProgram(prog);
          if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error('link: ' + gl.getProgramInfoLog(prog));
          loc = {
            aPos: gl.getAttribLocation(prog, 'aPos'),
            aNorm: gl.getAttribLocation(prog, 'aNorm'),
            aUv: gl.getAttribLocation(prog, 'aUv'),
            aBone: gl.getAttribLocation(prog, 'aBone'),
            uMvp: gl.getUniformLocation(prog, 'uMvp'),
            uBones: gl.getUniformLocation(prog, 'uBones'),
            uTex: gl.getUniformLocation(prog, 'uTex'),
            uShadow: gl.getUniformLocation(prog, 'uShadow'),
          };
          var model = buildModel(opts.uv);
          if (gl.bindVertexArray) gl.bindVertexArray(null);
          body = upload(gl, model.body);
          shadow = upload(gl, model.shadow);
        } catch (e) {
          fail(String(e && e.message));
          return;
        }
        var img = new Image();
        img.onload = function () {
          try {
            tex = gl.createTexture();
            gl.bindTexture(gl.TEXTURE_2D, tex);
            gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
            gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
            gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
            // Nearest-neighbour: the texture stays crisp pixel art.
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
            ready = true;
            map.triggerRepaint();
          } catch (e) {
            fail(String(e && e.message));
          }
        };
        img.onerror = function () {
          fail('texture');
        };
        img.src = opts.texture;
      },
      render: function (gl, args) {
        var pos = opts.mover.pos;
        if (dead || !ready || !pos) return;
        try {
          var mover = opts.mover;
          var merc = maplibregl.MercatorCoordinate.fromLngLat(pos, 0);
          // Same size on screen at every zoom: metres per CSS pixel here × wanted height in pixels.
          var mPerPx = (40075016.686 * Math.cos((pos[1] * Math.PI) / 180)) / (512 * Math.pow(2, theMap.getZoom()));
          var k = ((opts.heightPx * mPerPx) / MODEL_H) * merc.meterInMercatorCoordinateUnits();
          // Mercator y points south, so flip y (the model's y is north). Multiply in JS doubles so
          // the far-from-origin position stays precise.
          var proj = (args && args.defaultProjectionData && args.defaultProjectionData.mainMatrix) || (args && args.modelViewProjectionMatrix) || args;
          var mvp = mul(Array.prototype.slice.call(proj), chain(trans(merc.x, merc.y, merc.z), scl(k, -k, k)));
          var t = (Date.now() - startT) / 1000;
          var bones = poseBones(t, mover.walk, mover.phase, mover.facing);

          if (gl.bindVertexArray) gl.bindVertexArray(null);
          gl.useProgram(prog);
          gl.uniformMatrix4fv(loc.uMvp, false, new Float32Array(mvp));
          gl.uniformMatrix4fv(loc.uBones, false, bones);
          gl.activeTexture(gl.TEXTURE0);
          gl.bindTexture(gl.TEXTURE_2D, tex);
          gl.uniform1i(loc.uTex, 0);
          gl.disable(gl.CULL_FACE);
          // Shadow first (see-through, doesn't hide anything), then the guardian.
          gl.enable(gl.BLEND);
          gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
          gl.depthMask(false);
          gl.uniform1f(loc.uShadow, 1);
          attribs(gl, shadow);
          gl.drawArrays(gl.TRIANGLES, 0, shadow.count);
          gl.depthMask(true);
          gl.uniform1f(loc.uShadow, 0);
          attribs(gl, body);
          gl.drawArrays(gl.TRIANGLES, 0, body.count);
          [loc.aPos, loc.aNorm, loc.aUv, loc.aBone].forEach(function (l) {
            gl.disableVertexAttribArray(l);
          });
        } catch (e) {
          fail(String(e && e.message));
          return;
        }
        if (!told) {
          told = true;
          opts.onResult(true);
        }
      },
      onRemove: function () {
        if (!gl0) return;
        if (body) gl0.deleteBuffer(body.buf);
        if (shadow) gl0.deleteBuffer(shadow.buf);
        if (tex) gl0.deleteTexture(tex);
        if (prog) gl0.deleteProgram(prog);
      },
    };
  }

  window.DGAvatar = { Mover: Mover, layer: layer, triangles: function (uv) { return buildModel(uv).body.length / 27; } };
})();
