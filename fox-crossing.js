"use strict";

// Use the empty space above a section and dip between its title and link.
// The heading stays attached to the document while the forest stays fixed.
function findFoxPassage(height, scale) {
  let best = null;
  for (const heading of document.querySelectorAll(".site-main > .section > .section-heading, .hero > .identity, .site-main > .contact")) {
    const box = heading.getBoundingClientRect();
    const contact = heading.classList.contains("contact");
    const top = contact ? heading.previousElementSibling.getBoundingClientRect().bottom
      : heading.parentElement.getBoundingClientRect().top;
    const room = box.top - top;
    if (room < Math.max(36, 36 * scale + 3) || box.top < (scrollY ? 124 : 86) || box.top > height + 3) continue;
    const score = Math.abs(box.top - height * .63) +
      (heading.parentElement.id === "experience" ? -height : 0) +
      (heading.classList.contains("identity") || room < 48 ? height : 0);
    if (!best || score < best.score) best = { heading, score, room, contact };
  }
  return best;
}

const crossingRunStart = 630;

function planFoxCrossing(fox, lane, destination) {
  const { start, width, viewportWidth, ground } = lane;
  const { scale, bodyX } = fox;
  const compact = width === viewportWidth;
  const direction = compact ? (bodyX < width / 2 ? 1 : -1) : start ? -1 : 1;
  const onBand = compact && scrollY < 8;
  if (compact && !onBand && scrollY < ground + 24) return null;
  const passage = onBand ? null : findFoxPassage(innerHeight, scale);
  if (!onBand && !passage) return null;

  // On phones the two woods share one strip. Once it scrolls out of sight,
  // let the chase enter and leave through the edges of the screen.
  const offscreen = compact && !onBand;
  const edge = direction > 0 ? 0 : viewportWidth;
  const from = offscreen ? edge - direction * 95 * scale : bodyX;
  const landX = destination ?? viewportWidth - edge - direction * Math.max(70 * scale, width * (compact ? .18 : .46));
  const to = offscreen ? viewportWidth - from : landX;
  const buffer = Math.min(42, width * .23);
  const enter = compact ? from : edge + direction * (width - buffer);
  const exit = compact ? to : viewportWidth - enter;
  const climb = passage ? Math.abs(ground - passage.heading.getBoundingClientRect().top) : 0;
  const leap = distance => compact ? 0 : Math.max(390, Math.sqrt(climb) * 32, distance * 1.65);
  const enterAt = crossingRunStart + leap(Math.abs(enter - from));
  const exitAt = enterAt + Math.max(850, Math.abs(exit - enter) / (onBand ? .53 : .55));
  const landAt = exitAt + leap(Math.abs(exit - to));
  const crossing = { passage, from, to, enter, exit, enterAt, exitAt, offscreen, onBand };
  return { start, width, ground, direction, compact, scale, initial: fox, origin: heldApplePosition(fox), crossing,
    landX, landAt, end: landAt + 325, age: 0 };
}

function foxPassageFloor(passage, ground) {
  if (!passage) return x => terrainHeight(x, ground);
  const box = passage.heading.getBoundingClientRect();
  const level = box.top - 8;
  passage.left = passage.heading.firstElementChild.getBoundingClientRect().right;
  passage.right = passage.contact ? passage.left : passage.heading.children.length > 1
    ? passage.heading.lastElementChild.getBoundingClientRect().left : box.right;
  const left = passage.left + 86;
  const right = passage.right - 86;
  const next = passage.heading.nextElementSibling?.getBoundingClientRect().top ?? box.bottom;
  passage.top = box.top;
  passage.bottom = Math.min(next - 3, box.bottom + 18);
  const ramp = Math.min(156, (right - left) * .46);
  const dip = Math.min(passage.bottom - level - 6, innerHeight - level - 9, ramp * .36);
  if (dip < 4) return () => level;
  return x => level + dip * smoothTurn((x - left) / ramp) * smoothTurn((right - x) / ramp);
}

