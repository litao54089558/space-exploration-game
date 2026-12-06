// Farlight Survey's renderer: everything the player (and the judge) sees, drawn on one
// 2D canvas. No images, no fonts from the network: planets, the ship, the nebulae and the
// interface are all canvas shapes, so the game loads nothing but its own files.
// The camera follows the skiff; the HUD, the discovery log and the minimap are screen space.
import { RESOURCES, SHIP, SITE_KINDS, STATION, WORLD, rankFor } from './config.js';
import { SCREEN_OVER, SCREEN_PAUSED, SCREEN_TITLE } from './config.js';
import { cargoValue, clockText } from './world.js';
import { clamp, dist } from './random.js';

const INK = '#dfe6f2';
const MUTED = '#8a93a8';
const AMBER = '#ffb454';
const CYAN = '#7fd4ff';
const PANEL = 'rgba(8, 12, 24, 0.78)';
const PANEL_LINE = 'rgba(140, 180, 255, 0.28)';

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = PANEL;
  ctx.strokeStyle = PANEL_LINE;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 8);
  ctx.fill();
  ctx.stroke();
}

function bar(ctx, x, y, w, h, frac, fill, label) {
  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 4);
  ctx.fill();
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.roundRect(x, y, Math.max(0, w * clamp(frac, 0, 1)), h, 4);
  ctx.fill();
  ctx.fillStyle = INK;
  ctx.font = '600 11px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, x + 6, y + h / 2 + 0.5);
}

function drawBackground(ctx, cam, w, h, time) {
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#070a18');
  g.addColorStop(0.55, '#05060f');
  g.addColorStop(1, '#0a0716');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  return { cam, w, h, time };
}

