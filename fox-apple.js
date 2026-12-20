"use strict";

const clampFoxApple = (value, min, max) => Math.max(min, Math.min(max, value));

function foxAppleBusy(game) {
  return Boolean(game?.drag?.engaged || game?.fetch || game?.reclaim || game?.gust);
}

function addAppleSample(drag, event) {
  const point = { x: event.clientX, y: event.clientY, time: performance.now() };
  drag.samples.push(point);
  while (drag.samples.length > 2 && drag.samples[1].time < point.time - 115) drag.samples.shift();
  return point;
}

function appleVelocity(samples, release) {
  const recent = samples.find(point => point.time >= release.time - 115) ?? release;
  const time = Math.max(20, release.time - recent.time);
  return { x: (release.x - recent.x) / time, y: (release.y - recent.y) / time };
}

function appleInLane(game, x, y) {
  const { viewportWidth, ground } = game.lane;
  const { scale } = game.fruit;
  const inset = 18 * scale;
  const insideX = clampFoxApple(x, inset, viewportWidth - inset);
  return {
    x: insideX,
    y: clampFoxApple(y, 21 * scale, terrainHeight(insideX, ground) - 15 * scale)
  };
}

function startAppleFetch(game, origin, velocity, now, chase = null) {
  if (calmMotion.matches) return;
  const { start, width, viewportWidth } = game.lane;
  const fox = chase?.passage ? { ...game.fox, scale: chase.scale } : game.fox;
  const speed = Math.min(2.2, Math.hypot(velocity.x, velocity.y));
  const thrown = speed > .23;
  const projectedX = origin.x + (thrown ? clampFoxApple(velocity.x * 390, -850, 850) : 0);
  const landing = appleInLane(game, projectedX, Infinity);
  const rightEdge = viewportWidth - width;
  if (landing.x > width && landing.x < rightEdge) {
    landing.x = landing.x < viewportWidth / 2 ? width - 18 * fox.scale : rightEdge + 18 * fox.scale;
  }
  // A release frees the apple immediately. Finish the wall jump before
  // starting a ground chase, unless the fox intercepts it in flight.
  const pivot = chase?.jump?.wall ? chase.jump : null;
  const wait = pivot ? Math.max(0, pivot.now + pivot.end - now) : 0;
  const startX = pivot?.landing ?? fox.bodyX;
  const startFacing = pivot?.direction ?? fox.facing;
  const room = Math.min(width * .24, fox.scale * 40);
  const minFox = room;
  const maxFox = viewportWidth - room;
  const reach = 47 * fox.scale;
  let direction = landing.x >= startX ? 1 : -1;
  const approach = landing.x - direction * reach;
  const otherSide = landing.x + direction * reach;
  const nearCard = width < rightEdge && approach > width - 58 * fox.scale && approach < rightEdge + 58 * fox.scale;
  if ((approach < minFox || approach > maxFox || nearCard) && otherSide >= minFox && otherSide <= maxFox) direction *= -1;
  const catchX = clampFoxApple(landing.x - direction * reach, minFox, maxFox);
  const crosses = width < rightEdge && ((startX < width && catchX > rightEdge) ||
    (startX > rightEdge && catchX < width));
  const route = crosses && !pivot && !chase?.passage ? planFoxCrossing(fox, game.lane, catchX) : null;
  const drop = Math.max(0, landing.y - origin.y);
  const flight = thrown ? 460 - speed * 65 : pivot ? Math.max(290, 23 * Math.sqrt(drop)) : 290;
  const run = route ? route.landAt - crossingRunStart : clampFoxApple(Math.abs(catchX - startX) / .52, 190, 1750);
  const alreadyFacing = (route?.direction ?? direction) * startFacing > .65;
  const turn = alreadyFacing ? 70 : 185;
  const pickup = Math.max(flight + 105, wait + turn + run);
  game.fetch = {
    now, origin, landX: landing.x, flight, run, turn, pickup, wait, chase: pivot ? chase : null,
    startX, startFacing, scale: fox.scale, catchX, direction,
    route, passage: chase?.passage,
    startLift: pivot || chase?.passage ? 0 : Math.max(0, terrainHeight(fox.bodyX, game.lane.ground) - fox.ground),
    loft: thrown ? 24 + speed * 32 + clampFoxApple(-velocity.y, 0, 2.2) * 10 : 8,
    spin: thrown ? clampFoxApple(velocity.x * 2.6, -6, 6) : .25,
    laneStart: start, laneWidth: width, stride: 0, previousX: startX
  };
}