function clipFoxPassage(ctx, scene, passage) {
  // Keep the wind and the tips of the tail out of the text while scrolling.
  const { top, bottom, left, right, room } = passage;
  const margin = scene.band ? 0 : scene.gutter;
  ctx.beginPath();
  ctx.rect(0, 0, margin, scene.height);
  ctx.rect(scene.width - margin, 0, margin, scene.height);
  ctx.rect(margin, top - room, scene.width - margin * 2, room - 2);
  ctx.rect(left + 4, top - 2, Math.max(0, right - left - 8), bottom - top + 2);
  ctx.clip();
}

// Fold the ears and extend the legs over each heading. Between the two
// labels there is enough headroom to gather the feet for another stride.
function drawPassageFox(scene, x, y, scale, stride, pose, surface, passage, blend) {
  let glide = 0;
  if (passage && blend > 0) {
    const level = passage.top - 8;
    const dip = surface ? Math.max(0, y - level) : 0;
    const room = passage.room + dip;
    glide = blend * (.3 + .7 * smoothTurn((94 - room / scale) / 47));
    const center = 28 * scale + 8 - passage.room / 2;
    y += glide * (Math.max(0, center) - 1.4 * Math.sin(stride));
  }
  const slope = surface ? pose.run * Math.atan((surface(x + 14) - surface(x - 14)) / 28) : 0;
  return scene.apple.drawSprite(x, y - 28 * scale, layer => drawFox(layer, x, y, scale, stride, {
    ...pose, flatGround: true, glide, slope: slope * (1 - glide), path: surface
  }));
}

// A released throw can follow the full arc. While dragging, the pointer
// controls travel, so blend onto the path by distance from the card.
function drawChasingFox(scene, ctx, chase, x, target, baseline, stride, pose) {
  const { gutter, width, band, height } = scene;
  const { scale } = chase;
  if (chase.route) {
    const { floor, step, crossing } = chase.route;
    const fx = scene.foreground.context;
    fx.save();
    clipFoxPassage(fx, scene, crossing.passage);
    const surface = step.progress > 0 && step.progress < 1 ? floor : px => terrainHeight(px, baseline);
    const fox = drawPassageFox(scene, x, step.y, scale, stride,
      { ...pose, airborne: step.air, tuck: step.air * .65, stance: Math.max(pose.stance, step.air) },
      step.air ? null : surface, crossing.passage, step.blend);
    fx.restore();
    return fox;
  }
  const outside = Math.max(gutter - x, x - (width - gutter));
  const approach = Math.min(115, gutter * .41, 58 * scale);
  if (!band && outside < approach && chase.passage === undefined &&
      (outside < 0 || (x < width / 2 ? target > gutter : target < width - gutter))) {
    chase.passage = findFoxPassage(height, scale);
  }
  if (!band && outside < approach && chase.passage === null) {
    // No readable opening (e.g. a full-height certificate). Pass behind the card.
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, gutter, height);
    ctx.rect(width - gutter, 0, gutter, height);
    ctx.clip();
    const fox = drawFox(ctx, x, baseline, scale, stride, pose);
    ctx.restore();
    return fox;
  }
  if (!chase.passage || outside >= approach || band) {
    return drawFox(ctx, x, baseline, scale, stride, pose);
  }
  const floor = foxPassageFloor(chase.passage, baseline);
  const t = smoothTurn(1 - outside / approach);
  const y = terrainHeight(x, baseline) * (1 - t) + floor(x) * t;
  const fx = scene.foreground.context;
  fx.save();
  clipFoxPassage(fx, scene, chase.passage);
  const fox = drawPassageFox(scene, x, y, scale, stride,
    { ...pose, airborne: 4 * t * (1 - t) }, t === 1 ? floor : null, chase.passage, t);
  fx.restore();
  return fox;
}