function drawNebulae(ctx, state, cam) {
  for (const n of state.world.nebulae) {
    const sx = n.x - cam.x;
    const sy = n.y - cam.y;
    if (sx < -n.r || sx > cam.w + n.r || sy < -n.r || sy > cam.h + n.r) continue;
    const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, n.r);
    g.addColorStop(0, `rgba(${n.color},0.20)`);
    g.addColorStop(1, `rgba(${n.color},0)`);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(sx, sy, n.r, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawStars(ctx, state, cam, time) {
  for (const s of state.world.stars) {
    const par = 1 - s.layer * 0.18;
    const sx = (s.x * par - cam.x * par) % (WORLD.width * par + 400);
    const sy = (s.y * par - cam.y * par) % (WORLD.height * par + 400);
    const x = ((sx % (cam.w + 40)) + cam.w + 40) % (cam.w + 40) - 20;
    const y = ((sy % (cam.h + 40)) + cam.h + 40) % (cam.h + 40) - 20;
    const tw = 0.45 + 0.55 * Math.abs(Math.sin(time * 0.9 + s.tw));
    ctx.globalAlpha = tw;
    ctx.fillStyle = s.layer === 0 ? '#ffffff' : s.layer === 1 ? '#cdd8ff' : '#9fb2d8';
    ctx.beginPath();
    ctx.arc(x, y, s.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawWorldBorder(ctx, cam) {
  ctx.strokeStyle = 'rgba(127, 212, 255, 0.35)';
  ctx.lineWidth = 2;
  ctx.setLineDash([14, 10]);
  ctx.strokeRect(-cam.x, -cam.y, WORLD.width, WORLD.height);
  ctx.setLineDash([]);
  ctx.fillStyle = 'rgba(127, 212, 255, 0.7)';
  ctx.font = '600 12px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('THE VEIL REACH — SURVEY BOUNDARY', WORLD.width / 2 - cam.x, 24 - cam.y + 12);
}

function drawFlares(ctx, state, cam, time) {
  for (const flare of state.world.flares) {
    const sx = flare.x - cam.x;
    const sy = flare.y - cam.y;
    const pulse = 0.5 + 0.5 * Math.sin(time * 2.2 + flare.phase);
    const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, flare.radius);
    g.addColorStop(0, `rgba(255, 90, 40, ${0.10 + 0.10 * pulse})`);
    g.addColorStop(0.8, `rgba(255, 120, 50, ${0.05 + 0.05 * pulse})`);
    g.addColorStop(1, 'rgba(255, 120, 50, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(sx, sy, flare.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = `rgba(255, 140, 70, ${0.35 + 0.25 * pulse})`;
    ctx.setLineDash([6, 8]);
    ctx.beginPath();
    ctx.arc(sx, sy, flare.radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#ffb08a';
    ctx.font = '700 12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('SOLAR FLARE', sx, sy - flare.radius - 8);
  }
}

function drawStation(ctx, cam, time) {
  const sx = STATION.x - cam.x;
  const sy = STATION.y - cam.y;
  ctx.strokeStyle = 'rgba(127, 212, 255, 0.25)';
  ctx.lineWidth = 1;
  ctx.setLineDash([4, 6]);
  ctx.beginPath();
  ctx.arc(sx, sy, STATION.radius + SHIP.dockRadius, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  // Ring station: outer ring, spokes, hub.
  ctx.strokeStyle = '#9fc4e8';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(sx, sy, STATION.radius, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = '#5d7ea6';
  ctx.lineWidth = 3;
  for (let i = 0; i < 4; i += 1) {
    const a = time * 0.15 + (i * Math.PI) / 2;
    ctx.beginPath();
    ctx.moveTo(sx + Math.cos(a) * 16, sy + Math.sin(a) * 16);
    ctx.lineTo(sx + Math.cos(a) * STATION.radius, sy + Math.sin(a) * STATION.radius);
    ctx.stroke();
  }
  ctx.fillStyle = '#d7e6f7';
  ctx.beginPath();
  ctx.arc(sx, sy, 14, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#0b1526';
  ctx.beginPath();
  ctx.arc(sx, sy, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = CYAN;
  ctx.font = '700 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('BEACONHOME', sx, sy + STATION.radius + 20);
  ctx.fillStyle = MUTED;
  ctx.font = '11px system-ui, sans-serif';
  ctx.fillText('dock to refuel + bank cargo', sx, sy + STATION.radius + 36);
}

function drawSite(ctx, site, cam, state, time) {
  if (!site.revealed) return;
  const sx = site.x - cam.x;
  const sy = site.y - cam.y;
  if (sx < -120 || sx > cam.w + 120 || sy < -120 || sy > cam.h + 120) return;
  const r = site.radius;
  if (site.kind === 'derelict') {
    // A broken hull: dark plates, a blinking beacon.
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(0.5);
    ctx.fillStyle = '#5b6474';
    ctx.fillRect(-r, -r * 0.45, r * 2, r * 0.9);
    ctx.fillStyle = '#39404e';
    ctx.fillRect(-r * 0.6, -r * 0.9, r * 0.5, r * 1.8);
    ctx.fillStyle = '#2c3240';
    ctx.fillRect(r * 0.2, -r * 0.3, r * 0.7, r * 0.25);
    ctx.restore();
    const blink = Math.sin(time * 3) > 0;
    ctx.fillStyle = blink ? '#ff5a4a' : '#7a2a22';
    ctx.beginPath();
    ctx.arc(sx - r * 0.5, sy - r * 0.7, 3, 0, Math.PI * 2);
    ctx.fill();
  } else if (site.kind === 'anomaly') {
    const pulse = 0.5 + 0.5 * Math.sin(time * 2.4);
    const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, r * 2.2);
    g.addColorStop(0, `rgba(201, 139, 255, ${0.35 + 0.25 * pulse})`);
    g.addColorStop(1, 'rgba(201, 139, 255, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(sx, sy, r * 2.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#e6d4ff';
    ctx.beginPath();
    for (let i = 0; i < 6; i += 1) {
      const a = (i / 6) * Math.PI * 2 + time * 0.2;
      const x1 = sx + Math.cos(a) * r * 0.35;
      const y1 = sy + Math.sin(a) * r * 0.35;
      const x2 = sx + Math.cos(a) * r;
      const y2 = sy + Math.sin(a) * r;
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
    }
    ctx.strokeStyle = '#c98bff';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#f2e8ff';
    ctx.beginPath();
    ctx.arc(sx, sy, r * 0.3, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // A planet: disc, terminator shade, bands for gas giants, craters for rock.
    const g = ctx.createRadialGradient(sx - r * 0.35, sy - r * 0.35, r * 0.1, sx, sy, r);
    g.addColorStop(0, site.color);
    g.addColorStop(1, '#0a0c14');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(sx, sy, r, 0, Math.PI * 2);
    ctx.fill();
    if (site.band) {
      ctx.strokeStyle = site.band;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.ellipse(sx, sy, r * 1.05, r * 0.32, -0.35, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.25)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(sx, sy, r * 1.15, r * 0.4, -0.35, 0, Math.PI * 2);
      ctx.stroke();
    }
    if (site.kind === 'rock' || site.kind === 'ice') {
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      ctx.beginPath();
      ctx.arc(sx + r * 0.3, sy - r * 0.2, r * 0.22, 0, Math.PI * 2);
      ctx.arc(sx - r * 0.25, sy + r * 0.3, r * 0.16, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.18)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(sx, sy, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  // Charted tick, target ring, rich-vein mark, scan progress ring.
  if (site.charted) {
    ctx.strokeStyle = '#7be495';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(sx, sy, r + 8, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#7be495';
    ctx.font = '700 13px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('✓', sx + r + 12, sy - r - 4);
  }
  if (site.marked) {
    ctx.fillStyle = AMBER;
    ctx.font = '700 12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('★ RICH VEIN', sx, sy - r - 22);
  }
  ctx.fillStyle = site.charted ? '#9fe8b4' : INK;
  ctx.font = '700 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(site.name.toUpperCase(), sx, sy + r + 18);
  ctx.fillStyle = MUTED;
  ctx.font = '11px system-ui, sans-serif';
  const resource = RESOURCES[site.resource];
  ctx.fillText(
    site.charted ? `${SITE_KINDS[site.kind].label} · charted` : `${SITE_KINDS[site.kind].label} · ${resource.label} ${site.units}u`,
    sx, sy + r + 34,
  );
  if (state.scan && state.scan.site === site) {
    ctx.strokeStyle = CYAN;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(sx, sy, r + 14, -Math.PI / 2, -Math.PI / 2 + state.scan.progress * Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = CYAN;
    ctx.font = '700 12px system-ui, sans-serif';
    ctx.fillText(`SCANNING ${Math.round(state.scan.progress * 100)}%`, sx, sy - r - 38);
  }
}

function drawAsteroids(ctx, state, cam) {
  for (const rock of state.world.asteroids) {
    const sx = rock.x - cam.x;
    const sy = rock.y - cam.y;
    if (sx < -60 || sx > cam.w + 60 || sy < -60 || sy > cam.h + 60) continue;
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(rock.rot);
    ctx.fillStyle = '#6a6f7d';
    ctx.beginPath();
    for (let i = 0; i < 7; i += 1) {
      const a = (i / 7) * Math.PI * 2;
      const rr = rock.radius * (0.75 + ((i * 37) % 10) / 32);
      const px = Math.cos(a) * rr;
      const py = Math.sin(a) * rr;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.14)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.restore();
  }
}

function drawShip(ctx, state, cam, time) {
  const ship = state.ship;
  const sx = ship.x - cam.x;
  const sy = ship.y - cam.y;
  const blink = state.time < state.invulnerableUntil && Math.sin(time * 18) > 0;
  ctx.save();
  ctx.translate(sx, sy);
  ctx.rotate(ship.angle);
  if (ship.thrusting && !blink) {
    const flick = 14 + Math.sin(time * 40) * 5;
    const g = ctx.createLinearGradient(-14, 0, -14 - flick - 10, 0);
    g.addColorStop(0, 'rgba(255, 190, 90, 0.95)');
    g.addColorStop(1, 'rgba(255, 90, 40, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(-12, -5);
    ctx.lineTo(-14 - flick, 0);
    ctx.lineTo(-12, 5);
    ctx.closePath();
    ctx.fill();
  }
  ctx.globalAlpha = blink ? 0.35 : 1;
  // Kestrel skiff: a dart hull with swept wings and a cyan cockpit.
  ctx.fillStyle = '#e8edf5';
  ctx.beginPath();
  ctx.moveTo(18, 0);
  ctx.lineTo(-10, -11);
  ctx.lineTo(-5, 0);
  ctx.lineTo(-10, 11);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#3d6a94';
  ctx.beginPath();
  ctx.moveTo(14, -8);
  ctx.lineTo(-14, -13);
  ctx.lineTo(-8, -4);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(14, 8);
  ctx.lineTo(-14, 13);
  ctx.lineTo(-8, 4);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = CYAN;
  ctx.beginPath();
  ctx.arc(6, 0, 3.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  ctx.globalAlpha = 1;
  if (ship.docked) {
    ctx.fillStyle = CYAN;
    ctx.font = '700 12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('DOCKED — REFUELLING + BANKING', sx, sy - 26);
  }
}

function drawRoute(ctx, state, cam) {
  const ship = state.ship;
  const target = state.waypoint || (state.targetSite !== null
    ? state.world.sites.find((s) => s.id === state.targetSite) : null);
  if (!target) return;
  const tx = target.x - cam.x;
  const ty = target.y - cam.y;
  ctx.strokeStyle = 'rgba(127, 212, 255, 0.65)';
  ctx.lineWidth = 2;
  ctx.setLineDash([8, 7]);
  ctx.beginPath();
  ctx.moveTo(ship.x - cam.x, ship.y - cam.y);
  ctx.lineTo(tx, ty);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = CYAN;
  ctx.beginPath();
  ctx.arc(tx, ty, 5, 0, Math.PI * 2);
  ctx.fill();
  const d = Math.round(dist(ship.x, ship.y, target.x, target.y));
  ctx.font = '700 12px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(`${d} km`, tx + 10, ty - 8);
  if (state.ping.revealUntil > state.time) {
    const px = ship.x - cam.x + Math.cos(state.ping.bearing) * 90;
    const py = ship.y - cam.y + Math.sin(state.ping.bearing) * 90;
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(state.ping.bearing);
    ctx.fillStyle = '#c98bff';
    ctx.beginPath();
    ctx.moveTo(16, 0);
    ctx.lineTo(-8, -9);
    ctx.lineTo(-8, 9);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = '#e6d4ff';
    ctx.font = '700 12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`HIDDEN SIGNAL ~${state.ping.distance} km`, px, py - 18);
  }
}

function drawHud(ctx, state, w) {
  const ship = state.ship;
  panel(ctx, 12, 12, 340, 86);
  ctx.fillStyle = AMBER;
  ctx.font = '700 22px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(`${state.credits} cr`, 24, 40);
  ctx.fillStyle = MUTED;
  ctx.font = '12px system-ui, sans-serif';
  ctx.fillText(`hold ${ship.cargoUnits}/${SHIP.cargoMax}u · ${cargoValue(state)} cr`, 24, 60);
  ctx.fillStyle = INK;
  ctx.font = '600 12px system-ui, sans-serif';
  ctx.fillText(`sites charted ${state.chartedCount}/14`, 24, 80);
  bar(ctx, 208, 24, 120, 14, ship.fuel / SHIP.fuelMax, ship.fuel < 25 ? '#ff6a4a' : '#ffb454', `FUEL ${Math.round(ship.fuel)}`);
  bar(ctx, 208, 44, 120, 14, ship.hull / SHIP.hullMax, ship.hull < 30 ? '#ff6a4a' : '#7be495', `HULL ${Math.round(ship.hull)}`);

  panel(ctx, w / 2 - 90, 12, 180, 52);
  ctx.fillStyle = state.clock < 60 ? '#ff6a4a' : INK;
  ctx.font = '700 24px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(clockText(state), w / 2, 36);
  ctx.fillStyle = MUTED;
  ctx.font = '11px system-ui, sans-serif';
  ctx.fillText('EXPEDITION CLOCK', w / 2, 54);

  if (ship.fuel <= 0) {
    ctx.fillStyle = '#ff6a4a';
    ctx.font = '700 14px system-ui, sans-serif';
    ctx.textAlign = 'center';
    const wait = Math.max(0, 3 - state.rescueTimer);
    ctx.fillText(`OUT OF FUEL — tug arrives in ${wait.toFixed(1)}s (−${Math.min(SHIP.rescueCost, state.credits)} cr)`, w / 2, 86);
  }
}

function drawLog(ctx, state, w) {
  const entries = state.log.slice(-6);
  panel(ctx, w - 312, 12, 300, 26 + entries.length * 18);
  ctx.fillStyle = CYAN;
  ctx.font = '700 12px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('DISCOVERY LOG', w - 300, 30);
  ctx.font = '12px system-ui, sans-serif';
  entries.forEach((entry, i) => {
    const y = 50 + i * 18;
    ctx.fillStyle = MUTED;
    ctx.fillText(`T+${Math.floor(entry.t / 60)}:${String(Math.floor(entry.t % 60)).padStart(2, '0')}`, w - 300, y);
    ctx.fillStyle = INK;
    // The panel fits ~38 characters after the timestamp; longer lines are cut there,
    // never past the panel's edge.
    const text = entry.text.length > 38 ? `${entry.text.slice(0, 37)}…` : entry.text;
    ctx.fillText(text, w - 252, y);
  });
}

function drawMinimap(ctx, state, w, h) {
  const mw = 220;
  const mh = 160;
  const x = w - mw - 12;
  const y = h - mh - 12;
  panel(ctx, x, y, mw, mh);
  const sx = mw / WORLD.width;
  const sy = mh / WORLD.height;
  ctx.fillStyle = '#0a0f1e';
  ctx.fillRect(x + 1, y + 1, mw - 2, mh - 2);
  ctx.fillStyle = CYAN;
  ctx.fillRect(x + STATION.x * sx - 3, y + STATION.y * sy - 3, 6, 6);
  for (const site of state.world.sites) {
    if (!site.revealed) continue;
    ctx.fillStyle = site.color;
    ctx.globalAlpha = site.charted ? 1 : 0.55;
    ctx.beginPath();
    ctx.arc(x + site.x * sx, y + site.y * sy, site.charted ? 4 : 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    if (site.marked) {
      ctx.fillStyle = AMBER;
      ctx.font = '10px system-ui, sans-serif';
      ctx.fillText('★', x + site.x * sx + 5, y + site.y * sy + 3);
    }
  }
  const ship = state.ship;
  ctx.fillStyle = '#ffffff';
  ctx.save();
  ctx.translate(x + ship.x * sx, y + ship.y * sy);
  ctx.rotate(ship.angle);
  ctx.beginPath();
  ctx.moveTo(6, 0);
  ctx.lineTo(-4, -4);
  ctx.lineTo(-4, 4);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.strokeRect(x + 1, y + 1, mw - 2, mh - 2);
  ctx.fillStyle = MUTED;
  ctx.font = '11px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('CHART — THE VEIL REACH', x + 6, y + 14);
}

function drawBanner(ctx, state, w) {
  if (!state.banner) return;
  const { text, sub } = state.banner;
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(8, 12, 24, 0.85)';
  const bw = Math.max(420, ctx.measureText(text).width + 80);
  panel(ctx, w / 2 - bw / 2, 110, bw, 64);
  ctx.fillStyle = AMBER;
  ctx.font = '700 22px system-ui, sans-serif';
  ctx.fillText(text, w / 2, 136);
  ctx.fillStyle = INK;
  ctx.font = '13px system-ui, sans-serif';
  ctx.fillText(sub, w / 2, 158);
}

function drawHint(ctx, w, h) {
  ctx.fillStyle = 'rgba(223, 230, 242, 0.75)';
  ctx.font = '12px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('WASD / arrows thrust · click a planet to set course · Space deep ping · P pause · M mute', 14, h - 14);
}

function drawTitle(ctx, state, w, h) {
  ctx.fillStyle = 'rgba(4, 6, 15, 0.55)';
  ctx.fillRect(0, 0, w, h);
  ctx.textAlign = 'center';
  ctx.fillStyle = AMBER;
  ctx.font = '700 15px system-ui, sans-serif';
  ctx.fillText('M A K E . F U N   ·   S P A C E   E X P L O R A T I O N', w / 2, h / 2 - 150);
  ctx.fillStyle = '#f2f5fb';
  ctx.font = '700 72px system-ui, sans-serif';
  ctx.fillText('FARLIGHT', w / 2, h / 2 - 84);
  ctx.fillStyle = CYAN;
  ctx.font = '700 72px system-ui, sans-serif';
  ctx.fillText('SURVEY', w / 2, h / 2 - 12);
  ctx.fillStyle = INK;
  ctx.font = '16px system-ui, sans-serif';
  ctx.fillText('Pilot the skiff Kestrel through the Veil Reach. Scan fourteen sites, haul their', w / 2, h / 2 + 34);
  ctx.fillText('resources home to Beaconhome, and bank credits before the six-minute clock runs out.', w / 2, h / 2 + 58);
  ctx.fillStyle = MUTED;
  ctx.font = '14px system-ui, sans-serif';
  ctx.fillText('Fuel burns when you thrust · gas giants refuel a skimming ship · asteroids and flares hurt', w / 2, h / 2 + 92);
  ctx.fillText('Chart an anomaly or a derelict and it triangulates a hidden site onto your chart.', w / 2, h / 2 + 114);
  const blink = Math.sin(state.time * 3) > -0.2;
  if (blink) {
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 20px system-ui, sans-serif';
    ctx.fillText('PRESS SPACE TO LAUNCH', w / 2, h / 2 + 168);
  }
  ctx.fillStyle = MUTED;
  ctx.font = '12px system-ui, sans-serif';
  ctx.fillText('WASD / arrows thrust · click to set course · Space deep ping · P pause · M mute', w / 2, h - 18);
}

function drawPaused(ctx, w, h) {
  ctx.fillStyle = 'rgba(4, 6, 15, 0.6)';
  ctx.fillRect(0, 0, w, h);
  ctx.textAlign = 'center';
  ctx.fillStyle = INK;
  ctx.font = '700 40px system-ui, sans-serif';
  ctx.fillText('PAUSED', w / 2, h / 2 - 8);
  ctx.fillStyle = MUTED;
  ctx.font = '15px system-ui, sans-serif';
  ctx.fillText('Press P to resume', w / 2, h / 2 + 26);
}

function drawOver(ctx, state, w, h) {
  ctx.fillStyle = 'rgba(4, 6, 15, 0.72)';
  ctx.fillRect(0, 0, w, h);
  panel(ctx, w / 2 - 300, h / 2 - 190, 600, 380);
  ctx.textAlign = 'center';
  ctx.fillStyle = AMBER;
  ctx.font = '700 15px system-ui, sans-serif';
  ctx.fillText('E X P E D I T I O N   C O M P L E T E', w / 2, h / 2 - 152);
  ctx.fillStyle = '#f2f5fb';
  ctx.font = '700 40px system-ui, sans-serif';
  ctx.fillText(state.over.reason === 'hull' ? 'HULL LOST' : 'CLOCK EXPIRED', w / 2, h / 2 - 104);
  ctx.fillStyle = INK;
  ctx.font = '16px system-ui, sans-serif';
  const salvage = Math.floor(cargoValue(state) / 2);
  const total = state.credits + salvage;
  ctx.fillText(
    state.over.reason === 'hull'
      ? 'The Kestrel broke apart. Unbanked cargo was salvaged at half value.'
      : 'Six minutes are up. Unbanked cargo was salvaged at half value.',
    w / 2, h / 2 - 70,
  );
  ctx.fillStyle = AMBER;
  ctx.font = '700 34px system-ui, sans-serif';
  ctx.fillText(`${total} credits`, w / 2, h / 2 - 22);
  ctx.fillStyle = INK;
  ctx.font = '15px system-ui, sans-serif';
  ctx.fillText(`banked ${state.credits} cr  ·  salvage ${salvage} cr  ·  sites charted ${state.chartedCount}/14  ·  rescues ${state.rescued}`, w / 2, h / 2 + 8);
  ctx.fillStyle = CYAN;
  ctx.font = '700 22px system-ui, sans-serif';
  ctx.fillText(`Rank: ${rankFor(total)}`, w / 2, h / 2 + 48);
  ctx.fillStyle = MUTED;
  ctx.font = '13px system-ui, sans-serif';
  const best = state.log.filter((e) => e.text.startsWith('Charted')).slice(-3);
  best.forEach((entry, i) => {
    ctx.fillText(entry.text, w / 2, h / 2 + 82 + i * 20);
  });
  const blink = Math.sin(state.time * 3) > -0.2;
  if (blink) {
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 18px system-ui, sans-serif';
    ctx.fillText('PRESS SPACE TO FLY AGAIN', w / 2, h / 2 + 158);
  }
}

/**
 * Paint one frame. `view` is { width, height, camX, camY } in screen pixels; the camera
 * is the top-left world coordinate in view. The world is drawn in world space, the HUD
 * in screen space.
 */
export function render(ctx, state, view) {
  const { width: w, height: h, camX, camY } = view;
  const cam = { x: camX, y: camY, w, h };
  const time = state.time;
  drawBackground(ctx, cam, w, h, time);
  ctx.save();
  drawNebulae(ctx, state, cam);
  drawStars(ctx, state, cam, time);
  drawWorldBorder(ctx, cam);
  drawFlares(ctx, state, cam, time);
  drawStation(ctx, cam, time);
  for (const site of state.world.sites) drawSite(ctx, site, cam, state, time);
  drawAsteroids(ctx, state, cam);
  drawRoute(ctx, state, cam);
  drawShip(ctx, state, cam, time);
  ctx.restore();
  if (state.screen === SCREEN_TITLE) {
    drawTitle(ctx, state, w, h);
    return;
  }
  drawHud(ctx, state, w);
  drawLog(ctx, state, w);
  drawMinimap(ctx, state, w, h);
  drawBanner(ctx, state, w);
  drawHint(ctx, w, h);
  if (state.screen === SCREEN_PAUSED) drawPaused(ctx, w, h);
  if (state.screen === SCREEN_OVER) drawOver(ctx, state, w, h);
}