function setupFoxApple(button, redraw) {
  const game = { button, drag: null, fetch: null, reclaim: null, resume: null, fox: null, fruit: null, lane: null };
  const update = () => { if (calmMotion.matches) redraw(); };

  button.addEventListener("pointerdown", event => {
    if (event.button !== 0 || foxAppleBusy(game) || game.drag || !game.fruit) return;
    const offsetX = event.clientX - game.fruit.x;
    const offsetY = event.clientY - game.fruit.y;
    const drag = {
      id: event.pointerId, offsetX, offsetY, engaged: false,
      startX: event.clientX, startY: event.clientY, samples: []
    };
    addAppleSample(drag, event);
    game.drag = drag;
    button.setPointerCapture(event.pointerId);
  });

  button.addEventListener("pointermove", event => {
    const drag = game.drag;
    if (!drag || drag.id !== event.pointerId) return;
    const point = addAppleSample(drag, event);
    if (!drag.engaged) {
      if (Math.hypot(point.x - drag.startX, point.y - drag.startY) < 5) return;
      drag.engaged = true;
      drag.chase = {
        x: game.fox.bodyX, scale: game.fox.scale, speed: 0, stride: 0,
        angle: Math.acos(clampFoxApple(game.fox.facing, -1, 1)),
        direction: Math.sign(game.fox.facing) || 1, last: point.time, retryAt: point.time + 290
      };
    }
    drag.position = appleInLane(game, point.x - drag.offsetX, point.y - drag.offsetY);
    update();
  });

  const release = (event, cancelled) => {
    const drag = game.drag;
    if (!drag || drag.id !== event.pointerId) return;
    game.drag = null;
    if (drag.engaged) {
      const point = addAppleSample(drag, event);
      const velocity = cancelled ? { x: 0, y: 0 } : appleVelocity(drag.samples, point);
      const origin = cancelled ? drag.position : appleInLane(game, point.x - drag.offsetX, point.y - drag.offsetY);
      startAppleFetch(game, origin, velocity, point.time, drag.chase);
    }
    update();
  };
  button.addEventListener("pointerup", event => release(event, false));
  button.addEventListener("pointercancel", event => release(event, true));
  button.addEventListener("lostpointercapture", event => release(event, true));

  button.addEventListener("click", event => {
    // Keyboard activation throws along the side of the path with the most room.
    if (event.detail || foxAppleBusy(game) || game.drag || !game.fruit) return;
    const direction = game.fruit.x < game.lane.viewportWidth / 2 ? 1 : -1;
    startAppleFetch(game, game.fruit, { x: direction * .88, y: -.18 }, performance.now());
    update();
  });
  return game;
}

function positionFoxAppleTarget(scene, fox) {
  const game = scene.apple;
  if (!game || game.drag) return;
  const { button } = game;
  if (fox && !foxAppleBusy(game) && game.fruit) {
    const { x, y, scale } = game.fruit;
    const size = Math.max(52, scale * 52);
    const leftEdge = 0;
    const bottomEdge = scene.band ? scene.band - scrollY : scene.height;
    const left = Math.max(leftEdge, x - size / 2);
    const right = Math.min(scene.width, x + size / 2);
    const top = Math.max(0, y - size / 2);
    const bottom = Math.min(bottomEdge, y + size / 2);
    if (right - left >= 18 && bottom - top >= 15) {
      button.style.transform = "translate(" + Math.round(left) + "px, " + Math.round(top) + "px)";
      button.style.width = Math.round(right - left) + "px";
      button.style.height = Math.round(bottom - top) + "px";
      button.hidden = false;
      return;
    }
  }
  button.hidden = true;
}

function appleFetchPosition(fetch, ground, scale, elapsed) {
  const p = introProgress(elapsed, 0, fetch.flight);
  const x = fetch.origin.x + (fetch.landX - fetch.origin.x) * p;
  const floor = terrainHeight(fetch.landX, ground) - 15 * scale;
  const bounce = introProgress(elapsed, fetch.flight, fetch.flight + 105);
  const y = Math.max(23 * scale,
    fetch.origin.y + (floor - fetch.origin.y) * (fetch.wait ? p * p : p) -
    fetch.loft * 4 * p * (1 - p) - Math.sin(bounce * Math.PI) * 9);
  return { x, y, scale, angle: fetch.spin * p };
}