// The apple and the paws follow the same bends at different speeds.
// At either end a ballistic arc joins the fixed forest to the moving page.
function crossingPoint(gust, ground, floor, fruit) {
  const { age, direction, scale, crossing: c, landAt, origin } = gust;
  const { enter, exit, enterAt, exitAt, onBand, offscreen } = c;
  const start = fruit ? gustRelease : crossingRunStart;
  const finish = fruit ? landAt - 235 : landAt;
  const t = crossingRunStart + (landAt - crossingRunStart) * introProgress(age, start, finish);
  const from = fruit && !offscreen ? origin.x : c.from;
  const to = c.to + (fruit && !offscreen ? direction * 44 * scale : 0);
  if (onBand || offscreen || (t >= enterAt && t <= exitAt)) {
    const progress = introProgress(t, enterAt, exitAt);
    let x = onBand
      ? from + (to - from) * smoothTurn(progress)
      : enter + (exit - enter) * progress;
    if (fruit && offscreen) {
      // The apple slows just before the opposite edge so the catch is visible.
      const run = introProgress(age, enterAt, exitAt);
      const remaining = Math.abs(exit - enter) * (1 - run) - 95 * scale;
      const lead = 55 * scale + (150 - 55 * scale) * smoothTurn((remaining - 115) / 175);
      x = enter + (exit - enter) * run + direction * lead * smoothTurn((age - gustRelease) / 300);
    }
    return { x, y: floor(x), blend: 1, air: 0, progress };
  }
  const leaving = t > exitAt;
  const u = leaving ? (t - exitAt) / (landAt - exitAt) : (enterAt - t) / (enterAt - crossingRunStart);
  const edge = leaving ? exit : enter;
  const end = leaving ? to : from;
  const x = edge + (end - edge) * u * (2 - u);
  const base = floor(edge);
  const delta = terrainHeight(end, ground) - base;
  const air = 4 * u * (1 - u);
  return {
    x, y: base + u * delta - air * (Math.abs(delta) * .25 + (fruit ? 48 : 25)),
    blend: 1 - smoothTurn(u / .62), air, progress: leaving ? 1 : 0
  };
}

function paintSideWind(ctx, grid, gust, fruit, floor, ground, ink) {
  const { age, direction, crossing: c, scale, initial, landAt } = gust;
  const { offscreen } = c;
  ctx.save();
  ctx.fillStyle = ink;
  ctx.font = "700 " + grid.font;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  // A short front rolls in from the outer edge, then unravels behind the apple.
  if (age < 850 && !offscreen) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(gust.start, 0, gust.width, ground + 8);
    ctx.clip();
    const edge = direction > 0 ? gust.start : gust.start + gust.width;
    for (let i = 0; i < 6; i++) {
      const t = introProgress(age, i * 36, 560 + 48 * i);
      const length = Math.min(280, gust.width * (.38 + i % 3 * .15));
      const front = edge + (initial.bodyX - edge + direction * length * .92) * t;
      gustWisp(ctx, grid, length, Math.sin(Math.PI * t) * .94, u => {
        const curl = smoothTurn((u - .44) * 2.45) * Math.PI * 2;
        const r = i % 3 === 1 ? 14 * scale : 0;
        return [front + direction * ((u - 1) * length + r * Math.sin(curl)),
          ground - (14 + i * 12 + 6 * Math.sin(u * 6 + t * 5 + i)) * scale - r * (1 - Math.cos(curl))];
      });
    }
    ctx.restore();
  }
  const strength = smoothTurn((age - gustRelease) / 290) * smoothTurn((landAt - age - 180) / 400);
  for (let i = 0; i < 4 && strength > 0; i++) {
    const length = 30 + 11 * i;
    gustWisp(ctx, grid, length, strength * (.9 - i * .12), u => {
      const x = fruit.x - direction * (13 + (1 - u) * length);
      const bend = floor(x) - floor(fruit.x);
      return [x, fruit.y + bend + (i - 1.5) * 6 + Math.sin(age * .012 + u * 6 + i) * 4];
    });
  }
  ctx.restore();
}

