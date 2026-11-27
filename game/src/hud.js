// DOM HUD: instruments, checklist, minimap, attitude, weather radar, feed, banners.
// No em dashes in any HUD string (unslop rule 13).
import { WORLD } from './sim.js';

const STAGES = [
  { id: 0, label: 'Take off, Base Selatan' },
  { id: 1, label: 'Aurora gates 8' },
  { id: 2, label: 'Supply drops 3' },
  { id: 3, label: 'Slalom buoys 10' },
  { id: 4, label: 'Rescue pickup' },
  { id: 5, label: 'Cross the blizzard' },
  { id: 6, label: 'Land, Base Utara' },
];

const OBJECTIVES = [
  ['Take off from Base Selatan', 'Full throttle, gentle pull up past 32 m/s'],
  ['Aurora gate run', 'Fly through the green rings, 8 in total'],
  ['Supply drop', 'Line up on a station, press X when the cue shows'],
  ['Iceberg slalom', 'Thread the orange buoys between the icebergs'],
  ['Rescue pickup', 'Land gently on the lit floe and take the scientist aboard'],
  ['Blizzard crossing', 'Hold heading north through the whiteout'],
  ['Land at Base Utara', 'Line up with the amber lights and flare gently'],
];

function $(id) { return document.getElementById(id); }

