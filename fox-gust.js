"use strict";

// One clock drives the loose apple, the fox and the wind.
const gustRelease = 330;
const gustLaunch = 890;
const gustCooldownMs = 5000;

function setupGustScroll(game) {
  game.nextGustAt = 0;
  let lastY, lastTime, distance, triggered;
  const reset = () => {
    lastY = Math.max(0, scrollY);
    lastTime = -Infinity;
    distance = 0;
    triggered = false;
    game.scrollGustUntil = 0;
  };
  reset();
  window.addEventListener("pageshow", reset);
  document.addEventListener("visibilitychange", reset);
  window.addEventListener("scroll", () => {
    const now = performance.now();
    const y = Math.max(0, scrollY);
    const dy = y - lastY;
    const dt = now - lastTime;
    lastY = y;
    lastTime = now;
    game.lastScroll = now;
    if (dt > 260) {
      triggered = false;
      distance = 0;
    }
    if (dy <= 0 || now < game.nextGustAt || document.hidden || calmMotion.matches ||
        game.drag || foxAppleBusy(game)) {
      distance = 0;
      return;
    }
    if (triggered) return;
    // Measure real page travel across wheel, trackpad and touch events.
    // Old motion fades quickly, so slow reading never builds up to a gust.
    distance = dy + distance * Math.exp(-dt / 120);
    if (distance >= 185) {
      triggered = true;
      distance = 0;
      // Scrolling can dismiss the intro one frame before the fox is ready.
      game.scrollGustUntil = now + 300;
    }
  }, { passive: true });
}

function planFoxGust(fox, lane) {
  const { start, width, ground } = lane;
  const { bodyX, scale, facing, stride } = fox;
  const compact = width === lane.viewportWidth;
  // Leave the theme and language controls clear on small screens.
  const direction = compact && width < 560 ? -1 : bodyX < start + width / 2 ? 1 : -1;
  const edge = direction > 0 ? start : start + width;
  const along = (bodyX - edge) * direction;
  const coil = Math.max(76 * scale, along - (compact ? 46 : 40) * scale);
  const margin = compact ? (direction > 0 ? 218 : Math.min(width * .36, 104 * scale)) : 72 * scale;
  const reach = Math.min(width - margin, coil + Math.min(405, width * .62));
  const launchX = edge + direction * coil;
  const catchX = edge + direction * reach;
  const landX = edge + direction * Math.min(width - 64 * scale, reach + 36 * scale);
  const peakScale = scale * (compact ? .76 : 1);
  const lift = Math.min(terrainHeight(catchX, ground) - 85 * peakScale - 6,
    compact ? ground * .37 : Math.min(width * 1.23, ground * (.46 + Math.random() * .10)));
  const distance = Math.hypot(catchX - launchX, lift);
  const catchAt = gustLaunch + clampFoxApple(215 + distance * .41, 315, 515);
  const landAt = catchAt + clampFoxApple(Math.sqrt(lift) * 29, 335, 685);
  return {
    start, width, ground, compact, scale, peakScale, stride, direction, from: bodyX,
    initial: fox, reverse: facing * direction < 0, launchX, catchX, landX, lift,
    catchAt, landAt, end: landAt + 265, age: 0
  };
}