function resumeFoxRoute(game, lane, now, pet, x, direction, landing = null) {
  if (lane.width < lane.viewportWidth) {
    game.onLeft = x < lane.viewportWidth / 2;
    lane = { ...lane, start: game.onLeft ? 0 : lane.viewportWidth - lane.width };
  }
  const route = foxRoute(lane.start, lane.width, 0);
  const center = lane.start + lane.width / 2;
  const normalized = route.distance ? clampFoxApple((x - center) / route.distance, -1, 1) : 0;
  const angle = Math.asin(normalized);
  const cycle = direction > 0 ? angle : Math.PI - angle;
  game.resume = {
    now, landing, phase: 1120 + (cycle + Math.PI / 2) * route.duration,
    shift: x - (center + normalized * route.distance), scale: route.scale, petDelay: pet?.delay ?? 0
  };
}

function chooseApplePivot(lane, x, target, scale, min, max) {
  const { width, viewportWidth } = lane;
  const start = viewportWidth - width;
  const edges = [{ edge: 0, away: 1 }, { edge: viewportWidth, away: -1 }];
  if (start > width && x <= width) edges.push({ edge: width, away: -1 });
  if (start > width && x >= start) edges.push({ edge: start, away: 1 });
  let best;
  for (const { edge, away } of edges) {
    const plant = edge + away * 28 * scale;
    const approach = clampFoxApple(edge + away * 78 * scale, min, max);
    // Leave room to turn and extend the muzzle towards the apple.
    const gap = (target - edge) * away;
    const score = Math.abs(x - approach) * .55 + Math.abs(gap - 123 * scale) +
      (gap < 88 * scale ? viewportWidth * 2 : 0);
    if (!best || score < best.score) best = { edge, away, plant, approach, score, outer: edge === 0 || edge === viewportWidth };
  }
  return best;
}

function startApplePivot(chase, wall, height, ground, now, run) {
  const { scale, x, speed, stride } = chase;
  const reach = Math.max(16, Math.min(height / scale - 40, (ground / scale - 90) / .62));
  const contact = Math.min(68, reach * .33);
  const climb = Math.min(220, reach * .62 - contact);
  const windup = 102 - 54 * run;
  const plantAt = windup + 145 + Math.sqrt(contact) * 13;
  const kickAt = plantAt + 130 + climb * 2.45;
  return {
    now, wall, scale, from: x, speed, stride, run, direction: wall.away,
    windup, plantAt, kickAt, contact, climb
  };
}

function aimApplePivot(jump, position, lane) {
  const { wall, scale, contact, climb, kickAt, direction } = jump;
  const { ground, viewportWidth } = lane;
  const room = 47 * scale;
  // Reach up with the muzzle when there is too little space above the apple
  // for a horizontal catch, particularly in the narrow mobile landscape.
  const lookUp = clampFoxApple((46 - position.y / scale) / 32, 0, 1);
  const reach = 44 + 21 * (Math.cos(lookUp) - 1) + 4 * Math.sin(lookUp);
  const apexX = clampFoxApple(position.x - direction * (reach * scale + 3), room, viewportWidth - room);
  const gap = Math.max(0, (apexX - wall.plant) * direction);
  jump.apexX = wall.plant + direction * gap;
  jump.lookUp = lookUp;
  const mouthHeight = 41 + 21 * Math.sin(lookUp) + 5 * (1 - Math.cos(lookUp));
  jump.peak = Math.max(contact + climb + 4, (terrainHeight(jump.apexX, ground) - position.y) / scale - mouthHeight);
  const coast = Math.min(63 * scale, gap * .67);
  jump.landing = clampFoxApple(jump.apexX + direction * coast, 65 * scale, viewportWidth - 65 * scale);
  jump.peakAt = kickAt + Math.max(210, 34 * Math.sqrt(jump.peak - contact - climb), gap / 1.15);
  jump.downAt = jump.peakAt + Math.max(295, 33 * Math.sqrt(jump.peak));
  jump.end = jump.downAt + 215;
}