export function createHud() {
  const stagesEl = $('stages');
  stagesEl.innerHTML = STAGES.map((s) => `<div class="todo" id="stage-${s.id}">${s.label}</div>`).join('');
  const minimap = $('minimap').getContext('2d');
  const radar = $('radar').getContext('2d');
  const attitude = $('attitude').getContext('2d');
  const feedEl = $('feed');
  let feedCount = 0;

  function fmtTime(t) {
    const m = Math.floor(t / 60);
    const s = Math.floor(t % 60);
    return `${m}:${String(s).padStart(2, '0')}`;
  }

  function drawMinimap(sim) {
    const W = 170, H = 220;
    minimap.fillStyle = '#0a1428';
    minimap.fillRect(0, 0, W, H);
    const sx = (x) => W / 2 + (x / 700) * (W / 2);
    const sy = (z) => 8 + ((-z) / 7400) * (H - 16);
    // storm band
    minimap.fillStyle = 'rgba(200, 210, 230, 0.25)';
    minimap.fillRect(4, sy(WORLD.storm.z0), W - 8, sy(WORLD.storm.z1) - sy(WORLD.storm.z0));
    // runways
    minimap.fillStyle = '#ffb454';
    for (const r of WORLD.runways) minimap.fillRect(sx(r.x) - 2, sy(r.z + r.len / 2), 4, sy(r.z - r.len / 2) - sy(r.z + r.len / 2));
    // gates
    minimap.strokeStyle = '#5df2a6';
    for (const g of WORLD.gates) {
      minimap.beginPath();
      minimap.arc(sx(g.x), sy(g.z), 3, 0, Math.PI * 2);
      minimap.stroke();
    }
    // stations
    minimap.fillStyle = '#ff8c42';
    for (const st of WORLD.stations) {
      minimap.beginPath();
      minimap.arc(sx(st.x), sy(st.z), 3, 0, Math.PI * 2);
      minimap.fill();
    }
    // buoys
    minimap.fillStyle = '#2dd4bf';
    for (const b of WORLD.buoys) minimap.fillRect(sx(b.x) - 1.5, sy(b.z) - 1.5, 3, 3);
    // rescue floe
    minimap.strokeStyle = '#ffffff';
    minimap.beginPath();
    minimap.arc(sx(WORLD.rescueFloe.x), sy(WORLD.rescueFloe.z), 4, 0, Math.PI * 2);
    minimap.stroke();
    // trail
    minimap.strokeStyle = 'rgba(255,255,255,0.35)';
    minimap.beginPath();
    minimap.moveTo(sx(0), sy(0));
    minimap.lineTo(sx(sim.x), sy(sim.z));
    minimap.stroke();
    // plane
    const px = sx(sim.x), py = sy(sim.z);
    minimap.save();
    minimap.translate(px, py);
    minimap.rotate(-sim.heading);
    minimap.fillStyle = '#ffffff';
    minimap.beginPath();
    minimap.moveTo(0, -6); minimap.lineTo(4, 5); minimap.lineTo(-4, 5); minimap.closePath();
    minimap.fill();
    minimap.restore();
    // crates in the air
    minimap.fillStyle = '#ffd27a';
    for (const c of sim.crates) {
      minimap.beginPath();
      minimap.arc(sx(c.x), sy(c.z), 2.5, 0, Math.PI * 2);
      minimap.fill();
    }
  }

  function drawRadar(sim, time) {
    const W = 170, H = 46;
    radar.fillStyle = '#071022';
    radar.fillRect(0, 0, W, H);
    radar.fillStyle = 'rgba(200, 210, 230, 0.35)';
    const z0 = ((WORLD.storm.z0 - sim.z) / 1200) * H + H / 2;
    const z1 = ((WORLD.storm.z1 - sim.z) / 1200) * H + H / 2;
    radar.fillRect(0, Math.min(z0, z1), W, Math.abs(z1 - z0));
    // precipitation speckle, seeded by the clock so it shimmers
    radar.fillStyle = 'rgba(165, 216, 255, 0.7)';
    for (let i = 0; i < 26; i++) {
      const x = ((i * 53 + Math.floor(time * 7)) % 160) + 5;
      const y = ((i * 37 + Math.floor(time * 11)) % 40) + 3;
      radar.fillRect(x, y, 2, 2);
    }
    radar.fillStyle = '#ffffff';
    radar.beginPath();
    radar.arc(W / 2, H / 2, 3, 0, Math.PI * 2);
    radar.fill();
  }

  function drawAttitude(sim) {
    const S = 120, C = S / 2;
    attitude.save();
    attitude.clearRect(0, 0, S, S);
    attitude.beginPath();
    attitude.arc(C, C, C - 2, 0, Math.PI * 2);
    attitude.clip();
    const bank = sim.bank * 0.8;
    const pitchPx = Math.max(-1, Math.min(1, sim.vy / 30)) * 30;
    attitude.translate(C, C);
    attitude.rotate(-bank);
    attitude.translate(0, pitchPx);
    attitude.fillStyle = '#0e2a4a';
    attitude.fillRect(-C, -C, S, C);
    attitude.fillStyle = '#274b63';
    attitude.fillRect(-C, 0, S, C);
    attitude.strokeStyle = '#ffffff';
    attitude.lineWidth = 2;
    attitude.beginPath();
    attitude.moveTo(-C, 0); attitude.lineTo(C, 0);
    attitude.stroke();
    attitude.restore();
    attitude.strokeStyle = '#ffb454';
    attitude.lineWidth = 2;
    attitude.beginPath();
    attitude.moveTo(C - 18, C); attitude.lineTo(C - 6, C);
    attitude.moveTo(C + 6, C); attitude.lineTo(C + 18, C);
    attitude.moveTo(C, C - 4); attitude.lineTo(C, C + 4);
    attitude.stroke();
  }

  function stageProgress(sim) {
    if (sim.stage === 1) return `${sim.gatesPassed}/8 gates`;
    if (sim.stage === 2) return `${sim.dropsDone}/3 drops`;
    if (sim.stage === 3) return `${sim.buoysPassed}/10 buoys`;
    return '';
  }

  return {
    update(sim) {
      $('score').textContent = sim.score.toLocaleString('en-US');
      $('combo').textContent = `x${sim.combo.toFixed(1)}`;
      $('time').textContent = fmtTime(sim.time);
      $('speed').textContent = Math.round(sim.speed);
      $('alt').textContent = Math.max(0, Math.round(sim.y));
      $('heading').textContent = String(Math.round(((sim.heading * 180) / Math.PI % 360 + 360) % 360)).padStart(3, '0');
      $('vsi').textContent = (sim.vy >= 0 ? '+' : '') + sim.vy.toFixed(1);
      $('thr').textContent = `${Math.round(sim.throttle * 100)}%`;
      $('thrBar').style.width = `${sim.throttle * 100}%`;
      $('fuel').textContent = Math.round(sim.fuel);
      $('fuelBar').style.width = `${Math.max(0, (sim.fuel / 130) * 100)}%`;
      $('dmgBar').style.width = `${sim.damage}%`;
      $('cargo').textContent = `${sim.cargo} crate${sim.cargo === 1 ? '' : 's'}`;
      $('pax').textContent = sim.rescued ? '1 aboard' : 'none';
      const [obj, sub] = OBJECTIVES[sim.stage] ?? OBJECTIVES[0];
      $('objective').textContent = obj;
      $('subobjective').textContent = sub + (stageProgress(sim) ? ` (${stageProgress(sim)})` : '');
      for (const s of STAGES) {
        const el = $(`stage-${s.id}`);
        if (!el) continue;
        const cls = s.id < sim.stage || (sim.landed && s.id === 6) ? 'done' : s.id === sim.stage ? 'now' : 'todo';
        el.className = cls;
        el.textContent = (cls === 'done' ? '✓ ' : cls === 'now' ? '▸ ' : '· ') + s.label;
      }
      drawMinimap(sim);
      drawRadar(sim, sim.time);
      drawAttitude(sim);
    },
    feed(text) {
      const div = document.createElement('div');
      div.textContent = text;
      feedEl.prepend(div);
      feedCount += 1;
      while (feedEl.children.length > 4) feedEl.removeChild(feedEl.lastChild);
    },
    showCenter(big, small, showKeys) {
      $('centerBig').textContent = big;
      $('centerSmall').textContent = small;
      $('centerKeys').style.display = showKeys ? 'inline-block' : 'none';
      $('center').style.display = 'block';
    },
    hideCenter() { $('center').style.display = 'none'; },
    setStatus(text) { $('status').textContent = text; },
  };
}