function gustFoxFrame(gust, ground) {
  const { age, direction, reverse, scale, peakScale, from, launchX, catchX, landX,
    lift, catchAt, landAt, end, compact } = gust;
  const phase = (a, b) => introProgress(age, a, b);
  const ease = (a, b) => smoothTurn(phase(a, b));
  const rush = ease(95, gustRelease + 45) * (1 - ease(gustRelease + 45, 645));
  const load = ease(565, gustLaunch - 48) * (1 - ease(gustLaunch - 48, gustLaunch + 60));
  const rise = phase(gustLaunch, catchAt);
  const fall = phase(catchAt, landAt);
  const landing = phase(landAt, end);
  const impact = ease(landAt - 24, landAt + 66) * (1 - ease(landAt + 66, end));
  const bite = ease(catchAt - 28, catchAt + 38) * (1 - ease(catchAt + 38, catchAt + 148));
  const drift = landX - catchX;
  const speed = drift * 1.28 / (landAt - catchAt);
  const skid = drift * .28;

  let x = from + (launchX - from) * ease(gustRelease + 85, gustLaunch - 30) + direction * 5 * scale * rush;
  if (age >= gustLaunch) {
    const duration = catchAt - gustLaunch;
    x = foxArc(launchX, catchX, rise, duration, (catchX - launchX) * 1.69 / duration, speed);
  }
  if (age >= catchAt) {
    x = foxArc(catchX, landX - skid, fall, landAt - catchAt, speed, 2 * skid / (end - landAt)) +
      skid * landing * (2 - landing);
  }
  const height = (1 - (1 - rise) ** 2.26) * (1 - fall * fall * (1.48 - .48 * fall));
  const airborne = smoothTurn(height * 6);
  const size = scale + (peakScale - scale) * height;
  const y = terrainHeight(x, ground) - height * lift;

  // A fast scroll can catch the fox midway through a turn. Finish that
  // movement before following the apple over the shoulder.
  const align = ease(0, gustRelease);
  const turn = (part, delay) => {
    const initial = Math.acos(clampFoxApple(part * direction, -1, 1));
    const ready = reverse ? Math.PI : 0;
    return (initial + (ready - initial) * align) * (1 - ease(gustRelease + delay, 640 + delay));
  };
  const head = turn(gust.initial.facing, 0);
  const torso = turn(gust.initial.torso, 62);
  const tail = turn(gust.initial.tail, 115);
  const spring = ease(gustLaunch - 22, gustLaunch + 90) * (1 - ease(gustLaunch + 90, catchAt + 10));
  const gather = ease(gustLaunch + 90, catchAt) * (1 - ease(catchAt + 25, landAt - 70));
  const dive = ease(catchAt + 15, landAt - 135) * (1 - ease(landAt - 135, landAt + 32));
  const watch = ease(gustRelease - 40, gustRelease + 270) * (1 - ease(catchAt + 5, catchAt + 205));
  const duck = compact && reverse ? ease(355, 525) * (1 - ease(694, 850)) : 0;
  const stride = gust.stride + ease(385, 815) * 2 * Math.PI;
  const step = Math.min(1, Math.abs(launchX - from) / (48 * scale)) * Math.sin(Math.PI * phase(390, 830));
  return {
    x, y, size, stride,
    pose: {
      torso: direction * Math.cos(torso), breadth: Math.sin(torso),
      head: direction * Math.cos(head), headDepth: Math.sin(head), tail: direction * Math.cos(tail),
      lookBack: gust.initial.lookBack * (1 - align) + .65 * Math.sin(torso - head) * align,
      stance: ease(0, 230) - .8 * step,
      flatGround: height > 0, airborne, crouch: .42 * rush + 1.14 * duck + 1.44 * load + 1.13 * impact,
      spring: spring * (compact ? .64 : 1.37), tuck: .58 * gather, dive: .79 * dive,
      headDrop: -5 * watch + 17 * duck + 6 * load + 4 * impact + 3.5 * bite,
      lookUp: watch * (1 - .86 * duck) * (.52 - spring * .27),
      tailSweep: rush * (.42 + .17 * Math.sin(age * .034)) + .44 * load +
        .30 * impact + .09 * Math.sin(height * 8) * airborne
    }
  };
}

function gustFruitFlight(gust, ground, t) {
  const { origin, direction, catchX, lift, peakScale, compact, reverse } = gust;
  const drift = reverse ? smoothTurn(t ** (compact ? 1.42 : 1.1)) : 1 - (1 - t) ** 1.7;
  const flight = t + (compact ? 2.2 : 1.78) * t * (1 - t);
  const aimX = catchX + direction * (39 * peakScale + 3);
  const aimY = terrainHeight(catchX, ground) - lift - 51 * peakScale;
  const x = origin.x + (aimX - origin.x) * drift;
  let y = origin.y + (aimY - origin.y) * flight;
  if (compact) {
    // Let the apple clear the controls before it arcs above their lower edge.
    const beneathControls = smoothTurn((x - gust.width + 195) / 47);
    y += Math.max(0, 58 - .72 * y) * beneathControls;
  }
  return { x, y };
}