function paintSideGust(scene, gust, ground) {
  const { apple: game, foreground, daylight } = scene;
  const { context: ctx, ascii } = foreground;
  const { initial, age, direction, crossing: c, landAt, end, scale } = gust;
  const { passage, enterAt, exitAt, offscreen, onBand } = c;
  const ease = (a, b) => smoothTurn(introProgress(age, a, b));
  const floor = foxPassageFloor(passage, ground);
  const step = crossingPoint(gust, ground, floor, false);
  const { x, y, air } = step;
  const run = ease(enterAt - 95, enterAt + 105) * (1 - ease(exitAt - 95, exitAt + 100));
  const onPath = onBand || offscreen || (age >= enterAt && age <= exitAt);
  const surface = onPath ? floor : px => terrainHeight(px, ground);
  const turn = (part, delay) => Math.acos(clampFoxApple(part * direction, -1, 1)) *
    (1 - ease(gustRelease + delay, 570 + delay));
  const head = turn(initial.facing, 0);
  const torso = turn(initial.torso, 43);
  const tail = turn(initial.tail, 86);
  const travelled = Math.abs(c.exit - c.enter) * (onBand ? smoothTurn(step.progress) : step.progress);
  const stride = initial.stride + travelled * Math.PI / (72 * scale);
  const crouch = ease(365, 565) * (1 - ease(565, 720));
  const grab = ease(landAt - 65, landAt + 75) * (1 - ease(landAt + 75, end));
  const pose = {
    torso: direction * Math.cos(torso), breadth: Math.sin(torso), tail: direction * Math.cos(tail),
    head: direction * Math.cos(head), headDepth: Math.sin(head), lookBack: .55 * Math.sin(torso - head),
    run: run * .86, stance: ease(0, 165) * (1 - run),
    crouch: crouch + grab * .8, headDrop: grab * 20 - 6 * air,
    airborne: air, tuck: air * .32, spring: age < enterAt ? air * .84 : 0, dive: age > exitAt ? air * .68 : 0,
    tailSweep: .33 * crouch + .15 * Math.sin(age * .017) * run
  };

  ctx.save();
  if (passage) {
    clipFoxPassage(ctx, scene, passage);
  } else {
    ctx.beginPath();
    ctx.rect(0, 0, scene.width, Math.max(0, scene.band - scrollY));
    ctx.clip();
  }
  const ink = daylight > .5 ? "#282828" : "#ededeb";
  const loose = crossingPoint(gust, ground, floor, true);
  const spin = introProgress(age, gustRelease, landAt - (offscreen ? 0 : 235));
  const bounce = Math.abs(Math.sin(spin * Math.PI * 4)) * (onBand ? 38 : 10) * (1 - spin);
  const appleSize = scale + (Math.min(scale, .78) - scale) * (passage ? loose.blend : 0);
  const fruit = { x: loose.x, y: loose.y - appleSize * (16 + 17 * Math.sin(Math.PI * spin)) - bounce };
  const release = ease(gustRelease, gustRelease + 225);
  fruit.y += (gust.origin.y - fruit.y) * (1 - release);
  paintSideWind(ctx, ascii, gust, fruit, floor, ground, ink);

  const fox = drawPassageFox(scene, x, y, scale, stride, pose, air ? null : surface, passage, step.blend);
  const held = heldApplePosition(fox);
  if (age <= gustRelease) gust.origin = held;
  const remaining = Math.abs(c.exit - x) - 95 * scale;
  const grip = age <= gustRelease ? 1 : offscreen ? smoothTurn((180 - remaining) / 65) : ease(landAt - 65, landAt + 60);
  const apple = {
    x: fruit.x + (held.x - fruit.x) * grip, y: fruit.y + (held.y - fruit.y) * grip,
    scale: Math.max(.69, appleSize * .66) * (1 - grip) + held.scale * grip,
    angle: direction * 6 * Math.PI * spin + fox.facing * .16
  };
  game.drawSprite(apple.x, apple.y, layer => paintApple(layer, apple.x, apple.y, apple.scale, apple.angle));
  ctx.restore();
  game.fox = fox;
  game.fruit = apple;
  return fox;
}