// Cubic interpolation with endpoint velocities in units per millisecond.
function foxArc(from, to, t, duration, inSpeed, outSpeed) {
  return from + (to - from) * smoothTurn(t) +
    t * (1 - t) * duration * (inSpeed * (1 - t) - outSpeed * t);
}

function applePivotFrame(jump, elapsed) {
  const { wall, from, speed, scale, run, stride, windup, plantAt, kickAt, contact, climb,
    apexX, landing, peakAt, peak, downAt, end, direction } = jump;
  const phase = (start, finish) => introProgress(elapsed, start, finish);
  const ease = (start, finish) => smoothTurn(phase(start, finish));
  const takeoff = phase(windup, plantAt);
  const ascent = phase(plantAt, kickAt);
  const rise = phase(kickAt, peakAt);
  const fall = phase(peakAt, downAt);
  const settle = phase(downAt, end);
  const push = ease(kickAt - 55, kickAt + 100);
  const load = ease(kickAt - 155, kickAt - 40) * (1 - push);

  // Match the speed at first contact, then slow only on the last step.
  const climbTime = kickAt - plantAt;
  const wallTravel = foxArc(0, climb, ascent, climbTime, 1.15 * climb / climbTime, 0);
  const step = wallTravel / 11;
  const plant = ease(plantAt - 105, plantAt + 12);
  const grip = plant * (1 - push);
  let x = foxArc(from, wall.plant, phase(0, plantAt), plantAt,
    direction * speed < 0 ? speed : 0, 0);
  let lift = foxArc(0, contact, takeoff, plantAt - windup, 1.52 * contact / (plantAt - windup),
    1.15 * climb / climbTime) + wallTravel;

  // Carry speed through the catch and bleed it off in the landing stride.
  const flight = peakAt - kickAt;
  const descent = downAt - peakAt;
  const drift = landing - apexX;
  const glide = drift * 1.38 / descent;
  const skid = drift * .14;
  if (elapsed >= kickAt) {
    x = foxArc(wall.plant, apexX, rise, flight, 1.45 * (apexX - wall.plant) / flight, glide);
    lift = peak - (peak - contact - climb) * (1 - rise) ** 2;
  }
  if (elapsed >= peakAt) {
    const skidSpeed = 2 * skid / (end - downAt);
    x = foxArc(apexX, landing - skid, fall, descent, glide, skidSpeed) + skid * settle * (2 - settle);
    lift = peak * (1 - fall * fall * (1.55 - .55 * fall));
  }

  x -= direction * scale * (1.45 * Math.sin(step * 2) * grip + 3 * load);

  // Lead the turn with the eyes. Shoulders, paws and tail follow in order.
  const turn = delay => Math.PI * ease(kickAt - 152 + delay, kickAt + 104 + delay);
  const head = turn(-53);
  const torso = turn(0);
  const tail = turn(53);
  const coil = ease(0, windup) * (1 - ease(windup, windup + 96));
  const stretch = Math.sin(Math.PI * takeoff) * (1 - plant);
  const reach = push * (1 - ease(kickAt + 65, peakAt));
  const tuck = ease(kickAt + 75, peakAt - 15) * (1 - ease(peakAt + 30, downAt - 62));
  const dive = ease(peakAt, peakAt + descent * .66) * (1 - ease(downAt - 130, downAt + 48));
  const touch = ease(downAt - 15, downAt + 58) * (1 - ease(downAt + 58, end));
  const gait = smoothTurn(Math.abs(speed) / .075) * (1 - ease(0, windup + 28));
  const tailClearance = smoothTurn((lift - 7) / 56);
  return {
    x, lift: lift * scale, done: elapsed >= end, catchWindow: rise > .24 && fall < .83,
    stride: stride + (x - from) * -direction * gait * Math.PI / (scale * 67),
    pose: {
      torso: -direction * Math.cos(torso), breadth: Math.sin(torso),
      head: -direction * Math.cos(head), headDepth: Math.sin(head), tail: -direction * Math.cos(tail),
      lookBack: .6 * Math.sin(head - torso), stance: 1 - gait, run: run * gait,
      crouch: .86 * coil + .95 * touch, spring: .94 * stretch + .88 * reach,
      tuck: .58 * tuck, dive: .82 * dive, airborne: smoothTurn(lift / 21),
      lookUp: jump.lookUp * ease(kickAt, peakAt - 10) * (1 - ease(peakAt + 28, downAt - 50)),
      headDrop: -7 * (1 - plant) * (1 - takeoff) - 7 * tuck + 3 * touch,
      wallOffset: wall.edge - x, wallStep: step,
      wallPlant: plant * (1 - ease(kickAt - 135, kickAt - 8)),
      wallPush: plant * (1 - ease(kickAt - 36, kickAt + 76)),
      wallGrip: grip * (1.17 + .065 * Math.sin(step * 2) - .14 * load),
      tailSweep: grip * (.56 - 1.48 * tailClearance + .16 * Math.sin(step - .6)) + .38 * touch
    }
  };
}