function gustFruit(gust, ground, mouth) {
  const { age, direction, catchAt } = gust;
  if (age <= gustRelease || !gust.origin) gust.origin = mouth;
  if (age <= gustRelease || age >= catchAt) return { ...mouth, angle: .16 * (age <= gustRelease && gust.reverse ? -direction : direction) };
  const t = introProgress(age, gustRelease, catchAt);
  const loose = gustFruitFlight(gust, ground, t);
  const bite = smoothTurn(introProgress(age, catchAt - 65, catchAt));
  return {
    x: loose.x + (mouth.x - loose.x) * bite, y: loose.y + (mouth.y - loose.y) * bite,
    scale: gust.origin.scale + (mouth.scale - gust.origin.scale) * t,
    angle: direction * (Math.PI * 2 * (1 - (1 - t) ** 1.7) + .16 * (gust.reverse ? 2 * t - 1 : 1))
  };
}

function paintFoxGust(scene, lane, now) {
  const { apple: game, pet, foreground, daylight } = scene;
  const { start, width, ground } = lane;
  const dt = now - (game.windTick ?? now);
  game.windTick = now;
  // Hidden tabs and time spent playing with the fox don't count as idle time.
  const delta = dt > 0 && dt < 500 ? dt : 0;
  if (calmMotion.matches || ground < 120 || width < 125 || (game.gust &&
      (game.gust.width !== width || game.gust.start !== start || Math.abs(game.gust.ground - ground) > 24))) {
    game.gust = null;
    game.windIn = null;
    return null;
  }
  if (!game.gust) {
    const scrolled = game.scrollGustUntil > now;
    game.windIn ??= (scene.band ? 3750 : 4800) + Math.random() * 1900;
    if (game.drag || game.fetch || game.reclaim || pet?.hovered || pet?.amount > .02) {
      game.scrollGustUntil = 0;
      game.windIn = Math.max(4800, game.windIn);
      return null;
    }
    game.windIn -= delta;
    if (now < game.nextGustAt || (!scrolled && game.windIn > 0)) return null;
    const fox = game.fox;
    if (!fox || fox.bodyX < start || fox.bodyX > start + width) return null;
    game.scrollGustUntil = 0;
    if (game.button.matches(":hover, :focus-visible") || pet?.button.matches(":focus-visible")) {
      game.windIn = Math.max(2400, game.windIn);
      return null;
    }
    if (!scrolled && (fox.facing * fox.tail < .995 || now - game.lastScroll < 900)) return null;
    game.gust = scrolled ? planFoxGust(fox, lane) : planFoxCrossing(fox, lane);
    if (!game.gust) {
      game.windIn = 1100;
      return null;
    }
    game.nextGustAt = now + gustCooldownMs;
  } else {
    game.gust.age += delta;
  }

  const gust = game.gust;
  if (gust.crossing) {
    const fox = paintSideGust(scene, gust, ground);
    if (gust.age >= gust.end) {
      game.gust = null;
      game.windIn = 32000 + Math.random() * 30000;
      resumeFoxRoute(game, lane, now, pet, gust.landX, gust.direction,
        { direction: gust.direction, stride: fox.stride });
    }
    return fox;
  }
  const frame = gustFoxFrame(gust, ground);
  const { x, y, size, stride, pose } = frame;
  const fx = foreground.context;
  fx.save();
  // Once the mobile landscape has scrolled behind the page, briefly bring
  // it back under the fixed navigation, keeping the catch clear of the text.
  if (gust.compact && scrollY > 0) {
    const covered = smoothTurn(scrollY / 90);
    const reveal = smoothTurn(Math.min(gust.age, gust.end - gust.age) / 230) * covered;
    const zoom = 1 - .28 * reveal;
    const top = 56 * reveal;
    const { canvas, band, height } = scene;
    fx.globalAlpha = reveal;
    fx.drawImage(canvas, 0, 0, canvas.width, canvas.height * band / height,
      0, top - ground * (1 - zoom), width, band);
    fx.globalAlpha = 1 - covered + reveal;
    fx.translate(width * (1 - zoom) / 2, top);
    fx.scale(zoom, zoom);
  }
  fx.beginPath();
  fx.rect(start, 0, width, ground + 22);
  fx.clip();
  fx.save();
  fx.font = "700 " + foreground.ascii.font;
  fx.textAlign = "center";
  fx.textBaseline = "middle";
  fx.fillStyle = daylight > .5 ? "#282828" : "#ededeb";
  paintGustAir(fx, gust, ground, foreground.ascii);
  fx.restore();
  const fox = game.drawSprite(x, y - 28 * size, layer =>
    drawFox(layer, x, pose.flatGround ? y : ground, size, stride, pose));
  const apple = gustFruit(gust, ground, heldApplePosition(fox));
  game.drawSprite(apple.x, apple.y, layer => paintApple(layer, apple.x, apple.y, apple.scale, apple.angle));
  fx.restore();

  game.fox = fox;
  game.fruit = apple;
  if (gust.age >= gust.end) {
    game.gust = null;
    game.windIn = 32000 + Math.random() * 30000;
    resumeFoxRoute(game, lane, now, pet, x, gust.direction, { direction: gust.direction, stride });
  }
  return fox;
}

