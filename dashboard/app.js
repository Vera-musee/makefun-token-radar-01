const R = window.RADAR;
const $ = (id) => document.getElementById(id);
const money = (v) => v >= 1e9 ? '$' + (v / 1e9).toFixed(2) + 'B'
  : v >= 1e6 ? '$' + (v / 1e6).toFixed(1) + 'M'
  : '$' + Math.round(v / 1e3) + 'K';
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => (
  { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

$('subtitle').textContent =
  `${R.rows.length} protocols record no token · snapshot ${R.as_of} · DefiLlama`;
$('stats').innerHTML = [
  [money(R.total_implied), 'total implied value'],
  [R.watchlist_size, 'watchlist covered'],
  [R.early_size, 'early finds'],
  [R.live_size, 'already trading'],
].map(([v, label]) => `<div class="stat"><b>${v}</b><span>${label}</span></div>`).join('');

$('model').innerHTML =
  `<b>How to read it:</b> implied value prices each protocol's TVL at the market-cap-to-TVL ` +
  `multiple that already-trading peers in its category carry in this snapshot ` +
  `(global median ${R.global_multiple}x), adjusted for 7-day growth, years tracked with no ` +
  `token recorded, and chain breadth. <span class="watch-dot">●</span> marks the ` +
  `$${R.floor_usd / 1e6}M watchlist; the rest are early finds below the floor.`;

const categories = [...new Set(R.rows.map((r) => r.category))].sort();
$('category').innerHTML += categories.map((c) => `<option>${esc(c)}</option>`).join('');
const chains = [...new Set(R.rows.flatMap((r) => r.chains))].sort();
$('chain').innerHTML += chains.map((c) => `<option>${esc(c)}</option>`).join('');

const params = new URLSearchParams(location.search);
for (const id of ['q', 'tier', 'category', 'chain', 'sort']) {
  if (params.get(id)) $(id).value = params.get(id);
}
if (params.get('watch')) $('watch').checked = true;

let selected = params.get('detail') || R.rows[0].slug;

function filtered() {
  const q = $('q').value.trim().toLowerCase();
  const rows = R.rows.filter((r) =>
    (!$('tier').value || r.tier === $('tier').value) &&
    (!$('category').value || r.category === $('category').value) &&
    (!$('chain').value || r.chains.includes($('chain').value)) &&
    (!$('watch').checked || r.watchlist) &&
    (!q || `${r.name} ${r.category} ${r.chains.join(' ')}`.toLowerCase().includes(q)));
  const sort = $('sort').value;
  if (sort === 'tvl') rows.sort((a, b) => b.tvl_usd - a.tvl_usd);
  if (sort === 'growth') rows.sort((a, b) => (b.change_7d ?? -999) - (a.change_7d ?? -999));
  if (sort === 'score') rows.sort((a, b) => b.score - a.score || a.rank - b.rank);
  return rows;
}

function delta(v) {
  if (v === null) return '<span class="flat">—</span>';
  const cls = v > 0.05 ? 'up' : v < -0.05 ? 'down' : 'flat';
  return `<span class="${cls}">${v > 0 ? '+' : ''}${v.toFixed(1)}%</span>`;
}

function renderRows() {
  const rows = filtered();
  $('empty').hidden = rows.length > 0;
  $('rows').innerHTML = rows.map((r) => `
    <button class="row row-grid ${r.slug === selected ? 'active' : ''}" data-slug="${esc(r.slug)}">
      <span class="rank">${r.rank}</span>
      <span>
        <span class="name">${r.watchlist ? '<span class="watch-dot">●</span> ' : ''}${esc(r.name)}
          <span class="tier tier-${r.tier}">${r.tier}</span></span>
        <span class="meta" style="display:block">${esc(r.category)} · ${esc(r.chains.slice(0, 3).join(', '))}${r.chains.length > 3 ? ` +${r.chains.length - 3}` : ''}</span>
      </span>
      <span class="value">${money(r.implied_value_usd)}</span>
      <span class="tvl hide-s">${money(r.tvl_usd)}</span>
      <span class="delta hide-s">${delta(r.change_7d)}</span>
      <span class="score"><b>${r.score}</b></span>
      <span class="chev">›</span>
    </button>`).join('');
  for (const el of document.querySelectorAll('.row')) {
    el.addEventListener('click', () => { selected = el.dataset.slug; renderRows(); renderDetail(); });
  }
}

function factor(label, value, width) {
  return `<div class="factor"><div class="flabel"><span>${label}</span><b>${value}</b></div>
    <div class="bar"><i style="width:${Math.max(4, Math.min(100, width))}%"></i></div></div>`;
}

function renderDetail() {
  const r = R.rows.find((x) => x.slug === selected) || R.rows[0];
  const years = r.age_days === null ? '—' : (r.age_days / 365).toFixed(1) + ' yrs';
  $('detail').innerHTML = `
    <h2>${esc(r.name)} <span class="tier tier-${r.tier}">${r.tier}</span></h2>
    <p class="sub">#${r.rank} · ${esc(r.category)} · ${esc(r.chains.join(', '))}${r.watchlist ? ' · watchlist' : ' · early find'}</p>
    <div class="big-label">Implied launch value</div>
    <div class="big-value">${money(r.implied_value_usd)}</div>
    <div class="signal">${esc(r.signal)}.</div>
    <div class="facts">
      <div class="fact"><b>${money(r.tvl_usd)}</b><span>TVL</span></div>
      <div class="fact"><b>${r.change_7d === null ? '—' : (r.change_7d > 0 ? '+' : '') + r.change_7d.toFixed(1) + '%'}</b><span>TVL, 7 days</span></div>
      <div class="fact"><b>${years}</b><span>tracked, no token recorded</span></div>
      <div class="fact"><b>${r.score} / 99</b><span>radar score</span></div>
    </div>
    <h3>Value model</h3>
    ${factor(`Category multiple (${r.peers} traded peers)`, r.multiple.toFixed(2) + 'x TVL', r.multiple / 3.2 * 100)}
    ${factor('Growth adjustment', 'x' + r.growth_factor.toFixed(2), (r.growth_factor - 0.8) / 0.5 * 100)}
    ${factor('Age adjustment', 'x' + r.age_factor.toFixed(2), (r.age_factor - 0.85) / 0.35 * 100)}
    ${factor('Chain breadth', 'x' + r.breadth_factor.toFixed(2), (r.breadth_factor - 0.95) / 0.2 * 100)}
    ${factor('Launch plausibility', 'x' + r.launch_factor.toFixed(2), r.launch_factor * 100)}
    <h3>Farm plan</h3>
    <div class="plan-head">
      <span class="pill">Budget ${esc(r.budget)}</span>
      <span class="pill">${esc(r.horizon)}</span>
    </div>
    <ol class="steps">${r.farm_steps.map((s) => `<li>${esc(s)}</li>`).join('')}</ol>`;
}

for (const id of ['q', 'tier', 'category', 'chain', 'watch', 'sort']) {
  $(id).addEventListener('input', renderRows);
  $(id).addEventListener('change', renderRows);
}

$('foot').textContent =
  `Board of ${R.rows.length} pre-token protocols from ${R.universe} tracked; ` +
  `${R.live_size} whose token already trades are set aside as the pricing reference. ` +
  `Implied value is this radar's estimate, not a promise of a launch.`;

renderRows();
renderDetail();