function appleHopFrame(jump, elapsed, stride) {
  const p = introProgress(elapsed, 118, 678);
  const crest = Math.sin(p * Math.PI);
  const landing = introProgress(elapsed, 678, 820);
  const brace = 1 - smoothTurn((elapsed - 118) / 95);
  const dive = smoothTurn((p - .5) / .25) * (1 - smoothTurn((p - .87) / .13));
  return {
    x: jump.from + (jump.landing - jump.from) * smoothTurn(p),
    lift: 4 * p * (1 - p) * jump.lift, stride, done: elapsed >= 820, catchWindow: p > .16 && p < .89,
    pose: {
      torso: jump.direction, breadth: 0, head: jump.direction, headDepth: 0, tail: jump.direction,
      lookBack: 0, stance: 1, airborne: crest, tuck: crest * .58, dive,
      crouch: smoothTurn(elapsed / 118) * brace * .85 + Math.sin(Math.PI * landing) * .56,
      spring: Math.sin(Math.PI * Math.min(1, p / .62)),
      headDrop: (-10 + 43 * jump.lowReach) * crest + 5 * dive
    }
  };
}

function paintWallDust(ctx, jump, ground, elapsed) {
  const { wall, direction, scale, contact, climb, landing, plantAt, kickAt, downAt } = jump;
  const wallY = terrainHeight(wall.plant, ground) - contact * scale;
  function burst(age, x, y, floor) {
    if (age < 0 || age > 235) return;
    const t = age / 235;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(direction * scale, scale);
    ctx.globalAlpha = .9 * (1 - t);
    for (let i = 0; i < 6; i++) {
      const across = (i - 2.5) * 17 * t;
      const out = 3 + (16 + i * 19 % 28) * t;
      const dx = floor ? across : out;
      const dy = (floor ? -out : across * .58) + 32 * t * t;
      disk(ctx, i % 3 ? "#5b5b5b" : "#4a4ab1", dx, dy, 3.2 - t);
    }
    ctx.restore();
  }
  burst(elapsed - plantAt, wall.edge, wallY - 43 * scale, false);
  burst(elapsed - kickAt, wall.edge, wallY - (climb + 10) * scale, false);
  burst(elapsed - downAt, landing - direction * 13 * scale, terrainHeight(landing, ground), true);
}

function paintAppleGlint(ctx, caught, age, direction) {
  const t = age / 260;
  if (t <= 0 || t >= 1) return;
  const { x, y, scale } = caught.position;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale * direction, scale);
  ctx.fillStyle = "#4a4ab1";
  ctx.globalAlpha = Math.sin(t * Math.PI);
  for (const [dx, dy] of [[-.35, -1], [.8, -.64], [1, .32]]) {
    const radius = 19 + 28 * (1 - (1 - t) ** 2);
    ctx.fillRect(dx * radius - 7, dy * radius - 2, 14, 4);
    ctx.fillRect(dx * radius - 2, dy * radius - 8, 4, 16);
  }
  ctx.restore();
}