function gustMark(ctx, x, y, glyph, opacity) {
  if (opacity < .04) return;
  ctx.globalAlpha = Math.min(1, opacity);
  ctx.fillText(glyph, x, y);
}

// Sample a flowing curve by the width and height of a character. The local
// slope chooses a glyph, keeping the curls legible without drawing outlines.
function gustWisp(ctx, grid, length, opacity, point) {
  if (opacity < .04) return;
  const samples = Math.ceil(3 * length / grid.cellWidth);
  let [lastX, lastY] = point(0);
  let count = 0;
  for (let i = 1; i <= samples; i++) {
    const t = i / samples;
    const [x, y] = point(t);
    const dx = (x - lastX) / grid.cellWidth;
    const dy = (y - lastY) / grid.cellHeight;
    if (dx * dx + dy * dy < .89) continue;
    const slope = dy / dx;
    const strength = Math.sin(t * Math.PI) ** .55;
    let glyph = Math.abs(slope) < .24 ? "-~--=-"[count % 6] :
      Math.abs(slope) > 1.65 ? ":" : slope < 0 ? "/" : "\\";
    if (strength < .52 || count % 5 === 0) glyph = dy < 0 ? "'" : ".";
    gustMark(ctx, x, y, glyph, opacity * strength);
    lastX = x;
    lastY = y;
    count++;
  }
}

