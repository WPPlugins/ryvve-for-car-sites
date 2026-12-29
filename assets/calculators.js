/*!
 * Ryvve car calculators, embeddable build. v1.0.0
 * https://www.ryvve.app/tools/embed
 *
 * One file, no dependencies, no network calls, no cookies, no tracking.
 * Usage:
 *   <div data-ryvve-calc="tire-size"></div>
 *   <script async src="https://www.ryvve.app/embed/v1/calculators.js"></script>
 *
 * Options (data attributes on the div):
 *   data-ryvve-calc  tire-size | wheel-offset | gear-ratio | quarter-mile | engine
 *   data-theme       auto (default) | light | dark
 *   data-units       us (default) | metric
 *   data-accent      hex colour for buttons and highlights, e.g. #0a84ff
 *   data-title       off to hide the heading
 *
 * Any link placed inside the div (the copy-paste snippet ships one) is kept
 * and shown as the footer credit. Remove the link and there is no credit.
 *
 * This same file is bundled, unchanged, in the "Ryvve for Car Sites"
 * WordPress plugin. Keep it free of build steps so the two stay identical
 * (scripts/embed-sync.mjs copies it; scripts/tests/embed-calculators.test.mjs
 * checks the copy).
 *
 * License: GPL-2.0-or-later
 */