function paintApplePursuit(ctx, game, lane, now, pet) {
  const drag = game.drag;
  const chase = drag?.chase ?? game.fetch?.chase ?? game.reclaim.chase;
  const { ground, viewportWidth } = lane;
  const position = game.fetch ? appleFetchPosition(game.fetch, ground, game.fruit.scale, now - game.fetch.now) : drag?.position;
  const { scale } = chase;
  const margin = Math.min(viewportWidth * .22, 38 * scale);
  const minimum = margin;
  const maximum = viewportWidth - margin;
  const dt = clampFoxApple(now - chase.last, 0, 35);
  chase.last = now;
  chase.x = clampFoxApple(chase.x, minimum, maximum);
  let fox;
  let realizedSpeed = 0;
  let run = 0;

  if (position && !chase.jump) {
    const dx = position.x - chase.x;
    if (Math.abs(dx) > 32 * scale) chase.direction = Math.sign(dx);
    const reach = 48 * scale;
    const height = terrainHeight(chase.x, ground) - position.y;
    const wall = height >= Math.min(165 * scale, ground * .68)
      ? chooseApplePivot(lane, chase.x, position.x, scale, minimum, maximum) : null;
    if (wall) chase.direction = -wall.away;
    const targetX = wall?.approach ?? clampFoxApple(position.x - reach * chase.direction, minimum, maximum);
    const distance = targetX - chase.x;
    const speed = clampFoxApple(distance * .008, -.72, .72);
    chase.speed += (speed - chase.speed) * Math.min(1, dt / 85);
    const previousX = chase.x;
    if (!calmMotion.matches) {
      if (Math.abs(distance) < .7 && Math.abs(chase.speed) < .025) chase.speed = 0;
      chase.x = clampFoxApple(chase.x + chase.speed * dt, minimum, maximum);
    }
    const travelled = Math.abs(chase.x - previousX);
    realizedSpeed = dt > 0 ? travelled / dt : 0;
    run = smoothTurn((realizedSpeed - .12) / .42);
    chase.stride += travelled * Math.PI / (scale * (24 + 46 * run));
    const desiredAngle = chase.direction > 0 ? 0 : Math.PI;
    if (!calmMotion.matches) {
      const delta = desiredAngle - chase.angle;
      chase.angle += wall ? clampFoxApple(delta, -dt * .012, dt * .012) : delta * Math.min(1, dt / 65);
    }
    const ready = wall ? Math.abs(distance) < 36 * scale && chase.direction * chase.speed >= -.08 :
      Math.abs(distance) < 30 * scale && Math.abs(chase.speed) < .25;
    if (!calmMotion.matches && now >= chase.retryAt && ready && Math.abs(desiredAngle - chase.angle) < .23) {
      const landing = clampFoxApple(targetX + 15 * scale * chase.direction, minimum, maximum);
      if (wall) {
        chase.jump = startApplePivot(chase, wall, height, ground, now, run);
      } else chase.jump = {
        now, from: chase.x, landing, direction: chase.direction,
        lift: clampFoxApple(height - 40 * scale, 9 * scale, 132 * scale),
        lowReach: 1 - smoothTurn((height / scale - 24) / 29)
      };
    }
  }

  const jump = chase.jump;
  if (jump) {
    const elapsed = now - jump.now;
    if (jump.wall && drag && elapsed <= jump.kickAt) aimApplePivot(jump, position, lane);
    const frame = jump.wall ? applePivotFrame(jump, elapsed) : appleHopFrame(jump, elapsed, chase.stride);
    chase.x = frame.x;
    const floor = terrainHeight(frame.x, ground);
    const baseline = frame.lift > 0 ? floor - frame.lift : ground;
    const draw = layer => {
      const wall = jump.wall;
      if (wall && !wall.outer) {
        layer.save();
        layer.beginPath();
        layer.rect(wall.away > 0 ? wall.edge : 0, -100,
          wall.away > 0 ? viewportWidth - wall.edge : wall.edge, ground + 220);
        layer.clip();
      }
      const fox = drawFox(layer, frame.x, baseline, scale, frame.stride, { ...frame.pose, flatGround: frame.lift > 0 });
      if (wall && !wall.outer) layer.restore();
      const mouth = heldApplePosition(fox);
      if (position && frame.catchWindow && Math.hypot(position.x - mouth.x, position.y - mouth.y) < 19 * scale) {
        game.reclaim = { chase, position: { ...position, scale: mouth.scale }, time: now };
        game.fetch = null;
        game.drag = null;
        if (drag && game.button.hasPointerCapture(drag.id)) game.button.releasePointerCapture(drag.id);
      }
      if (game.reclaim) {
        const caught = game.reclaim;
        const age = now - caught.time;
        const grip = smoothTurn(age / (wall ? 68 : 92));
        paintApple(layer, caught.position.x + (mouth.x - caught.position.x) * grip,
          caught.position.y + (mouth.y - caught.position.y) * grip, mouth.scale, fox.facing * .16 * grip);
        if (wall) paintAppleGlint(ctx, caught, age, wall.away);
      }
      return fox;
    };
    fox = jump.wall && game.drawSprite ? game.drawSprite(frame.x, floor - frame.lift - 28 * scale, draw) : draw(ctx);
    if (jump.wall) paintWallDust(ctx, jump, ground, elapsed);
    if (frame.done) {
      if (game.fetch) game.fetch.chase = null;
      if (game.reclaim) {
        game.fruit = heldApplePosition(fox);
        game.reclaim = null;
        resumeFoxRoute(game, lane, now, pet, fox.bodyX, jump.direction,
          jump.wall ? { direction: jump.direction, stride: chase.stride } : null);
      }
      chase.jump = null;
      chase.angle = jump.direction > 0 ? 0 : Math.PI;
      chase.speed = 0;
      chase.retryAt = now + 380;
    }
  } else {
    const facing = Math.cos(chase.angle);
    const turn = Math.sin(chase.angle);
    fox = game.drawRunner(ctx, chase, chase.x, position.x, ground, chase.stride, {
      torso: facing, breadth: turn, head: facing, headDepth: turn, tail: facing,
      lookBack: 0, stance: 1 - smoothTurn(realizedSpeed / .075), run,
      headDrop: -7 * smoothTurn((terrainHeight(chase.x, ground) - position.y - 40 * scale) / (65 * scale))
    });
  }
  if ((game.drag || game.fetch) && position) paintApple(ctx, position.x, position.y, game.fruit.scale, position.angle);
  game.fox = fox;
  return fox;
}