function paintGustAir(ctx, gust, ground, grid) {
  const { age, start, width, scale, direction, compact, launchX, landX, catchAt, landAt } = gust;
  const unit = Math.min(scale, ground / 148);
  const height = 87 * unit;
  const edge = direction > 0 ? start : start + width;
  if (age < gustLaunch) {
    // The front of the gust rolls up over the fox, followed by loose needles.
    for (let i = 0; i < 7; i++) {
      const t = introProgress(age, i * 36, 545 + i * 46);
      const alpha = Math.sin(t * Math.PI);
      const curl = i === 1 || i === 4;
      const length = curl ? .71 : .32 + i % 3 * .087;
      const radius = curl ? Math.min(width * .136, height * .32) : 0;
      const lead = t * (1.24 + length) - .12;
      gustWisp(ctx, grid, length * width + radius * 5, alpha * (curl ? 1 : .79), u => {
        const p = lead - length * (1 - u);
        const turn = introProgress(p, .22 + i * .027, .58 + i * .027) * 2 * Math.PI;
        const wave = .18 + (i * .318 % 1) * .70 + .115 * Math.sin(p * 7.3 + i * .44);
        const lift = Math.max(0, p) ** 2 * (compact ? .22 : .64);
        return [edge + direction * (p * width + radius * Math.sin(turn)),
          ground - height * (wave + lift) - radius * (1 - Math.cos(turn))];
      });
    }
    for (let i = 0; i < 23; i++) {
      const t = introProgress(age, 25 + i * 15, 470 + i * 18);
      const x = edge + direction * width * (1.2 * t - .1);
      const y = ground - height * (.08 + i * .618 % .86 + .38 * t + .13 * Math.sin(i + t * 9));
      const glyph = ".,;~-'"[Math.floor(t * 11 + i) % 6];
      gustMark(ctx, x, y, glyph, Math.sin(Math.PI * t) * .92);
    }
    if (gust.origin && age > gustRelease) {
      const t = introProgress(age, gustRelease, catchAt);
      const alpha = smoothTurn(t * 10) * (1 - smoothTurn((t - .21) / .37));
      for (const side of [-1, 1]) {
        gustWisp(ctx, grid, 140 * unit, alpha * .85, u => {
          const at = Math.max(0, t - u * .23);
          const pos = gustFruitFlight(gust, ground, at);
          return [pos.x + side * unit * (9 + u * 19) * Math.sin(at * 15 + u * 3), pos.y + 7 * unit];
        });
      }
    }
  }

  const floor = terrainHeight(launchX, ground);
  paintGustDust(ctx, age - gustLaunch, launchX, floor, unit, 1);
  paintGustDust(ctx, age - landAt, landX, terrainHeight(landX, ground), unit, .55);
  if (age <= gustLaunch || age > catchAt + 160) return;

  // A soft wake of broken wind curls opens behind the tail and disperses.
  const dx = gust.catchX - launchX;
  const dy = -gust.lift;
  const distance = Math.hypot(dx, dy);
  const span = Math.min(width * .28, unit * (compact ? 36 : 74));
  const progress = (age - gustLaunch) / (catchAt - gustLaunch);
  // Dust rises behind the paws, thinning into isolated specks.
  for (let i = 0; i < 54; i++) {
    const seed = i * .618 % 1;
    const t = introProgress(progress, seed * .18, .63 + seed * .49);
    const at = (1 - (1 - t) ** 2) * (.22 + .49 * seed);
    const offset = (Math.sin(t * 7 + seed * 3) * .19 + Math.sin(i * 5.3) * .24) * span * (.5 + t);
    const x = launchX + dx * at + offset * dy / distance;
    const y = floor - 9 * unit + dy * at - offset * dx / distance;
    gustMark(ctx, x, y, ".,:';"[i % 5], Math.sin(t * Math.PI) * .82);
  }
  for (let i = 0; i < 3; i++) {
    const t = introProgress(progress, .035 + i * .18, .86 + i * .23);
    const alpha = Math.sin(t * Math.PI);
    const radius = span * (1 - i * .13) * (.2 + .98 * t * (2 - t));
    const at = .055 + .25 * i + t * .24;
    const cx = launchX + dx * at;
    const cy = floor - 12 * unit + dy * at;
    gustWisp(ctx, grid, radius * 4, alpha, u => {
      const turn = (u * 1.39 - .69) * Math.PI + .21 * (i - 1);
      const across = radius * Math.sin(turn);
      const back = radius * (.26 * Math.cos(turn) + .09 * Math.sin(turn * 2 + i));
      return [cx + (across * dy - back * dx) / distance, cy - (across * dx + back * dy) / distance];
    });
    for (let n = 0; n < 16; n++) {
      const spread = radius * Math.sin(n * 7.8 + i) * (1 + t * .33);
      const along = (n * .618 % 1 - .5) * radius * (1 + t);
      gustMark(ctx, cx + (spread * dy + along * dx) / distance,
        cy + (along * dy - spread * dx) / distance, ".:',-;"[n % 6], alpha * .88);
    }
  }
}

function paintGustDust(ctx, age, x, y, unit, force) {
  if (age < 0 || age > 380) return;
  const t = age / 380;
  const spread = t * (2 - t);
  for (let i = 0; i < 38; i++) {
    const side = i % 2 ? 1 : -1;
    const across = 13 + spread * (19 + i * 31 % 74);
    const lift = (9 + i * 37 % 55) * 3.2 * t * (1 - t);
    const mark = t < .32 ? "*+;:."[i % 5] : ".,:'"[i % 4];
    gustMark(ctx, x + side * across * unit, y - lift * unit * force, mark, (1 - t) ** .69);
  }
}