(function (root) {
  "use strict";

  var VERSION = "1.0.0";
  var MM_PER_IN = 25.4;
  var KM_PER_MI = 1.609344;
  var FT_PER_M = 3.28084;
  // rpm = mph x axle x gear x 336.13 / tire diameter (in)
  var RPM_CONSTANT = 336.13;
  // Quarter mile from power and weight. Two published fits, both using
  // crank horsepower and race weight (car plus driver):
  //   Hale:       ET = 5.825 (W/HP)^(1/3), MPH = 234 (HP/W)^(1/3)
  //   Huntington: ET = 6.290 (W/HP)^(1/3)
  // Hale's ET assumes a hooked, drag-prepped launch and runs quick for a
  // street car; Huntington's lands near what street tires actually run. We
  // show both ends. Hale's trap speed tracks modern cars well, so it is the
  // one trap figure. 0-60 is the common power-to-weight fit used on
  // ryvve.app/tools/0-60-calculator.
  var ET_COEFF = 5.825;
  var ET_COEFF_STREET = 6.29;
  var TRAP_COEFF = 234;
  var SIXTY_COEFF = 1.05;
  var SIXTY_EXP = 0.67;
  var EIGHTH_FROM_QUARTER = 1.5832;
  var DRIVETRAIN_FACTOR = { awd: 0.95, rwd: 1.0, fwd: 1.05 };
  // Share of crank power lost before the tires. Rules of thumb; real cars
  // run anywhere from about 10% to 25%.
  var DRIVETRAIN_LOSS = { fwd: 0.13, rwd: 0.15, awd: 0.2 };
  // NHRA altitude correction for Denver (5,800 ft), 2026 table: a sea-level
  // run is 1.0633x slower and 0.9467x the speed up there. Scaled by
  // elevation for other tracks. Naturally aspirated engines only.
  var NHRA_REF_FT = 5800;
  var NHRA_ET_TO_ALTITUDE = 1.0633;
  var NHRA_MPH_TO_ALTITUDE = 0.9467;
  var COMMON_AXLE_RATIOS = [
    2.73, 3.08, 3.21, 3.31, 3.42, 3.55, 3.73, 3.91, 4.1, 4.3, 4.56, 4.88,
    5.13, 5.29, 5.38,
  ];
  var CC_PER_CI = 16.387064;

  /* ------------------------------------------------------------------ *
   * Math. Pure functions, exported for tests.
   * ------------------------------------------------------------------ */

  function num(v) {
    if (typeof v === "number") return isFinite(v) ? v : NaN;
    if (v == null) return NaN;
    var s = String(v).trim().replace(",", ".");
    if (s === "") return NaN;
    var n = Number(s);
    return isFinite(n) ? n : NaN;
  }

  /**
   * Parse a tire size. Accepts metric ("245/40R18", "P265/70R17",
   * "LT285/75R16", "245 40 18"), flotation ("35x12.50R17") and, when
   * allowDiameter is set, a bare overall diameter in inches ("33").
   * A trailing service description or load range is ignored
   * ("205/55R16 91V", "LT285/70R17 121/118S E", "255/35ZR19 XL").
   * Returns null when it cannot be read.
   */
  function parseTire(input, allowDiameter) {
    if (input == null) return null;
    var s = String(input).trim().toUpperCase().replace(",", ".");
    if (!s) return null;
    s = s.replace(/^(LT|P|T)\s*(?=\d)/, "");
    // load index + speed symbol: " 91V", " 121/118S", "(96Y)"
    s = s.replace(/\s*\(?\b\d{2,3}(?:\/\d{2,3})?[A-Z]\)?(?=\s|$)/, "");
    // extra load / load range / run flat markers at the end
    s = s.replace(/(?:[\s\/]+(?:XL|SL|RF|RFT|ROF|LRC|LRD|LRE|LRF|[B-F]))+$/, "");
    s = s.trim();
    var m = s.match(
      /^(\d{3})\s*[\/\s-]\s*(\d{2,3}(?:\.\d)?)\s*(?:ZR|R|D|B|[\/\s-])\s*(\d{2}(?:\.\d)?)\s*(?:LT|C)?$/
    );
    var widthMm, aspect, rimIn, diaIn, sidewallIn;
    if (m) {
      widthMm = Number(m[1]);
      aspect = Number(m[2]);
      rimIn = Number(m[3]);
      if (widthMm < 100 || widthMm > 500) return null;
      if (aspect < 15 || aspect > 110) return null;
      if (rimIn < 8 || rimIn > 34) return null;
      sidewallIn = (widthMm * aspect) / 100 / MM_PER_IN;
      diaIn = rimIn + 2 * sidewallIn;
    } else {
      m = s.match(
        /^(\d{2}(?:\.\d+)?)\s*X\s*(\d{1,2}(?:\.\d+)?)\s*(?:ZR|R|D|B|-)?\s*(\d{2}(?:\.\d)?)\s*(?:LT|C)?$/
      );
      if (m) {
        diaIn = Number(m[1]);
        widthMm = Number(m[2]) * MM_PER_IN;
        rimIn = Number(m[3]);
        if (diaIn < 18 || diaIn > 60 || rimIn < 8 || rimIn >= diaIn) return null;
        sidewallIn = (diaIn - rimIn) / 2;
        aspect = (sidewallIn * MM_PER_IN * 100) / widthMm;
      } else if (allowDiameter && /^\d{2}(?:\.\d+)?\s*(?:IN|")?$/.test(s)) {
        diaIn = parseFloat(s);
        if (diaIn < 18 || diaIn > 60) return null;
        return {
          label: trimNum(diaIn, 1) + '"',
          flotation: false,
          diameterIn: diaIn,
          circumferenceIn: diaIn * Math.PI,
          revsPerMile: 63360 / (diaIn * Math.PI),
          widthMm: null,
          aspect: null,
          rimIn: null,
          sidewallIn: null,
        };
      } else {
        return null;
      }
    }
    var circ = diaIn * Math.PI;
    return {
      label: String(input).trim(),
      flotation: !/^\d{3}\s*[\/\s-]/.test(s),
      widthMm: widthMm,
      aspect: aspect,
      rimIn: rimIn,
      sidewallIn: sidewallIn,
      diameterIn: diaIn,
      circumferenceIn: circ,
      // Geometric figure. A loaded tire turns more often than this (see the
      // note in the tire calculator), but the old/new RATIO is what the
      // speedometer and gearing maths use, and that holds.
      revsPerMile: 63360 / circ,
    };
  }

  /** Compare two parsed tires. speed is what the speedometer shows. */
  function compareTires(a, b, speed) {
    var ratio = b.diameterIn / a.diameterIn;
    var out = {
      ratio: ratio,
      diameterDiffIn: b.diameterIn - a.diameterIn,
      diameterDiffPct: (ratio - 1) * 100,
      rideHeightDiffIn: (b.diameterIn - a.diameterIn) / 2,
      revsPerMileDiff: b.revsPerMile - a.revsPerMile,
      withinTolerance: Math.abs((ratio - 1) * 100) <= 3,
      actualSpeed: isFinite(speed) && speed > 0 ? speed * ratio : null,
      // true distance covered when the odometer adds 10,000
      actualPer10k: 10000 * ratio,
    };
    if (a.widthMm != null && b.widthMm != null) {
      out.widthDiffMm = b.widthMm - a.widthMm;
      out.sidewallDiffIn = b.sidewallIn - a.sidewallIn;
    }
    return out;
  }

  /** Offset (ET, mm) from rim width (in) and backspacing (in). */
  function offsetFromBackspacing(widthIn, backspacingIn) {
    widthIn = num(widthIn);
    backspacingIn = num(backspacingIn);
    if (!(widthIn > 0) || !(backspacingIn > 0)) return NaN;
    // overall width is about an inch more than the bead seat width
    return (backspacingIn - (widthIn + 1) / 2) * MM_PER_IN;
  }

  /**
   * One wheel. widthIn in inches, offsetMm ET in mm (negative allowed),
   * spacerMm pushes the wheel outboard.
   */
  function wheelSpec(widthIn, offsetMm, spacerMm) {
    widthIn = num(widthIn);
    offsetMm = num(offsetMm);
    spacerMm = Math.max(0, num(spacerMm) || 0);
    if (!(widthIn > 0) || widthIn > 20 || isNaN(offsetMm) || Math.abs(offsetMm) > 150) {
      return null;
    }
    var eff = offsetMm - spacerMm;
    var half = (widthIn * MM_PER_IN) / 2;
    return {
      widthIn: widthIn,
      offsetMm: offsetMm,
      spacerMm: spacerMm,
      effectiveOffsetMm: eff,
      // mounting face to outer lip (toward the fender)
      outerMm: half - eff,
      // mounting face to inner lip (toward the suspension)
      innerMm: half + eff,
      // the +1 accounts for the bead flanges either side of the barrel
      backspacingIn: (widthIn + 1) / 2 + eff / MM_PER_IN,
    };
  }

  /**
   * Compare two wheels.
   * opts.fenderGapMm: measured room between the CURRENT setup's widest
   *   point (tire if tire widths are given, else the wheel lip) and the
   *   fender.
   * opts.oldTireMm / opts.newTireMm: tire section widths. The sidewall,
   *   not the rim lip, is usually what touches first.
   */
  function compareWheels(oldW, newW, opts) {
    if (opts == null || typeof opts !== "object") opts = { fenderGapMm: opts };
    var poke = newW.outerMm - oldW.outerMm;
    var inner = newW.innerMm - oldW.innerMm;
    var out = {
      // + means the new wheel sits further out toward the fender
      pokeChangeMm: poke,
      // + means the new wheel sits closer to the strut / suspension
      innerChangeMm: inner,
      trackChangeMm: 2 * (oldW.effectiveOffsetMm - newW.effectiveOffsetMm),
      // The wheel centreline moves out by this much, and the scrub radius
      // moves with it. + is toward positive scrub.
      scrubChangeMm: oldW.effectiveOffsetMm - newW.effectiveOffsetMm,
      tireOuterChangeMm: null,
      tireInnerChangeMm: null,
      fenderRoomMm: null,
    };
    var ot = num(opts.oldTireMm);
    var nt = num(opts.newTireMm);
    var outward = poke;
    if (ot > 0 && nt > 0) {
      out.tireOuterChangeMm = nt / 2 - newW.effectiveOffsetMm - (ot / 2 - oldW.effectiveOffsetMm);
      out.tireInnerChangeMm = nt / 2 + newW.effectiveOffsetMm - (ot / 2 + oldW.effectiveOffsetMm);
      outward = out.tireOuterChangeMm;
    }
    var gap = num(opts.fenderGapMm);
    if (!isNaN(gap) && gap >= 0) {
      out.fenderRoomMm = gap - outward;
    }
    return out;
  }

  function rpmAt(speedMph, axle, gear, tireDiaIn) {
    return (speedMph * axle * gear * RPM_CONSTANT) / tireDiaIn;
  }

  function nearestAxleRatio(target) {
    var best = COMMON_AXLE_RATIOS[0];
    for (var i = 1; i < COMMON_AXLE_RATIOS.length; i++) {
      if (Math.abs(COMMON_AXLE_RATIOS[i] - target) < Math.abs(best - target)) {
        best = COMMON_AXLE_RATIOS[i];
      }
    }
    return best;
  }

  /** The next numerically higher (shorter) common ratio, or null. */
  function nextShorterRatio(ratio) {
    for (var i = 0; i < COMMON_AXLE_RATIOS.length; i++) {
      // a real step, not the neighbouring ratio from another axle family
      if (COMMON_AXLE_RATIOS[i] >= ratio * 1.06) return COMMON_AXLE_RATIOS[i];
    }
    return null;
  }

  /**
   * Regear maths for a tire change. Diameters in inches, speed in mph.
   * opts.firstGear and opts.lowRange (transfer case low) add crawl ratios.
   */
  function regear(oldDiaIn, newDiaIn, axle, topGear, speedMph, opts) {
    if (!(oldDiaIn > 0) || !(newDiaIn > 0) || !(axle > 0)) return null;
    if (!(topGear > 0)) topGear = 1;
    opts = opts || {};
    var effective = (axle * oldDiaIn) / newDiaIn;
    var ideal = (axle * newDiaIn) / oldDiaIn;
    var suggested = nearestAxleRatio(ideal);
    var out = {
      effectiveRatio: effective,
      idealRatio: ideal,
      suggestedRatio: suggested,
      shorterRatio: nextShorterRatio(suggested),
      changePct: (newDiaIn / oldDiaIn - 1) * 100,
      rpmStock: null,
      rpmNow: null,
      rpmRegeared: null,
      actualSpeedMph: null,
      crawlStock: null,
      crawlRegeared: null,
      crawlEffectiveNow: null,
    };
    if (speedMph > 0) {
      out.rpmStock = rpmAt(speedMph, axle, topGear, oldDiaIn);
      out.rpmNow = rpmAt(speedMph, axle, topGear, newDiaIn);
      out.rpmRegeared = rpmAt(speedMph, suggested, topGear, newDiaIn);
      out.actualSpeedMph = (speedMph * newDiaIn) / oldDiaIn;
    }
    var first = num(opts.firstGear);
    if (first > 0) {
      var low = num(opts.lowRange);
      if (!(low > 0)) low = 1;
      // crawl ratio = first gear x transfer case low x axle
      out.crawlStock = first * low * axle;
      out.crawlRegeared = first * low * suggested;
      // what the stock gears feel like once the taller tire is on
      out.crawlEffectiveNow = first * low * effective;
    }
    return out;
  }

  /** Multipliers that take a sea-level run to a track at this elevation. */
  function altitudeFactors(elevationFt) {
    var ft = num(elevationFt);
    if (!(ft > 0)) return { et: 1, mph: 1, power: 1 };
    var k = ft / NHRA_REF_FT;
    var et = Math.pow(NHRA_ET_TO_ALTITUDE, k);
    return {
      et: et,
      mph: Math.pow(NHRA_MPH_TO_ALTITUDE, k),
      // ET scales with power^(-1/3)
      power: Math.pow(et, -3),
    };
  }

  /** Crank horsepower from wheel horsepower, by drivetrain layout. */
  function crankFromWheel(whp, drivetrain) {
    var loss = DRIVETRAIN_LOSS[drivetrain];
    if (loss == null) loss = DRIVETRAIN_LOSS.rwd;
    return whp / (1 - loss);
  }
  function wheelFromCrank(hp, drivetrain) {
    var loss = DRIVETRAIN_LOSS[drivetrain];
    if (loss == null) loss = DRIVETRAIN_LOSS.rwd;
    return hp * (1 - loss);
  }

  /**
   * Estimates from power and weight. hp at the crank, weight in lb with
   * the driver. opts.elevationFt applies the altitude correction (pass it
   * only for naturally aspirated engines).
   */
  function quarterMile(hp, weightLb, drivetrain, opts) {
    if (!(hp > 0) || !(weightLb > 0)) return null;
    var f = DRIVETRAIN_FACTOR[drivetrain] || 1;
    var alt = altitudeFactors(opts && opts.elevationFt);
    var wp = weightLb / hp;
    var et = ET_COEFF * Math.cbrt(wp) * f * alt.et;
    var etStreet = ET_COEFF_STREET * Math.cbrt(wp) * f * alt.et;
    return {
      lbPerHp: wp,
      zeroSixty: SIXTY_COEFF * Math.pow(wp / alt.power, SIXTY_EXP) * f,
      // drag-prepped launch (Hale)
      et: et,
      // street tires, street launch (Huntington)
      etStreet: etStreet,
      eighthEt: et / EIGHTH_FROM_QUARTER,
      eighthEtStreet: etStreet / EIGHTH_FROM_QUARTER,
      trapMph: TRAP_COEFF * Math.cbrt(hp / weightLb) * alt.mph,
      altitudePowerFactor: alt.power,
    };
  }

  /** Crank hp from trap speed. elevationFt corrects the slip to sea level. */
  function hpFromTrap(weightLb, trapMph, elevationFt) {
    if (!(weightLb > 0) || !(trapMph > 0) || trapMph > 350) return null;
    var alt = altitudeFactors(elevationFt);
    return weightLb * Math.pow(trapMph / alt.mph / TRAP_COEFF, 3);
  }

  /**
   * Crank hp from ET. Assumes a hooked launch (Hale), so a street launch
   * reads low; hpFromEtStreet is the other end of the bracket.
   */
  function hpFromEt(weightLb, etSec, elevationFt) {
    if (!(weightLb > 0) || !(etSec > 0) || etSec > 40) return null;
    var alt = altitudeFactors(elevationFt);
    return weightLb / Math.pow(etSec / alt.et / ET_COEFF, 3);
  }
  function hpFromEtStreet(weightLb, etSec, elevationFt) {
    if (!(weightLb > 0) || !(etSec > 0) || etSec > 40) return null;
    var alt = altitudeFactors(elevationFt);
    return weightLb / Math.pow(etSec / alt.et / ET_COEFF_STREET, 3);
  }

  /**
   * Piston travel left after the intake valve closes: the part of the
   * stroke that actually compresses. ivcAbdc is degrees after bottom dead
   * centre. Same length unit in and out.
   */
  function effectiveStroke(stroke, rodLength, ivcAbdc) {
    var r = stroke / 2;
    if (!(r > 0) || !(rodLength > r) || !(ivcAbdc >= 0) || ivcAbdc >= 180) return NaN;
    var phi = ((180 - ivcAbdc) * Math.PI) / 180;
    var sin = Math.sin(phi);
    // slider-crank: distance of the piston below top dead centre
    return r * (1 - Math.cos(phi)) + rodLength - Math.sqrt(rodLength * rodLength - r * r * sin * sin);
  }

  /**
   * Displacement, static and dynamic compression ratio.
   * unit "in" or "mm" applies to bore, stroke, rod, gasket bore/thickness
   * and deck. chamberCc: head chamber volume. pistonCc: + for dish and
   * valve reliefs, - for a dome. deck: + when the piston sits below the
   * deck at TDC, - when it sits above. rodLength and ivcAbdc (intake
   * closing, degrees after BDC) are optional and add the dynamic ratio.
   */
  function engine(o) {
    var k = o.unit === "mm" ? 1 / MM_PER_IN : 1;
    var bore = num(o.bore) * k;
    var stroke = num(o.stroke) * k;
    var cyl = Math.round(num(o.cylinders));
    if (!(bore > 0) || !(stroke > 0) || !(cyl > 0) || cyl > 16) return null;
    var area = (Math.PI / 4) * bore * bore;
    var sweptCi = area * stroke;
    var out = {
      sweptCcPerCyl: sweptCi * CC_PER_CI,
      displacementCi: sweptCi * cyl,
      displacementCc: sweptCi * cyl * CC_PER_CI,
      displacementL: (sweptCi * cyl * CC_PER_CI) / 1000,
      boreStrokeRatio: bore / stroke,
      compressionRatio: null,
      clearanceCc: null,
      dynamicRatio: null,
      effectiveStrokeIn: null,
      rodRatio: null,
    };
    var chamber = num(o.chamberCc);
    if (chamber > 0) {
      var piston = num(o.pistonCc) || 0;
      var gThick = (num(o.gasketThickness) || 0) * k;
      var gBore = (num(o.gasketBore) || 0) * k || bore;
      var deck = (num(o.deck) || 0) * k;
      var gasketCc = (Math.PI / 4) * gBore * gBore * gThick * CC_PER_CI;
      var deckCc = area * deck * CC_PER_CI;
      var clearance = chamber + piston + gasketCc + deckCc;
      if (clearance > 0) {
        out.clearanceCc = clearance;
        out.compressionRatio = (out.sweptCcPerCyl + clearance) / clearance;
        var rod = num(o.rodLength) * k;
        var ivc = num(o.ivcAbdc);
        if (rod > 0) out.rodRatio = rod / stroke;
        var eff = effectiveStroke(stroke, rod, ivc);
        if (eff > 0) {
          out.effectiveStrokeIn = eff;
          out.dynamicRatio = (area * eff * CC_PER_CI + clearance) / clearance;
        }
      }
    }
    return out;
  }

  /* ------------------------------------------------------------------ *
   * Formatting
   * ------------------------------------------------------------------ */

  function fx(n, d) {
    var s = Number(n).toFixed(d == null ? 1 : d);
    return /^-0(\.0+)?$/.test(s) ? s.slice(1) : s;
  }
  function trimNum(n, d) {
    var s = fx(n, d);
    return s.indexOf(".") >= 0 ? s.replace(/\.?0+$/, "") : s;
  }
  function signed(n, d) {
    var s = fx(Math.abs(n), d);
    if (Number(s) === 0) return s;
    return (n < 0 ? "\u2212" : "+") + s;
  }
  function commas(n) {
    return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  }

  var math = {
    parseTire: parseTire,
    compareTires: compareTires,
    offsetFromBackspacing: offsetFromBackspacing,
    wheelSpec: wheelSpec,
    compareWheels: compareWheels,
    rpmAt: rpmAt,
    nearestAxleRatio: nearestAxleRatio,
    nextShorterRatio: nextShorterRatio,
    regear: regear,
    altitudeFactors: altitudeFactors,
    crankFromWheel: crankFromWheel,
    wheelFromCrank: wheelFromCrank,
    quarterMile: quarterMile,
    hpFromTrap: hpFromTrap,
    hpFromEt: hpFromEt,
    hpFromEtStreet: hpFromEtStreet,
    effectiveStroke: effectiveStroke,
    engine: engine,
  };

  /* ------------------------------------------------------------------ *
   * Calculator definitions. Each one: fields in, rows out.
   * compute(v, ctx) returns { verdict, rows, svg, empty }.
   * ------------------------------------------------------------------ */

  var NS = "http://www.w3.org/2000/svg";

  function svgEl(tag, attrs, kids) {
    var el = document.createElementNS(NS, tag);
    for (var k in attrs) if (attrs[k] != null) el.setAttribute(k, attrs[k]);
    (kids || []).forEach(function (c) {
      el.appendChild(typeof c === "string" ? document.createTextNode(c) : c);
    });
    return el;
  }

  function tireDrawing(a, b) {
    var W = 320, H = 150, ground = 132;
    var scale = 104 / Math.max(a.diameterIn, b.diameterIn);
    function one(t, cx, cls, name) {
      var r = (t.diameterIn * scale) / 2;
      var rim = t.rimIn != null ? (t.rimIn * scale) / 2 : r * 0.55;
      return svgEl("g", { class: cls }, [
        svgEl("circle", { cx: cx, cy: ground - r, r: r, class: "tire" }),
        svgEl("circle", { cx: cx, cy: ground - r, r: rim, class: "rim" }),
        svgEl("circle", { cx: cx, cy: ground - r, r: 3, class: "hub" }),
        svgEl("text", { x: cx, y: ground + 14, "text-anchor": "middle" }, [name]),
      ]);
    }
    return svgEl(
      "svg",
      { viewBox: "0 0 " + W + " " + H, role: "img", "aria-label": "Side by side drawing of the two tires, to scale" },
      [
        svgEl("line", { x1: 8, y1: ground, x2: W - 8, y2: ground, class: "ground" }),
        one(a, 88, "is-old", "Current " + trimNum(a.diameterIn, 1) + '"'),
        one(b, 232, "is-new", "New " + trimNum(b.diameterIn, 1) + '"'),
      ]
    );
  }

  function wheelDrawing(o, n, fenderAtMm, oldTireMm, newTireMm) {
    // Looking at the wheel from behind the car. Hub face is the dashed
    // line; fender side is to the right. With tire widths, the tire is the
    // lighter band behind each rim.
    var W = 320, H = 150, hub = 150;
    var reach = Math.max(o.outerMm, n.outerMm, o.innerMm, n.innerMm, 60);
    if (oldTireMm) reach = Math.max(reach, oldTireMm / 2 + Math.abs(o.effectiveOffsetMm));
    if (newTireMm) reach = Math.max(reach, newTireMm / 2 + Math.abs(n.effectiveOffsetMm));
    if (fenderAtMm != null) reach = Math.max(reach, fenderAtMm);
    var s = 128 / reach;
    function bar(w, y, cls, name, tireMm) {
      var x1 = hub - w.innerMm * s;
      var x2 = hub + w.outerMm * s;
      var kids = [];
      if (tireMm) {
        var t1 = hub - (tireMm / 2 + w.effectiveOffsetMm) * s;
        var t2 = hub + (tireMm / 2 - w.effectiveOffsetMm) * s;
        kids.push(svgEl("rect", { x: t1, y: y - 5, width: Math.max(2, t2 - t1), height: 40, rx: 9, class: "tirebar" }));
      }
      kids.push(svgEl("rect", { x: x1, y: y, width: Math.max(2, x2 - x1), height: 30, rx: 4, class: "barrel" }));
      kids.push(svgEl("text", { x: 8, y: y - 8 }, [name]));
      return svgEl("g", { class: cls }, kids);
    }
    var kids = [
      bar(o, 30, "is-old", "Current", oldTireMm),
      bar(n, 92, "is-new", "New", newTireMm),
      svgEl("line", { x1: hub, y1: 12, x2: hub, y2: 134, class: "hubline" }),
      svgEl("text", { x: hub, y: 146, "text-anchor": "middle", class: "dim" }, ["hub face"]),
      svgEl("text", { x: 8, y: 146, class: "dim" }, ["\u2190 suspension"]),
      svgEl("text", { x: W - 8, y: 146, "text-anchor": "end", class: "dim" }, ["fender \u2192"]),
    ];
    if (fenderAtMm != null) {
      var fx_ = hub + fenderAtMm * s;
      kids.push(svgEl("line", { x1: fx_, y1: 12, x2: fx_, y2: 134, class: "fender" }));
    }
    return svgEl(
      "svg",
      { viewBox: "0 0 " + W + " " + H, role: "img", "aria-label": "Cross section drawing of the current and new wheel against the hub face" },
      kids
    );
  }

  /** A tire for the offset tool: a full size, or just a section width in mm. */
  function tireWidthInput(v) {
    var t = parseTire(v);
    if (t && t.widthMm) return { widthMm: t.widthMm, tire: t };
    var w = num(v);
    if (w >= 125 && w <= 455) return { widthMm: w, tire: null };
    return null;
  }

  var CALCS = {
    "tire-size": {
      title: "Tire size comparison",
      creditHref: "https://www.ryvve.app/tools/tire-size-calculator",
      groups: [
        {
          fields: [
            { id: "a", label: "Current tire", type: "text", value: "245/40R18", placeholder: "245/40R18 or 33x12.50R17" },
            { id: "b", label: "New tire", type: "text", value: "255/40R18", placeholder: "255/40R18 or 35x12.50R17" },
            { id: "speed", label: "Speedometer reads", type: "number", value: "60", unit: "speed" },
          ],
        },
      ],
      compute: function (v, ctx) {
        var a = parseTire(v.a), b = parseTire(v.b);
        if (!a || !b) {
          return { empty: "Enter both sizes like 245/40R18, LT285/70R17 or 35x12.50R17." };
        }
        var c = compareTires(a, b, num(v.speed));
        var len = ctx.metric
          ? function (inch, d) { return fx(inch * MM_PER_IN, d == null ? 0 : d) + " mm"; }
          : function (inch, d) { return fx(inch, d == null ? 2 : d) + " in"; };
        var slen = ctx.metric
          ? function (inch) { return signed(inch * MM_PER_IN, 0) + " mm"; }
          : function (inch) { return signed(inch, 2) + " in"; };
        var dist = ctx.metric ? "km" : "mi";
        var rows = [
          { label: "Overall diameter", value: len(a.diameterIn, ctx.metric ? 0 : 1) + " \u2192 " + len(b.diameterIn, ctx.metric ? 0 : 1), note: slen(c.diameterDiffIn) + " (" + signed(c.diameterDiffPct, 1) + "%)" },
          { label: "Ride height", value: slen(c.rideHeightDiffIn), note: "half the diameter change" },
        ];
        if (c.sidewallDiffIn != null) {
          rows.push({ label: "Sidewall", value: len(a.sidewallIn) + " \u2192 " + len(b.sidewallIn), note: slen(c.sidewallDiffIn) });
          rows.push({ label: "Section width", value: fx(a.widthMm, 0) + " \u2192 " + fx(b.widthMm, 0) + " mm", note: signed(c.widthDiffMm, 0) + " mm" });
        }
        rows.push({
          label: ctx.metric ? "Revs per km" : "Revs per mile",
          value: commas(ctx.metric ? a.revsPerMile / KM_PER_MI : a.revsPerMile) + " \u2192 " + commas(ctx.metric ? b.revsPerMile / KM_PER_MI : b.revsPerMile),
          note: "by geometry; a loaded tire turns 2 to 4% more",
        });
        var same = Math.abs(c.diameterDiffPct) < 0.05;
        if (c.actualSpeed != null) {
          rows.push({
            label: "True speed at " + trimNum(num(v.speed), 0) + " " + ctx.speedUnit + " indicated",
            value: fx(c.actualSpeed, 1) + " " + ctx.speedUnit,
            note: same ? "no change" : c.diameterDiffPct > 0 ? "speedometer reads low" : "speedometer reads high",
            strong: true,
          });
        }
        if (!same) {
          rows.push({
            label: "Odometer adds 10,000 " + dist,
            value: commas(c.actualPer10k) + " " + dist + " driven",
            note: c.diameterDiffPct > 0 ? "odometer under-counts" : "odometer over-counts",
          });
        }
        var pct = Math.abs(c.diameterDiffPct);
        var verdict = pct <= 3
          ? { tone: "ok", text: "Within 3% of your current diameter. That is the usual limit for keeping the speedometer, ABS and traction control happy." }
          : { tone: "warn", text: "More than 3% from your current diameter (" + signed(c.diameterDiffPct, 1) + "%). Expect speedometer error, and check clearance, gearing and ABS before buying." };
        var notes = [
          "Sizes are nominal. Real tires vary by brand and model, and truck sizes most of all: many 35s measure about 34.5 in. The maker's spec sheet has the exact figure.",
          "The speed figures compare new against current, so they assume your speedometer is right today. Many factory speedometers already read a little high.",
        ];
        if (c.widthDiffMm) {
          notes.push("Changing width? Check the new tire's approved rim width range against your wheel, and the wheel offset calculator for fender and strut clearance.");
        }
        if (a.flotation !== b.flotation) {
          notes.push("Metric and flotation sizes are measured differently, so treat a small difference between them as a tie.");
        }
        return { rows: rows, verdict: verdict, svg: tireDrawing(a, b), notes: notes };
      },
    },

    "wheel-offset": {
      title: "Wheel offset and fitment",
      creditHref: "https://www.ryvve.app/tools/wheel-offset-calculator",
      modes: [
        { id: "et", label: "Offset (ET)" },
        { id: "bs", label: "Backspacing" },
      ],
      resetOnMode: true,
      groups: [
        {
          legend: "Current wheel",
          fields: [
            { id: "ow", label: "Width", type: "number", value: "8", suffix: "in" },
            { id: "oo", mode: "et", label: "Offset (ET)", type: "number", value: "45", suffix: "mm", signed: true },
            { id: "ob", mode: "bs", label: "Backspacing", type: "number", value: "5.75", suffix: "in" },
            { id: "ot", label: "Tire", type: "text", value: "", placeholder: "245/40R18", optional: true },
          ],
        },
        {
          legend: "New wheel",
          fields: [
            { id: "nw", label: "Width", type: "number", value: "9", suffix: "in" },
            { id: "no", mode: "et", label: "Offset (ET)", type: "number", value: "35", suffix: "mm", signed: true },
            { id: "nb", mode: "bs", label: "Backspacing", type: "number", value: "4.5", suffix: "in" },
            { id: "nt", label: "Tire", type: "text", value: "", placeholder: "265/35R18", optional: true },
            { id: "sp", label: "Spacer", type: "number", value: "", suffix: "mm", placeholder: "0", optional: true },
          ],
        },
        {
          fields: [
            { id: "gap", label: "Room to fender now", type: "number", value: "", suffix: "mm", placeholder: "measure it", optional: true, wide: true, hint: "Optional. Gap between the widest point of your current wheel and tire and the fender lip. Add it to see whether the new setup sits flush. Tire sizes are optional too, and make the answer much better." },
          ],
        },
      ],
      compute: function (v, ctx) {
        var bs = ctx.mode === "bs";
        var oOff = bs ? offsetFromBackspacing(v.ow, v.ob) : num(v.oo);
        var nOff = bs ? offsetFromBackspacing(v.nw, v.nb) : num(v.no);
        var o = wheelSpec(v.ow, oOff, 0);
        var n = wheelSpec(v.nw, nOff, v.sp);
        if (!o || !n) {
          return { empty: bs
            ? "Enter a width and a backspacing, both in inches, for both wheels."
            : "Enter a width in inches and an offset in mm for both wheels." };
        }
        var ot = tireWidthInput(v.ot), nt = tireWidthInput(v.nt);
        var haveTires = !!(ot && nt);
        var gapIn = num(v.gap);
        var c = compareWheels(o, n, {
          fenderGapMm: gapIn,
          oldTireMm: haveTires ? ot.widthMm : null,
          newTireMm: haveTires ? nt.widthMm : null,
        });
        var mm = function (x) { return fx(Math.abs(x), 0) + " mm"; };
        var move = function (x, out, inn) {
          return Math.round(x) === 0 ? "No change" : mm(x) + (x > 0 ? out : inn);
        };
        var inches = function (x) { return fx(Math.abs(x) / MM_PER_IN, 2) + " in"; };
        var et = function (x) { var r = Math.round(x); return "ET" + (r < 0 ? "\u2212" + -r : r); };
        var rows = [];
        if (haveTires) {
          rows.push({ label: "Tire sidewall, fender side", value: move(c.tireOuterChangeMm, " further out", " further in"), note: inches(c.tireOuterChangeMm), strong: true });
          rows.push({ label: "Tire sidewall, suspension side", value: move(c.tireInnerChangeMm, " closer to the strut", " more clearance"), note: inches(c.tireInnerChangeMm), strong: true });
        }
        rows.push({ label: "Wheel lip, fender side", value: move(c.pokeChangeMm, " further out", " further in"), note: inches(c.pokeChangeMm), strong: !haveTires });
        rows.push({ label: "Wheel lip, suspension side", value: move(c.innerChangeMm, " closer to the strut", " more clearance"), note: inches(c.innerChangeMm), strong: !haveTires });
        rows.push({ label: "Offset", value: et(o.effectiveOffsetMm) + " \u2192 " + et(n.effectiveOffsetMm), note: n.spacerMm > 0 ? "new wheel includes the " + trimNum(n.spacerMm, 1) + " mm spacer" : null });
        rows.push({ label: "Backspacing", value: fx(o.backspacingIn, 2) + " \u2192 " + fx(n.backspacingIn, 2) + " in" });
        rows.push({ label: "Track width", value: signed(c.trackChangeMm, 0) + " mm", note: "both sides together" });
        rows.push({
          label: "Scrub radius",
          value: Math.round(c.scrubChangeMm) === 0 ? "No change" : signed(c.scrubChangeMm, 0) + " mm",
          note: Math.round(c.scrubChangeMm) === 0 ? null : "wheel centreline moves " + (c.scrubChangeMm > 0 ? "outward" : "inward"),
        });
        if (haveTires && ot.tire && nt.tire) {
          var dd = nt.tire.diameterIn - ot.tire.diameterIn;
          if (Math.abs(dd) >= 0.05) {
            rows.push({ label: "Tire height", value: signed(dd, 1) + " in", note: signed(dd / 2, 2) + " in at the top of the arch and at the strut" });
          }
        }

        var outward = haveTires ? c.tireOuterChangeMm : c.pokeChangeMm;
        var inward = haveTires ? c.tireInnerChangeMm : c.innerChangeMm;
        var what = haveTires ? "tire" : "wheel";
        var verdict;
        if (c.fenderRoomMm != null) {
          var room = c.fenderRoomMm;
          rows.push({
            label: "Room to fender, new setup",
            value: room >= 0 ? fx(room, 0) + " mm left" : fx(-room, 0) + " mm past the fender",
            strong: true,
          });
          if (room > 0.5) {
            rows.push({ label: "Extra spacer to sit flush", value: fx(room, 0) + " mm", note: n.spacerMm > 0 ? "on top of the " + trimNum(n.spacerMm, 1) + " mm entered" : null });
          }
          verdict = room < -0.5
            ? { tone: "warn", text: "The new " + what + " sits " + fx(-room, 0) + " mm past your fender. Expect rubbing unless you roll or pull the fender, add camber or pick a higher offset." }
            : room <= 3
            ? { tone: "ok", text: "About flush with the fender. Suspension travel and steering lock still matter, so test fit before you buy." }
            : { tone: "ok", text: "Tucked " + fx(room, 0) + " mm inside the fender. A " + fx(room, 0) + " mm spacer would bring it flush." };
        } else if (inward > 10) {
          verdict = { tone: "warn", text: "The " + what + " moves " + mm(inward) + " toward the suspension. Check strut, spring perch and brake line clearance." };
        } else if (outward > 15) {
          verdict = { tone: "warn", text: "The " + what + " moves " + mm(outward) + " toward the fender. Measure your fender gap and add it above to see if it clears." };
        } else {
          verdict = { tone: "ok", text: "A modest change both sides. Measure your fender gap and add it above for a flush check." };
        }

        var notes = [];
        if (!haveTires) {
          notes.push("Add both tire sizes. A wider tire's sidewall usually reaches the fender or strut before the rim does, so the wheel-only numbers can look safer than they are.");
        } else {
          notes.push("Tire width is the nominal section width. A tire grows about 5 mm wider for every extra half inch of rim width, and brands vary.");
        }
        if (n.spacerMm > 0) {
          notes.push(n.spacerMm <= 5
            ? "A slip-on spacer this thin usually works with the stock studs or bolts. Check each one still gets at least 7 full turns."
            : n.spacerMm < 15
            ? "A spacer this thick needs longer studs or bolts. Aim for thread engagement at least equal to the stud diameter, about 7 full turns."
            : "At this thickness use a bolt-on spacer with its own studs, torqued to spec.");
          notes.push("Use hub-centric spacers so the wheel centres on the hub, not on the studs.");
        }
        if (Math.abs(c.scrubChangeMm) >= 15) {
          notes.push("Moving the wheel centreline " + mm(c.scrubChangeMm) + " changes the scrub radius. That can add steering kickback and tramlining, and it loads the wheel bearings more.");
        }
        notes.push("Not checked here: bolt pattern and centre bore, which must match your hub (or use hub-centric rings), and brake caliper clearance, which depends on the wheel's spoke shape.");

        var widest = haveTires ? Math.max(o.outerMm, ot.widthMm / 2 - o.effectiveOffsetMm) : o.outerMm;
        return {
          rows: rows,
          verdict: verdict,
          notes: notes,
          svg: wheelDrawing(o, n, c.fenderRoomMm != null ? widest + gapIn : null, haveTires ? ot.widthMm : null, haveTires ? nt.widthMm : null),
        };
      },
    },

    "gear-ratio": {
      title: "Gear ratio and regear",
      creditHref: "https://www.ryvve.app/tools/gear-ratio-calculator",
      groups: [
        {
          fields: [
            { id: "a", label: "Stock tire", type: "text", value: "265/70R17", placeholder: "265/70R17 or 31.6" },
            { id: "b", label: "New tire", type: "text", value: "35x12.50R17", placeholder: "35x12.50R17 or 34.5" },
            { id: "axle", label: "Axle ratio now", type: "number", value: "3.73" },
            { id: "top", label: "Top gear ratio", type: "number", value: "0.75", hint: "Your transmission's highest gear. Use 1.00 if you are not sure." },
            { id: "speed", label: "Cruise speed", type: "number", value: "70", unit: "speed" },
          ],
        },
        {
          legend: "For crawl ratio (optional)",
          fields: [
            { id: "first", label: "First gear ratio", type: "number", value: "", placeholder: "4.71", optional: true },
            { id: "low", label: "Transfer case low", type: "number", value: "", placeholder: "2.72", optional: true },
          ],
        },
      ],
      compute: function (v, ctx) {
        var a = parseTire(v.a, true), b = parseTire(v.b, true);
        var axle = num(v.axle);
        if (!a || !b || !(axle > 0)) {
          return { empty: "Enter both tires (a size, or a measured diameter in inches) and your axle ratio." };
        }
        var speed = num(v.speed);
        var mph = ctx.metric ? speed / KM_PER_MI : speed;
        var r = regear(a.diameterIn, b.diameterIn, axle, num(v.top), mph, { firstGear: v.first, lowRange: v.low });
        var same = Math.abs(r.suggestedRatio - axle) < 0.005;
        var rows = [
          { label: "Gears feel like", value: fx(r.effectiveRatio, 2), note: "was " + fx(axle, 2) + " on stock tires", strong: true },
          {
            label: "Ratio for the stock feel",
            value: fx(r.idealRatio, 2),
            note: "closest common gear set: " + fx(r.suggestedRatio, 2) + (r.shorterRatio ? "; one step shorter: " + fx(r.shorterRatio, 2) : ""),
            strong: true,
          },
        ];
        if (r.rpmStock != null) {
          var at = " at " + trimNum(speed, 0) + " " + ctx.speedUnit;
          rows.push({ label: "RPM" + at + ", stock", value: commas(r.rpmStock) });
          rows.push({ label: "RPM" + at + ", new tires", value: commas(r.rpmNow), note: signed(r.rpmNow - r.rpmStock, 0) + " rpm" });
          if (!same) rows.push({ label: "RPM" + at + ", " + fx(r.suggestedRatio, 2) + " gears", value: commas(r.rpmRegeared) });
          rows.push({
            label: "True speed at " + trimNum(speed, 0) + " " + ctx.speedUnit + " indicated",
            value: fx(ctx.metric ? r.actualSpeedMph * KM_PER_MI : r.actualSpeedMph, 1) + " " + ctx.speedUnit,
            note: "until the speedometer is recalibrated",
          });
        }
        if (r.crawlStock != null) {
          rows.push({ label: "Crawl ratio, stock", value: fx(r.crawlStock, 1) + " : 1", note: "feels like " + fx(r.crawlEffectiveNow, 1) + " on the new tires" });
          if (!same) rows.push({ label: "Crawl ratio, " + fx(r.suggestedRatio, 2) + " gears", value: fx(r.crawlRegeared, 1) + " : 1" });
        }
        var pct = Math.abs(r.changePct);
        var verdict = pct < 4 || same
          ? { tone: "ok", text: "A " + fx(pct, 1) + "% tire change. Most vehicles drive fine on the current gears." }
          : pct < 9
          ? { tone: "ok", text: "A " + fx(pct, 1) + "% tire change. You will feel it pulling away and on hills. " + fx(r.suggestedRatio, 2) + " gears bring back the stock feel." }
          : { tone: "warn", text: "A " + fx(pct, 1) + "% tire change. That is a big loss of leverage. Plan on " + fx(r.suggestedRatio, 2) + " gears" + (r.shorterRatio ? ", or " + fx(r.shorterRatio, 2) + " if you tow, carry weight or wheel." : ".") };
        return {
          rows: rows,
          verdict: verdict,
          notes: [
            "Tire sizes are nominal. For a tighter answer measure your mounted tire and enter the diameter: many 35s stand about 34.5 in.",
            "RPM assumes a manual in top gear or a locked torque converter. Real cruise RPM runs a few percent higher, because a loaded tire rolls smaller than its size says.",
            "Which ratios exist depends on your axle, so check what is made for it. On a 4x4 the front and rear must match.",
            "On most trucks a regear changes the speedometer reading as well as the tires do. Have it recalibrated once both are done.",
          ],
        };
      },
    },

    "quarter-mile": {
      title: "Quarter mile, 0-60 and horsepower",
      creditHref: "https://www.ryvve.app/tools/0-60-calculator",
      modes: [
        { id: "predict", label: "From horsepower" },
        { id: "slip", label: "From a time slip" },
      ],
      groups: [
        {
          fields: [
            { id: "hp", mode: "predict", label: "Horsepower", type: "number", value: "400", suffix: "hp" },
            { id: "pw", mode: "predict", label: "Measured at the", type: "select", value: "crank", options: [["crank", "Crank (rated)"], ["wheel", "Wheels (dyno)"]] },
            { id: "w", label: "Weight with driver", type: "number", value: "3500", unit: "weight" },
            { id: "dt", label: "Drivetrain", type: "select", value: "rwd", options: [["rwd", "RWD"], ["awd", "AWD"], ["fwd", "FWD"]] },
            { id: "trap", mode: "slip", label: "Trap speed", type: "number", value: "", unit: "speed", placeholder: "110", optional: true },
            { id: "et", mode: "slip", label: "Quarter mile ET", type: "number", value: "", suffix: "s", placeholder: "12.5", optional: true },
          ],
        },
        {
          legend: "Track elevation (optional)",
          fields: [
            { id: "elev", label: "Elevation", type: "number", value: "", unit: "elev", placeholder: "0", optional: true },
            { id: "ind", label: "Engine", type: "select", value: "na", options: [["na", "Naturally aspirated"], ["boost", "Turbo or supercharged"]] },
          ],
        },
      ],
      compute: function (v, ctx) {
        var toLb = ctx.metric ? 2.20462 : 1;
        var spd = function (mph) { return fx(ctx.metric ? mph * KM_PER_MI : mph, 1) + " " + ctx.speedUnit; };
        var dt = v.dt || "rwd";
        var lossPct = Math.round(DRIVETRAIN_LOSS[dt] * 100);
        var elevFt = num(v.elev);
        if (ctx.metric) elevFt = elevFt * FT_PER_M;
        var boosted = v.ind === "boost";
        var useElev = elevFt > 0 && !boosted;
        var alt = altitudeFactors(useElev ? elevFt : 0);
        var w = num(v.w) * toLb;
        var notes = [];
        var altNote = function () {
          if (useElev) {
            notes.push("Altitude uses NHRA's correction for Denver (5,800 ft), scaled to your elevation. Hot or humid weather takes more on top.");
          } else if (elevFt > 0 && boosted) {
            notes.push("No altitude correction applied. Turbo and supercharged engines hold most of their power at elevation, and by how much depends on the setup.");
          }
        };

        if (ctx.mode === "slip") {
          var trap = num(v.trap);
          if (ctx.metric) trap = trap / KM_PER_MI;
          var e = useElev ? elevFt : 0;
          var byTrap = hpFromTrap(w, trap, e);
          var byEt = hpFromEt(w, num(v.et), e);
          var byEtStreet = hpFromEtStreet(w, num(v.et), e);
          if (byTrap == null && byEt == null) {
            return { empty: "Enter your weight and a trap speed, an ET, or both." };
          }
          var rows = [];
          var atSea = useElev ? " (sea level equivalent)" : "";
          if (byTrap != null) {
            rows.push({ label: "Crank horsepower from trap speed" + atSea, value: commas(byTrap) + " hp", note: "about " + commas(wheelFromCrank(byTrap, dt)) + " hp at the wheels", strong: true });
          }
          if (byEt != null) {
            rows.push({ label: "Crank horsepower from ET" + atSea, value: commas(byEt) + " to " + commas(byEtStreet) + " hp", note: "hooked launch to street launch", strong: true });
          }
          if (useElev && byTrap != null) {
            rows.push({ label: "Making at this elevation", value: commas(byTrap * alt.power) + " hp", note: fx((1 - alt.power) * 100, 0) + "% down on sea level" });
          }
          notes.push("Trust the trap speed figure. Trap speed follows power; ET follows traction, so the ET figure is a range.");
          notes.push("Wheel horsepower uses a rule of thumb for drivetrain loss: " + lossPct + "% for " + dt.toUpperCase() + ". Real cars run from about 10% to 25%.");
          altNote();
          notes.push("Use race weight: the car as it ran, with driver and fuel.");
          var t = byTrap != null && byEtStreet != null && byEtStreet < byTrap * 0.92
            ? "Even the street-launch ET figure is under the trap figure. The car is making more power than it is putting down: look at traction, launch and shifts."
            : "Crank horsepower estimate from weight and the slip.";
          return { rows: rows, verdict: { tone: "ok", text: t }, notes: notes };
        }

        var hpIn = num(v.hp);
        var atWheels = v.pw === "wheel";
        var hpCrank = atWheels ? crankFromWheel(hpIn, dt) : hpIn;
        var r = quarterMile(hpCrank, w, dt, { elevationFt: useElev ? elevFt : 0 });
        if (!r) return { empty: "Enter horsepower and weight." };
        var out = [
          { label: "Quarter mile", value: fx(r.et, 1) + " to " + fx(r.etStreet, 1) + " s", note: "drag launch to street launch", strong: true },
          { label: "Trap speed", value: spd(r.trapMph), note: "the steadier number", strong: true },
          { label: "0-60 mph", value: fx(r.zeroSixty, 1) + " s", note: "give or take half a second" },
          { label: "Eighth mile", value: fx(r.eighthEt, 1) + " to " + fx(r.eighthEtStreet, 1) + " s" },
          atWheels
            ? { label: "Crank horsepower", value: commas(hpCrank) + " hp", note: "from " + commas(hpIn) + " at the wheels, " + lossPct + "% loss" }
            : { label: "At the wheels", value: commas(wheelFromCrank(hpCrank, dt)) + " hp", note: lossPct + "% drivetrain loss, " + dt.toUpperCase() },
          { label: "Power to weight", value: ctx.metric ? fx(r.lbPerHp / 2.20462, 2) + " kg per hp" : fx(r.lbPerHp, 1) + " lb per hp" },
        ];
        if (useElev) {
          out.push({ label: "Power at this elevation", value: commas(hpCrank * alt.power) + " hp", note: fx((1 - alt.power) * 100, 0) + "% down on sea level" });
        }
        notes.push("The quick end of the ET range assumes slicks or a launch that hooks. The slow end is a typical street tire launch. Trap speed barely moves with traction.");
        notes.push("Drivetrain loss is a rule of thumb: about 13% FWD, 15% RWD, 20% AWD. Real cars run from about 10% to 25%.");
        altNote();
        notes.push("These are fits to piston engine cars. Electric cars and very high power cars launch differently and fall outside them.");
        return {
          rows: out,
          verdict: { tone: "ok", text: "Estimates from power and weight alone. Tires, gearing, weather and the driver decide the real slip." },
          notes: notes,
        };
      },
    },

    engine: {
      title: "Compression ratio and displacement",
      creditHref: "https://www.ryvve.app/tools",
      modes: [
        { id: "in", label: "Inches" },
        { id: "mm", label: "Millimetres" },
      ],
      resetOnMode: true,
      groups: [
        {
          fields: [
            { id: "bore", label: "Bore", type: "number", value: { in: "4.000", mm: "86" }, unit: "bore" },
            { id: "stroke", label: "Stroke", type: "number", value: { in: "3.480", mm: "86" }, unit: "bore" },
            { id: "cyl", label: "Cylinders", type: "number", value: { in: "8", mm: "4" } },
          ],
        },
        {
          legend: "For compression ratio",
          fields: [
            { id: "chamber", label: "Chamber volume", type: "number", value: { in: "64", mm: "50" }, suffix: "cc" },
            { id: "piston", label: "Piston dish (+) or dome (\u2212)", type: "number", value: { in: "5", mm: "0" }, suffix: "cc", signed: true, hint: "Count valve reliefs as dish." },
            { id: "gt", label: "Gasket thickness", type: "number", value: { in: "0.041", mm: "1.0" }, unit: "bore", hint: "Compressed thickness." },
            { id: "gb", label: "Gasket bore", type: "number", value: { in: "4.100", mm: "87" }, unit: "bore" },
            { id: "deck", label: "Deck clearance", type: "number", value: { in: "0.025", mm: "0" }, unit: "bore", signed: true, hint: "How far the piston sits below the deck at top dead centre. Negative if it sits above." },
          ],
        },
        {
          legend: "For dynamic compression (optional)",
          fields: [
            { id: "rod", label: "Rod length", type: "number", value: { in: "5.700", mm: "" }, unit: "bore", placeholder: "centre to centre", optional: true },
            { id: "ivc", label: "Intake closes", type: "number", value: { in: "62", mm: "" }, suffix: "\u00b0 ABDC", placeholder: "62", optional: true, hint: "Degrees after bottom dead centre, from the cam card's advertised (seat to seat) timing. If the card only gives timing at 0.050 in lift, add about 15\u00b0." },
          ],
        },
      ],
      compute: function (v, ctx) {
        var r = engine({
          unit: ctx.mode, bore: v.bore, stroke: v.stroke, cylinders: v.cyl,
          chamberCc: v.chamber, pistonCc: v.piston, gasketThickness: v.gt, gasketBore: v.gb, deck: v.deck,
          rodLength: v.rod, ivcAbdc: v.ivc,
        });
        if (!r) return { empty: "Enter bore, stroke and the number of cylinders." };
        var rows = [];
        if (r.compressionRatio != null) {
          rows.push({ label: "Static compression ratio", value: fx(r.compressionRatio, 2) + " : 1", strong: true });
        }
        if (r.dynamicRatio != null) {
          rows.push({
            label: "Dynamic compression ratio",
            value: fx(r.dynamicRatio, 2) + " : 1",
            note: "effective stroke " + (ctx.mode === "mm" ? fx(r.effectiveStrokeIn * MM_PER_IN, 1) + " mm" : fx(r.effectiveStrokeIn, 3) + " in"),
            strong: true,
          });
        }
        rows.push({ label: "Displacement", value: fx(r.displacementL, 2) + " L", note: commas(r.displacementCc) + " cc \u00b7 " + fx(r.displacementCi, 1) + " cu in", strong: true });
        if (r.clearanceCc != null) {
          rows.push({ label: "Clearance volume", value: fx(r.clearanceCc, 1) + " cc", note: "per cylinder at top dead centre" });
        }
        rows.push({ label: "Swept volume per cylinder", value: fx(r.sweptCcPerCyl, 1) + " cc" });
        rows.push({ label: "Bore to stroke", value: fx(r.boreStrokeRatio, 2), note: r.boreStrokeRatio > 1.02 ? "oversquare" : r.boreStrokeRatio < 0.98 ? "undersquare" : "square" });
        if (r.rodRatio != null) rows.push({ label: "Rod to stroke", value: fx(r.rodRatio, 2) });
        var d = r.dynamicRatio;
        var verdict = r.compressionRatio == null
          ? { tone: "ok", text: "Add the chamber volume to get the compression ratio." }
          : d == null
          ? { tone: "ok", text: "Static ratio only. Add rod length and the intake closing point to see the dynamic ratio, which is what decides the fuel you need." }
          : d > 8.5
          ? { tone: "warn", text: "A dynamic ratio above about 8.5:1 is usually more than pump premium tolerates. Plan on race fuel or E85, a cam that closes the intake later, or less static compression." }
          : d >= 7.5
          ? { tone: "ok", text: "In the 7.5 to 8.5:1 dynamic band most builders aim for on pump premium. Aluminium heads and tight quench sit at the top of it, iron heads lower." }
          : { tone: "ok", text: "Under about 7.5:1 dynamic. Easy on fuel, but it can feel soft low down. More static compression or an earlier intake closing would sharpen it." };
        return {
          rows: rows,
          verdict: verdict,
          notes: [
            "Measure chamber and piston volumes when you can. Catalogue figures are nominal, and milling the heads or decking the block changes them.",
            "Enter the bore as it is now, after any overbore.",
            "The dynamic ratio is a guide for naturally aspirated engines. It ignores boost, and octane tolerance also depends on chamber design, quench, timing and intake temperature.",
          ],
        };
      },
    },
  };

  var ALIASES = {
    tire: "tire-size", "tire-size-calculator": "tire-size", tyre: "tire-size", "tyre-size": "tire-size",
    offset: "wheel-offset", "wheel-offset-calculator": "wheel-offset", fitment: "wheel-offset",
    gear: "gear-ratio", regear: "gear-ratio", "gear-ratio-calculator": "gear-ratio",
    "0-60": "quarter-mile", "0-60-calculator": "quarter-mile", horsepower: "quarter-mile", performance: "quarter-mile",
    compression: "engine", "compression-ratio": "engine", displacement: "engine",
  };

  /* ------------------------------------------------------------------ *
   * UI
   * ------------------------------------------------------------------ */

  var CSS = [
    ":host{display:block;font-family:inherit;color-scheme:light dark;--ry-accent:#CE4A52}",
    ".ry{--bg:#ffffff;--fg:#18181b;--muted:#5f6068;--line:#e4e4e7;--tile:#f6f6f7;--field:#ffffff;--old:#8a8a93;--okbg:#eef7f0;--okfg:#1d6b35;--warnbg:#fdf3e3;--warnfg:#8a5300;",
    "box-sizing:border-box;max-width:680px;margin:0 auto;padding:20px;border:1px solid var(--line);border-radius:12px;background:var(--bg);color:var(--fg);font-size:16px;line-height:1.45;text-align:left}",
    ".ry.dark{--bg:#18181b;--fg:#f4f4f5;--muted:#a1a1aa;--line:#2f2f35;--tile:#222226;--field:#0f0f11;--old:#8d8d96;--okbg:#16281c;--okfg:#8fd6a4;--warnbg:#2c2212;--warnfg:#f0c070}",
    "@media (prefers-color-scheme:dark){.ry.auto{--bg:#18181b;--fg:#f4f4f5;--muted:#a1a1aa;--line:#2f2f35;--tile:#222226;--field:#0f0f11;--old:#8d8d96;--okbg:#16281c;--okfg:#8fd6a4;--warnbg:#2c2212;--warnfg:#f0c070}}",
    ".ry *{box-sizing:border-box}",
    ".ry h3{margin:0 0 14px;font:inherit;font-size:20px;font-weight:700;line-height:1.2;color:var(--fg)}",
    ".modes{display:inline-flex;gap:4px;padding:4px;margin:0 0 14px;border-radius:999px;background:var(--tile)}",
    ".modes button{appearance:none;border:0;background:transparent;color:var(--muted);font:inherit;font-size:14px;font-weight:600;padding:8px 14px;border-radius:999px;cursor:pointer;min-height:36px}",
    ".modes button[aria-pressed=true]{background:var(--ry-accent);color:#fff}",
    "fieldset{border:0;padding:0;margin:0 0 14px;min-width:0}",
    "legend{padding:0;margin:0 0 8px;font-size:13px;font-weight:700;letter-spacing:.04em;text-transform:uppercase;color:var(--muted)}",
    ".grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:12px}",
    "label{display:block;font-size:14px;font-weight:600;margin:0 0 4px;color:var(--fg)}",
    ".in{display:flex;align-items:center;border:1px solid var(--line);border-radius:8px;background:var(--field)}",
    ".in:focus-within{border-color:var(--ry-accent);box-shadow:0 0 0 3px color-mix(in srgb,var(--ry-accent) 25%,transparent)}",
    ".in input,.in select{flex:1;min-width:0;width:100%;border:0;background:transparent;color:var(--fg);font:inherit;font-size:16px;padding:10px 12px;min-height:44px;outline:0;border-radius:8px}",
    ".in span{padding:0 12px 0 0;font-size:14px;color:var(--muted);white-space:nowrap}",
    ".field.wide{grid-column:1/-1}",
    ".field.wide .in{max-width:240px}",
    ".hint{margin:4px 0 0;font-size:12.5px;color:var(--muted)}",
    ".out{margin-top:6px}",
    ".draw{margin:4px 0 12px}",
    ".draw svg{display:block;width:100%;max-width:420px;height:auto;margin:0 auto}",
    "svg text{font-family:inherit;font-size:11px;fill:var(--muted)}",
    "svg .ground,svg .hubline{stroke:var(--muted);stroke-width:1;stroke-dasharray:3 3}",
    "svg .fender{stroke:var(--warnfg);stroke-width:2}",
    "svg .is-old .tire{fill:none;stroke:var(--old);stroke-width:7}",
    "svg .is-new .tire{fill:none;stroke:var(--ry-accent);stroke-width:7}",
    "svg .rim{fill:none;stroke:var(--muted);stroke-width:1.5}",
    "svg .hub{fill:var(--muted)}",
    "svg .is-old .barrel{fill:var(--old);opacity:.55}",
    "svg .is-new .barrel{fill:var(--ry-accent);opacity:.85}",
    "svg .tirebar{fill:var(--old);opacity:.28}",
    "svg .is-new .tirebar{fill:var(--ry-accent);opacity:.3}",
    ".notes-h{margin:14px 0 4px;font-size:12.5px;font-weight:700;letter-spacing:.04em;text-transform:uppercase;color:var(--muted)}",
    ".notes{margin:0;padding:0 0 0 18px;font-size:13.5px;line-height:1.5;color:var(--muted)}",
    ".notes li{margin:0 0 4px}",
    ".verdict{margin:0 0 12px;padding:12px 14px;border-radius:8px;font-size:14.5px;font-weight:600}",
    ".verdict.ok{background:var(--okbg);color:var(--okfg)}",
    ".verdict.warn{background:var(--warnbg);color:var(--warnfg)}",
    ".empty{margin:0;padding:14px;border-radius:8px;background:var(--tile);color:var(--muted);font-size:14.5px}",
    "dl{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:8px;margin:0}",
    "dl div{padding:12px 14px;border-radius:8px;background:var(--tile)}",
    "dt{font-size:12.5px;color:var(--muted);margin:0 0 2px}",
    "dd{margin:0;font-size:17px;font-weight:700;font-variant-numeric:tabular-nums;color:var(--fg)}",
    "dd small{display:block;font-size:12.5px;font-weight:400;color:var(--muted)}",
    "dl div.strong dd{font-size:20px}",
    ".foot{display:flex;flex-wrap:wrap;gap:6px 14px;justify-content:space-between;align-items:center;margin-top:14px;font-size:12.5px;color:var(--muted)}",
    ".foot ::slotted(a){color:var(--muted);text-decoration:underline}",
    "@media (max-width:420px){.ry{padding:16px}.grid{grid-template-columns:1fr 1fr}dl{grid-template-columns:1fr}}",
  ].join("\n");

  var uid = 0;

  function h(tag, attrs, kids) {
    var el = document.createElement(tag);
    for (var k in attrs) {
      if (attrs[k] == null || attrs[k] === false) continue;
      if (k === "class") el.className = attrs[k];
      else if (k === "text") el.textContent = attrs[k];
      else el.setAttribute(k, attrs[k]);
    }
    (kids || []).forEach(function (c) {
      if (c) el.appendChild(c);
    });
    return el;
  }

  // Tag the credit link with the site's own hostname so Ryvve can tell which
  // sites send readers. Only the href changes: nothing is sent anywhere and
  // nothing about the reader is read. The pasted HTML keeps its clean link.
  function tagCredit(a, via) {
    try {
      var u = new URL(a.getAttribute("href"), location.href);
      if (!/(^|\.)ryvve\.app$/.test(u.hostname)) return;
      if (u.searchParams.has("utm_source")) return;
      u.searchParams.set("utm_source", location.hostname || "embed");
      u.searchParams.set("utm_medium", "embed");
      u.searchParams.set("utm_campaign", via === "wp-plugin" ? "wp_plugin" : "calculator_embed");
      a.setAttribute("href", u.toString());
    } catch (e) {
      // Leave the link as it was.
    }
  }

  function resolveType(raw) {
    var t = String(raw || "").trim().toLowerCase();
    if (CALCS[t]) return t;
    return ALIASES[t] || null;
  }

  function mount(host) {
    if (!host || host.__ryvveMounted) return;
    var type = resolveType(host.getAttribute("data-ryvve-calc"));
    if (!type) return;
    host.__ryvveMounted = true;
    var def = CALCS[type];
    var theme = (host.getAttribute("data-theme") || "auto").toLowerCase();
    if (theme !== "light" && theme !== "dark") theme = "auto";
    var metric = (host.getAttribute("data-units") || "us").toLowerCase() === "metric";
    var accent = host.getAttribute("data-accent");
    var showTitle = (host.getAttribute("data-title") || "").toLowerCase() !== "off";
    var creditLink = host.querySelector("a[href]");
    var hasCredit = !!creditLink;
    if (creditLink) tagCredit(creditLink, host.getAttribute("data-via"));

    var shadow = host.attachShadow ? host.attachShadow({ mode: "open" }) : host;
    var style = document.createElement("style");
    style.textContent = CSS;
    shadow.appendChild(style);
    if (accent && /^#[0-9a-f]{3,8}$/i.test(accent.trim())) {
      host.style.setProperty("--ry-accent", accent.trim());
    }

    var state = {};
    var mode = def.modes ? def.modes[0].id : null;
    if (type === "engine" && metric) mode = "mm";
    var id = "ryc" + ++uid;
    var rootEl = h("div", { class: "ry " + theme });
    if (showTitle) rootEl.appendChild(h("h3", { text: def.title }));

    var formEl = h("div", { class: "form" });
    var outEl = h("div", { class: "out", "aria-live": "polite" });
    var modeBtns = [];

    function unitLabel(f) {
      if (f.unit === "speed") return metric ? "km/h" : "mph";
      if (f.unit === "weight") return metric ? "kg" : "lb";
      if (f.unit === "bore") return mode === "mm" ? "mm" : "in";
      if (f.unit === "elev") return metric ? "m" : "ft";
      return f.suffix || null;
    }
    function defaultValue(f) {
      var v = f.value;
      if (v && typeof v === "object") return v[mode] != null ? v[mode] : "";
      if (f.unit === "speed" && metric && v) return String(Math.round((Number(v) * KM_PER_MI) / 10) * 10);
      if (f.unit === "weight" && metric && v) return String(Math.round(Number(v) / 2.20462 / 10) * 10);
      return v == null ? "" : v;
    }

    function buildForm(resetDefaults) {
      formEl.textContent = "";
      def.groups.forEach(function (g) {
        if (g.mode && g.mode !== mode) return;
        var grid = h("div", { class: "grid" });
        g.fields.forEach(function (f) {
          if (f.mode && f.mode !== mode) return;
          var fid = id + "-" + f.id;
          if (resetDefaults || state[f.id] == null) state[f.id] = defaultValue(f);
          var input;
          if (f.type === "select") {
            input = h("select", { id: fid });
            f.options.forEach(function (o) {
              var opt = h("option", { value: o[0], text: o[1] });
              if (o[0] === state[f.id]) opt.selected = true;
              input.appendChild(opt);
            });
          } else {
            input = h("input", {
              id: fid,
              type: "text",
              inputmode: f.type === "number" ? "decimal" : "text",
              autocomplete: "off",
              autocapitalize: "characters",
              spellcheck: "false",
              placeholder: f.placeholder,
              "aria-describedby": f.hint ? fid + "-h" : null,
            });
            input.value = state[f.id];
          }
          var onChange = function () {
            var val = input.value;
            if (f.type === "number") {
              var clean = val.replace(",", ".").replace(f.signed ? /[^0-9.\-]/g : /[^0-9.]/g, "");
              if (clean !== val) input.value = val = clean;
            }
            state[f.id] = val;
            schedule();
          };
          input.addEventListener("input", onChange);
          input.addEventListener("change", onChange);
          var unit = unitLabel(f);
          grid.appendChild(
            h("div", { class: f.wide ? "field wide" : "field" }, [
              h("label", { for: fid, text: f.label }),
              h("div", { class: "in" }, [input, unit ? h("span", { text: unit }) : null]),
              f.hint ? h("p", { class: "hint", id: fid + "-h", text: f.hint }) : null,
            ])
          );
        });
        formEl.appendChild(
          h("fieldset", null, [g.legend ? h("legend", { text: g.legend }) : null, grid])
        );
      });
    }

    function render() {
      var ctx = { metric: metric, speedUnit: metric ? "km/h" : "mph", mode: mode };
      var res;
      try {
        res = def.compute(state, ctx);
      } catch {
        res = { empty: "Check the numbers you entered." };
      }
      outEl.textContent = "";
      if (!res || res.empty) {
        outEl.appendChild(h("p", { class: "empty", text: (res && res.empty) || "Enter your numbers." }));
        return;
      }
      if (res.svg) outEl.appendChild(h("div", { class: "draw" }, [res.svg]));
      if (res.verdict) outEl.appendChild(h("p", { class: "verdict " + res.verdict.tone, text: res.verdict.text }));
      var dl = h("dl");
      res.rows.forEach(function (r) {
        var dd = h("dd", { text: r.value });
        if (r.note) dd.appendChild(h("small", { text: r.note }));
        dl.appendChild(h("div", { class: r.strong ? "strong" : null }, [h("dt", { text: r.label }), dd]));
      });
      outEl.appendChild(dl);
      if (res.notes && res.notes.length) {
        var ul = h("ul", { class: "notes" });
        res.notes.forEach(function (n) {
          ul.appendChild(h("li", { text: n }));
        });
        outEl.appendChild(h("p", { class: "notes-h", text: "Good to know" }));
        outEl.appendChild(ul);
      }
    }

    var timer = null;
    function schedule() {
      clearTimeout(timer);
      timer = setTimeout(render, 150);
    }

    if (def.modes) {
      var bar = h("div", { class: "modes", role: "group", "aria-label": "Mode" });
      def.modes.forEach(function (m) {
        var b = h("button", { type: "button", text: m.label, "aria-pressed": m.id === mode ? "true" : "false" });
        b.addEventListener("click", function () {
          if (mode === m.id) return;
          mode = m.id;
          modeBtns.forEach(function (x) {
            x.el.setAttribute("aria-pressed", x.id === mode ? "true" : "false");
          });
          // Unit modes swap the example numbers; view modes keep what was typed.
          buildForm(!!def.resetOnMode);
          render();
        });
        modeBtns.push({ id: m.id, el: b });
        bar.appendChild(b);
      });
      rootEl.appendChild(bar);
    }

    buildForm(true);
    rootEl.appendChild(formEl);
    rootEl.appendChild(outEl);
    var foot = h("div", { class: "foot" }, [
      h("span", { text: "Estimates only. Measure and test fit before you buy." }),
    ]);
    if (hasCredit && shadow !== host) foot.appendChild(document.createElement("slot"));
    rootEl.appendChild(foot);
    shadow.appendChild(rootEl);
    render();
  }

  function mountAll(scope) {
    var nodes = (scope || document).querySelectorAll("[data-ryvve-calc]");
    for (var i = 0; i < nodes.length; i++) mount(nodes[i]);
  }

  var api = {
    version: VERSION,
    math: math,
    types: Object.keys(CALCS),
    mount: mount,
    mountAll: mountAll,
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  if (typeof document !== "undefined") {
    if (root.RyvveCalc && root.RyvveCalc.version) {
      // Script included twice: just mount anything new.
      root.RyvveCalc.mountAll();
      return;
    }
    root.RyvveCalc = api;
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", function () { mountAll(); });
    } else {
      mountAll();
    }
  }
})(typeof window !== "undefined" ? window : this);