function paintAppleGame(ctx, game, lane, phase, pet, time) {
  const { start, width, ground } = lane;
  const now = time || performance.now();
  game.lane = lane;
  const gustFox = game.paintGust?.(lane, now);
  if (gustFox) return gustFox;
  if (game.fetch && (game.fetch.laneStart !== start || game.fetch.laneWidth !== width || calmMotion.matches)) {
    game.fetch = null;
  }

  if (game.reclaim && calmMotion.matches) {
    resumeFoxRoute(game, lane, now, pet, game.fox.bodyX, Math.sign(game.fox.facing) || 1);
    game.reclaim = null;
  }
  if (game.drag?.engaged || game.reclaim || game.fetch?.chase) return paintApplePursuit(ctx, game, lane, now, pet);

  if (game.fetch) {
    const fetch = game.fetch;
    const elapsed = now - fetch.now;
    const chaseTime = elapsed - fetch.wait;
    const progress = introProgress(chaseTime, fetch.turn, fetch.turn + fetch.run);
    const travel = smoothTurn(progress);
    const speed = Math.abs(fetch.catchX - fetch.startX) * 6 * progress * (1 - progress) / fetch.run;
    const run = smoothTurn((speed - .12) / .42);
    const route = fetch.route;
    if (route) {
      route.age = crossingRunStart + Math.max(0, chaseTime - fetch.turn);
      route.floor = foxPassageFloor(route.crossing.passage, ground);
      route.step = crossingPoint(route, ground, route.floor, false);
    }
    const x = route ? route.step.x : fetch.startX + (fetch.catchX - fetch.startX) * travel;
    const turn = smoothTurn(introProgress(chaseTime, 0, fetch.turn));
    const startAngle = Math.acos(clampFoxApple(fetch.startFacing, -1, 1));
    const faceEnd = smoothTurn(introProgress(elapsed, fetch.pickup - 225, fetch.pickup));
    const runAngle = (route?.direction ?? fetch.direction) > 0 ? 0 : Math.PI;
    const angle = startAngle + (runAngle - startAngle) * turn +
      ((fetch.direction > 0 ? 0 : Math.PI) - runAngle) * faceEnd;
    const facing = Math.cos(angle);
    const dip = smoothTurn(introProgress(elapsed, fetch.pickup - 76, fetch.pickup + 35));
    const grip = smoothTurn(introProgress(elapsed, fetch.pickup, fetch.pickup + 165));
    fetch.stride += Math.abs(x - fetch.previousX) * Math.PI / ((route?.step.size ?? fetch.scale) * (24 + 46 * run));
    fetch.previousX = x;
    const lift = fetch.startLift * (1 - smoothTurn(elapsed / 240));
    const fox = game.drawRunner(ctx, fetch, x, fetch.catchX, lift > 0 ? terrainHeight(x, ground) - lift : ground, fetch.stride, {
      flatGround: lift > 0, airborne: Math.min(1, lift / 40),
      torso: facing, breadth: Math.sin(angle), head: facing, headDepth: Math.sin(angle),
      tail: facing, lookBack: 0, stance: 1 - smoothTurn(speed / .075), run,
      crouch: dip * (1 - grip) * .58, headDrop: dip * (1 - grip) * 22
    });
    game.fox = fox;
    const loose = appleFetchPosition(fetch, ground, game.fruit.scale, elapsed);
    const held = heldApplePosition(fox);
    paintApple(ctx, loose.x + (held.x - loose.x) * grip, loose.y + (held.y - loose.y) * grip,
      loose.scale + (held.scale - loose.scale) * grip, loose.angle + (.16 * facing - loose.angle) * grip);
    if (grip === 1) {
      game.fruit = held;
      resumeFoxRoute(game, lane, now, pet, fetch.catchX, fetch.direction,
        fetch.wait ? { direction: fetch.direction, stride: fetch.stride } : null);
      game.fetch = null;
    }
    return fox;
  }

  const resume = game.resume;
  const elapsed = resume && !calmMotion.matches ? Math.max(0, now - resume.now) : 0;
  const roam = resume ? Math.max(0, elapsed - ((pet?.delay ?? 0) - resume.petDelay)) : 0;
  const resumedPhase = resume ? resume.phase + roam : phase;
  const returnTime = resume ? Math.max(540, Math.abs(resume.shift) * 5) : 540;
  const progress = Math.min(1, roam / returnTime);
  const shift = resume ? resume.shift * (1 - smoothTurn(progress)) : 0;
  const recovery = resume ? resume.shift - shift : 0;
  const speed = Math.abs(resume?.shift ?? 0) * 6 * progress * (1 - progress) / returnTime;
  const run = smoothTurn((speed - .035) / .13);
  const fox = walkFox(ctx, start, width, ground, resumedPhase, pet, shift, resume ?
    (x, stride, pose) => {
      const facing = -Math.sign(resume.shift);
      const angle = Math.acos(clampFoxApple(pose.torso, -1, 1));
      const turn = angle + ((facing > 0 ? 0 : Math.PI) - angle) * run;
      const torso = Math.cos(turn);
      const frame = {
        x,
        stride: stride + Math.abs(recovery) * Math.PI / (resume.scale * 48),
        pose: {
          ...pose, torso, breadth: Math.sin(turn),
          head: pose.head + (torso - pose.head) * run,
          headDepth: pose.headDepth + (Math.sin(turn) - pose.headDepth) * run,
          tail: pose.tail + (torso - pose.tail) * run,
          lookBack: pose.lookBack * (1 - run), run
        }
      };
      // The walking route may already be turning at the edge of its range.
      // Blend into that pose instead of flipping the muzzle in a single frame.
      if (resume.landing && roam < 360) {
        const from = resume.landing.direction > 0 ? 0 : Math.PI;
        const blend = smoothTurn(roam / 360);
        const toAngle = value => Math.acos(clampFoxApple(value, -1, 1));
        const head = from + (toAngle(frame.pose.head) - from) * smoothTurn(roam / 285);
        const body = from + (turn - from) * blend;
        const tail = from + (toAngle(frame.pose.tail) - from) * smoothTurn((roam - 58) / 302);
        const sway = phase => Math.sin(phase * .57 - .4) * .23;
        Object.assign(frame.pose, {
          head: Math.cos(head), headDepth: Math.sin(head), torso: Math.cos(body), breadth: Math.sin(body),
          tail: Math.cos(tail), lookBack: frame.pose.lookBack * blend, stance: 1 - (1 - pose.stance) * blend,
          tailSweep: (sway(resume.landing.stride) - sway(frame.stride)) * (1 - blend)
        });
      }
      return frame;
    } : null);
  if (!fox) return null;
  game.fox = fox;
  game.fruit = heldApplePosition(fox);
  paintHeldApple(ctx, fox);
  if (pet) paintFoxPetParticles(ctx, fox, pet);
  return fox;
}
