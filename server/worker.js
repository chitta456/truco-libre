// ARCHIVO GENERADO con `npm run build:server` desde server/src/. No editarlo: se pega entero en el panel de Cloudflare.
// src/compat.ts
/**
* Versión de esta app (la de package.json). Se sube al armar cada versión para Play (LANZAMIENTO.md). El servidor
* publica la última lanzada; si es más nueva que esta, se sugiere actualizar con un cartelito que se puede cerrar
* (sin bloquear nada: el bloqueo es solo por NET_VERSION/API_VERSION).
*/
var APP_VERSION = "0.3.0";
/** XP por partida terminada: ganar da el doble. A 30 vale el doble que a 15; a 6 exacto, menos (es corta). */
function matchXp(f) {
	const base = f.exact ? 6 : f.target >= 30 ? 30 : 15;
	return f.won ? base * 2 : base;
}
/** XP por desafío del día cumplido (fácil, medio, difícil). */
var DAILY_XP = [
	40,
	60,
	80
];
var EMPTY_PASS = {
	season: "",
	xp: 0,
	level: 0
};
var levelFor = (season, xp) => Math.min(30, Math.floor(xp / season.levelXp));
/** La temporada de una fecha, de una lista (o null si no hay ninguna en curso). */
function seasonAt(list, date) {
	return list.find((s) => s.start <= date && date < s.end) ?? null;
}
/** Los artículos del camino gratis hasta un nivel (al crear una cuenta con progreso del celular). */
function freeItemsUpTo(season, level) {
	return season.free.slice(0, level).flatMap((r) => r.item ? [r.item] : []);
}
/** Cómo se consigue cada artículo de una temporada (el texto que muestra la tienda). */
function unlockText(season, kind, id) {
	const key = `${kind}:${id}`;
	if (season.star?.item === key) return season.star.how;
	const free = season.free.findIndex((r) => r.item === key);
	if (free >= 0) return `${season.short} · pase, nivel ${free + 1}`;
	const premium = season.premium?.findIndex((r) => r.item === key) ?? -1;
	if (premium >= 0) return `${season.short} · pase premium, nivel ${premium + 1}`;
	return season.short;
}
// src/engine/cards.ts
var SUITS = [
	"espada",
	"basto",
	"oro",
	"copa"
];
var RANKS = [
	1,
	2,
	3,
	4,
	5,
	6,
	7,
	10,
	11,
	12
];
SUITS.flatMap((s) => RANKS.map((r) => `${r}-${s}`));
[...Array.from({ length: 14 }, (_, i) => 20 + i)];
// src/seasons/tools.ts
/**
* Arma un camino de 30 niveles: `base` monedas en cada nivel, salvo los que se indican (nivel -> premio).
* Ejemplo: track(50, { 5: { coins: 100 }, 15: { item: 'dorso:beta' } }).
*/
function track(base, special) {
	return Array.from({ length: 30 }, (_, i) => special[i + 1] ?? { coins: base });
}
// src/seasons/t0-beta.ts
/** El regalo para los que entran con Google durante la beta (lo da el servidor; ver server/src/cuentas.ts). */
var BETA_GIFT = "mazo:fundador";
// src/seasons/index.ts
/**
* Todas las temporadas, en orden. NUNCA borrar una pasada: sus artículos siguen siendo de los que los ganaron (la
* tienda y el servidor los buscan acá). Para agregar una: PASES.md.
*/
var SEASONS = [{
	id: "t0",
	name: "Temporada 0: la beta",
	short: "Temporada 0",
	theme: "Para los primeros que se sentaron a la mesa.",
	start: "2026-12-01",
	end: "2027-02-01",
	levelXp: 300,
	free: track(50, {
		5: { coins: 100 },
		10: { coins: 100 },
		15: { item: "dorso:beta" },
		20: { coins: 150 },
		25: { coins: 200 },
		30: { item: "mantel:beta" }
	}),
	star: {
		item: BETA_GIFT,
		how: "Regalo por entrar con Google durante la beta"
	},
	items: [
		{
			kind: "mazo",
			id: "fundador",
			name: "Fundador",
			text: "Para los que probaron el juego antes que nadie. ¡Gracias!",
			look: {
				paper: "#fbf5e4",
				paperOro: "#fbedc4",
				edge: "#b8860b",
				panel: "#fff8e3",
				gold: "#d9a521",
				seal: "FUNDADOR",
				sealInk: "#9a7414",
				suits: {
					espada: {
						pip: "#2f5fb8",
						pipInk: "#0f2a5c",
						ink: "#1e3a8a"
					},
					basto: {
						pip: "#2f7d3a",
						pipInk: "#0f3d18",
						ink: "#14532d"
					},
					oro: {
						pip: "#e3aa1c",
						pipInk: "#7a5300",
						ink: "#8a5300"
					},
					copa: {
						pip: "#c0392b",
						pipInk: "#5c0f0f",
						ink: "#991b1b"
					}
				}
			}
		},
		{
			kind: "dorso",
			id: "beta",
			name: "Sello beta",
			text: "Verde botella y dorado, con la β de la primera temporada.",
			look: {
				bg: "#0f3d24",
				inner: "#14532d",
				line: "#e8c66a",
				accent: "#e8c66a",
				pattern: "sello",
				text: "β"
			}
		},
		{
			kind: "mantel",
			id: "beta",
			name: "Paño de la beta",
			text: "Verde botella con rayas finas: el de la primera temporada.",
			look: {
				hi: "#2a6b4f",
				mid: "#1c4d38",
				dark: "#0f2e21",
				texture: "pano",
				pattern: "rayas"
			}
		}
	]
}];
Promise.resolve();
// src/rewards.ts
/** Ganar: según lo larga que es. Perder (terminándola): algo igual, para que jugar siempre sume. */
function matchCoins(f) {
	if (!f.won) return 5;
	if (f.exact) return 10;
	return f.target >= 30 ? 35 : 20;
}
var TIER_REWARD = [
	40,
	70,
	100
];
var hand = (test) => (f) => f.type === "hand" && test(f) ? 1 : 0;
var match = (test) => (f) => f.type === "match" && test(f) ? 1 : 0;
var CHALLENGES = [
	{
		id: "jugar3",
		tier: 0,
		text: "Terminá 3 partidas",
		goal: 3,
		count: match(() => true)
	},
	{
		id: "envidos3",
		tier: 0,
		text: "Ganá 3 envidos",
		goal: 3,
		count: hand((f) => f.envidoWon)
	},
	{
		id: "truco3",
		tier: 0,
		text: "Ganá 3 manos con el truco querido",
		goal: 3,
		count: hand((f) => f.trucoLevel >= 1 && f.trucoWon)
	},
	{
		id: "noquiero2",
		tier: 0,
		text: "Cantá truco y que no te lo quieran 2 veces",
		goal: 2,
		count: hand((f) => f.noQuiero)
	},
	{
		id: "manos10",
		tier: 0,
		text: "Ganá 10 manos",
		goal: 10,
		count: hand((f) => f.trucoWon)
	},
	{
		id: "ganar2",
		tier: 1,
		text: "Ganá 2 partidas",
		goal: 2,
		count: match((f) => f.won)
	},
	{
		id: "envido25",
		tier: 1,
		text: "Ganá un envido querido con 25 o menos",
		goal: 1,
		count: hand((f) => f.envidoWon && f.envidoQuerido && f.tantos !== null && f.tantos <= 25)
	},
	{
		id: "mentira",
		tier: 1,
		text: "Cantá envido con 20 o menos y que no te lo quieran",
		goal: 1,
		count: hand((f) => f.envidoWon && !f.envidoQuerido && f.envidoMine && f.tantos !== null && f.tantos <= 20)
	},
	{
		id: "real",
		tier: 1,
		text: "Ganá un real envido querido",
		goal: 1,
		count: hand((f) => f.envidoWon && f.envidoQuerido && f.envidoCalls.includes("real"))
	},
	{
		id: "retruco",
		tier: 1,
		text: "Ganá una mano con retruco querido",
		goal: 1,
		count: hand((f) => f.trucoLevel >= 2 && f.trucoWon)
	},
	{
		id: "a30",
		tier: 1,
		text: "Ganá una partida a 30",
		goal: 1,
		count: match((f) => f.won && !f.exact && f.target >= 30)
	},
	{
		id: "equipo",
		tier: 1,
		text: "Ganá una partida en equipo",
		goal: 1,
		count: match((f) => f.won && f.size > 1)
	},
	{
		id: "picara",
		tier: 1,
		text: "Ganale una partida a la Pícara",
		goal: 1,
		count: match((f) => f.won && f.rival === "picara")
	},
	{
		id: "falta",
		tier: 2,
		text: "Ganá un falta envido querido",
		goal: 1,
		count: hand((f) => f.envidoWon && f.envidoQuerido && f.envidoCalls.includes("falta"))
	},
	{
		id: "vale4",
		tier: 2,
		text: "Ganá una mano con vale cuatro querido",
		goal: 1,
		count: hand((f) => f.trucoLevel >= 3 && f.trucoWon)
	},
	{
		id: "paliza",
		tier: 2,
		text: "Ganá una partida sin que el rival llegue a la mitad",
		goal: 1,
		count: match((f) => f.won && f.theirs < f.target / 2)
	}
];
function hash(text) {
	let h = 0x811c9dc5;
	for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
	return h >>> 0;
}
/** Los tres desafíos de un día (fácil, medio, difícil): los mismos todo el día, en cualquier dispositivo. */
function dailyFor(date) {
	return [
		0,
		1,
		2
	].map((tier) => {
		const pool = CHALLENGES.filter((c) => c.tier === tier);
		return pool[hash(`${date}#${tier}`) % pool.length];
	});
}
var ZERO_STATS = {
	matches: 0,
	wins: 0,
	faltas: 0,
	vale4: 0,
	envido33: 0,
	envido7: 0,
	picara: 0,
	trios: 0,
	red: 0,
	lessons: 0,
	dailies: 0
};
var ACHIEVEMENTS = [
	{
		id: "win1",
		title: "Primera victoria",
		text: "Ganá una partida.",
		stat: "wins",
		goal: 1,
		reward: 50
	},
	{
		id: "win10",
		title: "Le agarraste la mano",
		text: "Ganá 10 partidas.",
		stat: "wins",
		goal: 10,
		reward: 150
	},
	{
		id: "win50",
		title: "De la casa",
		text: "Ganá 50 partidas.",
		stat: "wins",
		goal: 50,
		reward: 400
	},
	{
		id: "win200",
		title: "Leyenda del boliche",
		text: "Ganá 200 partidas.",
		stat: "wins",
		goal: 200,
		reward: 1e3
	},
	{
		id: "falta5",
		title: "A todo o nada",
		text: "Ganá 5 faltas envido queridos.",
		stat: "faltas",
		goal: 5,
		reward: 250
	},
	{
		id: "vale5",
		title: "Vale cuatro",
		text: "Ganá 5 manos con vale cuatro querido.",
		stat: "vale4",
		goal: 5,
		reward: 250
	},
	{
		id: "e33",
		title: "Treinta y tres",
		text: "Ganá un envido con 33.",
		stat: "envido33",
		goal: 1,
		reward: 100
	},
	{
		id: "e7",
		title: "Con lo justo",
		text: "Ganá un envido querido con 7 o menos.",
		stat: "envido7",
		goal: 1,
		reward: 150
	},
	{
		id: "picara",
		title: "Más pícaro que la Pícara",
		text: "Ganale una partida a la Pícara.",
		stat: "picara",
		goal: 1,
		reward: 100
	},
	{
		id: "trio",
		title: "Tres contra tres",
		text: "Ganá una partida de 3 contra 3.",
		stat: "trios",
		goal: 1,
		reward: 100
	},
	{
		id: "red",
		title: "Entre amigos",
		text: "Ganá una partida en red.",
		stat: "red",
		goal: 1,
		reward: 150
	},
	{
		id: "lecciones",
		title: "Alumno aplicado",
		text: "Hacé las 5 lecciones de Aprender.",
		stat: "lessons",
		goal: 5,
		reward: 100
	},
	{
		id: "diarios21",
		title: "Constante",
		text: "Completá 21 desafíos del día.",
		stat: "dailies",
		goal: 21,
		reward: 300
	}
];
var SEEN_MAX = 60;
/**
* Suma lo que pasó: estadísticas, desafíos del día, logros y el pase de la temporada. Devuelve el progreso nuevo y
* lo ganado (el que llama suma monedas y artículos al inventario). lessons = lecciones hechas.
*/
function applyFacts(p, facts, date, lessons) {
	const season = seasonAt(SEASONS, date);
	const pass = season && p.pass.season === season.id ? { ...p.pass } : {
		...EMPTY_PASS,
		season: season?.id ?? ""
	};
	const stats = {
		...ZERO_STATS,
		...p.stats
	};
	const daily = p.daily.date === date ? {
		date,
		done: { ...p.daily.done },
		paid: [...p.daily.paid]
	} : {
		date,
		done: {},
		paid: []
	};
	const seen = [...p.seen];
	const claimed = [...p.claimed];
	const gains = [];
	const todays = dailyFor(date);
	for (const f of facts) {
		if (seen.includes(f.key)) continue;
		seen.push(f.key);
		if (f.type === "hand") {
			if (f.envidoWon && f.tantos === 33) stats.envido33++;
			if (f.envidoWon && f.envidoQuerido && f.tantos !== null && f.tantos <= 7) stats.envido7++;
			if (f.envidoWon && f.envidoQuerido && f.envidoCalls.includes("falta")) stats.faltas++;
			if (f.trucoWon && f.trucoLevel >= 3) stats.vale4++;
		} else {
			stats.matches++;
			if (f.won) {
				stats.wins++;
				if (f.rival === "picara") stats.picara++;
				if (f.rival === "red") stats.red++;
				if (f.size === 3) stats.trios++;
			}
			gains.push({
				coins: matchCoins(f),
				text: f.won ? "Ganaste la partida" : "Partida terminada",
				source: "match"
			});
			pass.xp += matchXp(f);
		}
		for (const c of todays) {
			if (daily.paid.includes(c.id)) continue;
			const n = Math.min(c.goal, (daily.done[c.id] ?? 0) + c.count(f));
			daily.done[c.id] = n;
			if (n >= c.goal) {
				daily.paid.push(c.id);
				stats.dailies++;
				gains.push({
					coins: TIER_REWARD[c.tier],
					text: `Desafío: ${c.text}`,
					source: "daily"
				});
				pass.xp += DAILY_XP[c.tier];
			}
		}
	}
	stats.lessons = Math.max(stats.lessons, lessons);
	for (const a of ACHIEVEMENTS) {
		if (claimed.includes(a.id) || stats[a.stat] < a.goal) continue;
		claimed.push(a.id);
		gains.push({
			coins: a.reward,
			text: `Logro: ${a.title}`,
			source: "achievement"
		});
	}
	if (season) {
		const reached = levelFor(season, pass.xp);
		for (let level = pass.level + 1; level <= reached; level++) {
			const r = season.free[level - 1];
			gains.push({
				coins: r.coins ?? 0,
				...r.item ? { item: r.item } : {},
				text: `Pase: nivel ${level}`,
				source: "pass"
			});
		}
		pass.level = Math.max(pass.level, reached);
	} else pass.xp = 0;
	return {
		progress: {
			stats,
			daily,
			claimed,
			seen: seen.slice(-60),
			pass
		},
		gains
	};
}
/** Un progreso armado con lo que se pueda rescatar (lo guardado o lo que manda un cliente). */
function cleanProgress(raw) {
	const p = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
	const strings = (v, max) => Array.isArray(v) ? v.filter((x) => typeof x === "string" && x.length <= 160).slice(-max) : [];
	const count = (v) => typeof v === "number" && Number.isFinite(v) && v >= 0 ? Math.min(Math.floor(v), 1e6) : 0;
	const rawStats = p.stats && typeof p.stats === "object" ? p.stats : {};
	const stats = { ...ZERO_STATS };
	for (const k of Object.keys(stats)) stats[k] = count(rawStats[k]);
	const d = p.daily && typeof p.daily === "object" ? p.daily : {};
	const done = {};
	if (d.done && typeof d.done === "object") {
		for (const [k, v] of Object.entries(d.done)) if (CHALLENGES.some((c) => c.id === k)) done[k] = count(v);
	}
	return {
		stats,
		daily: {
			date: typeof d.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d.date) ? d.date : "",
			done,
			paid: strings(d.paid, 3)
		},
		claimed: strings(p.claimed, ACHIEVEMENTS.length).filter((id) => ACHIEVEMENTS.some((a) => a.id === id)),
		seen: strings(p.seen, SEEN_MAX),
		pass: cleanPass(p.pass)
	};
}
/** El pase guardado: de una temporada que existe, con el nivel que corresponde a su XP como máximo. */
function cleanPass(raw, maxXp = 1e6) {
	const r = raw && typeof raw === "object" ? raw : {};
	const season = SEASONS.find((s) => s.id === r.season);
	if (!season) return EMPTY_PASS;
	const xp = typeof r.xp === "number" && Number.isFinite(r.xp) && r.xp >= 0 ? Math.min(Math.floor(r.xp), maxXp) : 0;
	const level = typeof r.level === "number" && Number.isInteger(r.level) ? Math.max(0, Math.min(r.level, levelFor(season, xp))) : 0;
	return {
		season: season.id,
		xp,
		level
	};
}
/**
* Lo que manda un cliente, revisado (el servidor no confía): tipos, rangos y que una partida ganada tenga sentido.
* Lo que no cierra se descarta.
*/
function sanitizeFacts(raw, max = 60) {
	if (!Array.isArray(raw)) return [];
	const bool = (v) => v === true;
	const int = (v, lo, hi) => typeof v === "number" && Number.isInteger(v) && v >= lo && v <= hi;
	const out = [];
	for (const f of raw.slice(0, max)) {
		if (!f || typeof f !== "object") continue;
		const r = f;
		if (typeof r.key !== "string" || !r.key || r.key.length > 160) continue;
		if (r.type === "hand") {
			const calls = Array.isArray(r.envidoCalls) ? r.envidoCalls : [];
			if (calls.length > 6 || !calls.every((c) => c === "envido" || c === "real" || c === "falta")) continue;
			if (!(r.tantos === null || int(r.tantos, 0, 33)) || !int(r.trucoLevel, 0, 3)) continue;
			const envidoWon = bool(r.envidoWon) && calls.length > 0;
			out.push({
				type: "hand",
				key: r.key,
				envidoWon,
				envidoQuerido: bool(r.envidoQuerido),
				envidoCalls: calls,
				tantos: r.tantos,
				envidoMine: bool(r.envidoMine),
				trucoLevel: r.trucoLevel,
				trucoWon: bool(r.trucoWon),
				noQuiero: bool(r.noQuiero) && bool(r.trucoWon)
			});
		} else if (r.type === "match") {
			if (!int(r.target, 1, 40) || !int(r.size, 1, 3) || !int(r.mine, 0, 80) || !int(r.theirs, 0, 80)) continue;
			if (r.rival !== "calculadora" && r.rival !== "picara" && r.rival !== "red") continue;
			const won = bool(r.won);
			const exact = bool(r.exact);
			const target = r.target;
			if (!exact && (won ? r.mine < target : r.theirs < target)) continue;
			out.push({
				type: "match",
				key: r.key,
				won,
				target,
				exact,
				size: r.size,
				rival: r.rival,
				mine: r.mine,
				theirs: r.theirs
			});
		}
	}
	return out;
}
/** Todo: lo de la tienda y lo de las temporadas (que no se vende: sale del pase o es un regalo). */
var CATALOG = [...[
	{
		kind: "mazo",
		id: "dibujado",
		name: "Clásico",
		text: "El naipe español de siempre, dibujado.",
		price: 0
	},
	{
		kind: "mazo",
		id: "moderno",
		name: "Moderno",
		text: "Limpio: número grande y el palo.",
		price: 0
	},
	{
		kind: "mazo",
		id: "antiguo",
		name: "Antiguo",
		text: "Papel gastado y tintas de almacén de ramos generales.",
		price: 600
	},
	{
		kind: "mazo",
		id: "acuarela",
		name: "Acuarela",
		text: "Colores suaves, pintados a mano.",
		price: 800
	},
	{
		kind: "mazo",
		id: "noche",
		name: "Nocturno",
		text: "Cartas oscuras con pintas que brillan.",
		price: 1200
	},
	{
		kind: "mazo",
		id: "lujo",
		name: "De lujo",
		text: "Marfil con filete de oro.",
		price: 2e3
	},
	{
		kind: "dorso",
		id: "rojo",
		name: "Rojo clásico",
		text: "El de toda la vida.",
		price: 0
	},
	{
		kind: "dorso",
		id: "azul",
		name: "Azul",
		text: "El mismo dibujo, en azul.",
		price: 300
	},
	{
		kind: "dorso",
		id: "guarda",
		name: "Guarda verde",
		text: "Rombos en verde y crema.",
		price: 500
	},
	{
		kind: "dorso",
		id: "celeste",
		name: "Celeste y blanco",
		text: "Franjas con un sol en el medio.",
		price: 700
	},
	{
		kind: "dorso",
		id: "oro",
		name: "Negro y oro",
		text: "Negro con doble filete dorado.",
		price: 1e3
	},
	{
		kind: "dorso",
		id: "fileteado",
		name: "Fileteado",
		text: "Volutas de colores, como en los carros porteños.",
		price: 1500
	},
	{
		kind: "mantel",
		id: "verde",
		name: "Paño verde",
		text: "La mesa de siempre.",
		price: 0
	},
	{
		kind: "mantel",
		id: "azul",
		name: "Paño azul",
		text: "Azul noche.",
		price: 400
	},
	{
		kind: "mantel",
		id: "bordo",
		name: "Paño bordó",
		text: "Rojo vino, de club.",
		price: 600
	},
	{
		kind: "mantel",
		id: "grafito",
		name: "Grafito",
		text: "Gris casi negro: las cartas resaltan.",
		price: 800
	},
	{
		kind: "mantel",
		id: "cuero",
		name: "Cuero",
		text: "Cuero curtido con costura.",
		price: 1200
	},
	{
		kind: "mantel",
		id: "bodegon",
		name: "Mantel de bodegón",
		text: "Cuadros rojos, como en la cantina.",
		price: 1800
	}
], ...SEASONS.flatMap((s) => s.items.map((i) => ({
	...i,
	price: 0,
	unlock: unlockText(s, i.kind, i.id)
})))];
var keyOf = (item) => `${item.kind}:${item.id}`;
function findItem(kind, id) {
	return CATALOG.find((i) => i.kind === kind && i.id === id);
}
/** Un artículo por su clave ('dorso:beta'). */
var itemByKey = (key) => CATALOG.find((i) => keyOf(i) === key);
var EMPTY_INVENTORY = {
	coins: 0,
	owned: []
};
function owns(inv, item) {
	return item.price === 0 && !item.unlock || inv.owned.includes(keyOf(item));
}
/** Se puede comprar con monedas (lo de temporada no). */
var forSale = (item) => !item.unlock;
/** Suma artículos (premios del pase, regalos) sin repetir. */
function grant(inv, keys) {
	const fresh = keys.filter((k) => !inv.owned.includes(k));
	return fresh.length ? {
		...inv,
		owned: [...inv.owned, ...fresh]
	} : inv;
}
function canAfford(inv, item) {
	return inv.coins >= item.price;
}
/** Inventario nuevo con la compra hecha, o null si no alcanza. Comprar algo que ya se tiene no cambia nada. */
function buy(inv, item) {
	if (owns(inv, item)) return inv;
	if (!forSale(item) || !canAfford(inv, item)) return null;
	return {
		coins: inv.coins - item.price,
		owned: [...inv.owned, keyOf(item)]
	};
}
/** Un inventario armado con lo que se pueda rescatar (sin monedas negativas ni cosas que no existen). */
function cleanInventory(raw, fallback = EMPTY_INVENTORY) {
	if (!raw || typeof raw !== "object" || Array.isArray(raw)) return fallback;
	const inv = raw;
	const coins = typeof inv.coins === "number" && Number.isFinite(inv.coins) && inv.coins >= 0 ? Math.floor(inv.coins) : 0;
	const keys = new Set(CATALOG.map(keyOf));
	const owned = Array.isArray(inv.owned) ? inv.owned.filter((k) => typeof k === "string" && keys.has(k)) : [];
	return {
		coins,
		owned: [...new Set(owned)]
	};
}
// src/friends.ts
/**
* Amigos (pedido de Adriano, 14/12/2026): agregarse con un código de amigo (o el link para WhatsApp) o buscando por
* nombre, y retarse a partidas 1 contra 1. Sin chat. Solo con cuenta de Google: el servidor guarda el nombre de
* Personalizar, el código, la lista de amigos, si estás conectado y las ganadas y perdidas entre amigos.
* Esto es lo que comparten la app y el servidor (server/src/amigos.ts).
*/
/** Sin I, O, 0 ni 1 (como los códigos de sala), para dictarlo sin confusiones. */
var ALPHABET$1 = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
/** Un reto sin contestar se vence a los 2 minutos. */
var CHALLENGE_TTL_MS = 12e4;
function randomFriendCode(rng = Math.random) {
	let code = "";
	for (let i = 0; i < 6; i++) code += ALPHABET$1[Math.floor(rng() * 32)];
	return code;
}
/** Lo que escribió la persona, como código de amigo; null si no es uno. */
function parseFriendCode(input) {
	if (typeof input !== "string") return null;
	const code = input.toUpperCase().replace(/[^A-Z0-9]/g, "");
	if (code.length !== 6) return null;
	return [...code].every((c) => ALPHABET$1.includes(c)) ? code : null;
}
/**
* El nombre que ven los amigos: sin espacios de más ni caracteres raros, de 2 a 20. Letras (con tildes), números,
* espacios y . - _ '. null si no sirve.
*/
function cleanName(input) {
	if (typeof input !== "string") return null;
	const name = input.normalize("NFC").replace(/[^\p{L}\p{N} .\-_']/gu, "").replace(/\s+/g, " ").trim();
	if (name.length < 2 || name.length > 20) return null;
	return /[\p{L}\p{N}]/u.test(name) ? name : null;
}
/** Para buscar: minúsculas y sin tildes ("José" lo encuentra "jose"). */
function searchKey(input) {
	return input.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/\s+/g, " ").trim();
}
var cleanRules = (r) => (r.points === 15 || r.points === 30) && typeof r.flor === "boolean" ? {
	points: r.points,
	flor: r.flor
} : null;
// src/reactions.ts
var REACTIONS = {
	"e:risa": {
		kind: "emoji",
		text: "😂",
		label: "Risa"
	},
	"e:sorpresa": {
		kind: "emoji",
		text: "😮",
		label: "Sorpresa"
	},
	"e:canchero": {
		kind: "emoji",
		text: "😎",
		label: "Canchero"
	},
	"e:pensando": {
		kind: "emoji",
		text: "🤔",
		label: "Pensando"
	},
	"e:enojo": {
		kind: "emoji",
		text: "😡",
		label: "Enojo"
	},
	"e:aplauso": {
		kind: "emoji",
		text: "👏",
		label: "Aplauso"
	},
	"e:porfa": {
		kind: "emoji",
		text: "🙏",
		label: "Por favor"
	},
	"e:mate": {
		kind: "emoji",
		text: "🧉",
		label: "Mate"
	},
	"f:buena": {
		kind: "frase",
		text: "¡Buena!",
		label: "¡Buena!"
	},
	"f:mala": {
		kind: "frase",
		text: "¡Uh, qué mala!",
		label: "¡Uh, qué mala!"
	},
	"f:toma": {
		kind: "frase",
		text: "¡Tomá!",
		label: "¡Tomá!"
	},
	"f:yahora": {
		kind: "frase",
		text: "¿Y ahora?",
		label: "¿Y ahora?"
	},
	"f:miravos": {
		kind: "frase",
		text: "Mirá vos…",
		label: "Mirá vos…"
	},
	"f:vamos": {
		kind: "frase",
		text: "¡Vamos!",
		label: "¡Vamos!"
	},
	"f:bien": {
		kind: "frase",
		text: "Bien jugado",
		label: "Bien jugado"
	},
	"f:suerte": {
		kind: "frase",
		text: "¡Suerte!",
		label: "¡Suerte!"
	},
	"s:mate": {
		kind: "sticker",
		text: "Mate",
		label: "Sticker: mate humeante"
	},
	"s:fosforo": {
		kind: "sticker",
		text: "Fósforo",
		label: "Sticker: fósforo prendido"
	},
	"s:risa": {
		kind: "sticker",
		text: "Carta muerta de risa",
		label: "Sticker: carta muerta de risa"
	},
	"s:llanto": {
		kind: "sticker",
		text: "Carta llorando",
		label: "Sticker: carta llorando"
	},
	"s:macho": {
		kind: "sticker",
		text: "El macho",
		label: "Sticker: el ancho de espada"
	},
	"s:saludo": {
		kind: "sticker",
		text: "Saludo",
		label: "Sticker: sombrero que saluda"
	}
};
var REACTION_IDS = Object.keys(REACTIONS);
REACTION_IDS.filter((r) => REACTIONS[r].kind === "emoji");
REACTION_IDS.filter((r) => REACTIONS[r].kind === "frase");
REACTION_IDS.filter((r) => REACTIONS[r].kind === "sticker");
// src/net/protocol.ts
/** Sin I, O, 0 ni 1 para que no se confundan al dictarlo. */
var ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
/** Normaliza lo que escribe la persona; null si no es un código válido. */
function parseCode(input) {
	const code = input.toUpperCase().replace(/[^A-Z0-9]/g, "");
	if (code.length !== 5) return null;
	return [...code].every((c) => ALPHABET.includes(c)) ? code : null;
}
function peerId(code) {
	return `truco-libre-${code}`;
}
// server/src/amigos.ts
/**
* Amigos (14/12/2026): perfil público (nombre de Personalizar + código de amigo), pedidos de amistad, bloqueos, retos
* a partidas 1 contra 1 y ganadas/perdidas entre amigos. Sin chat. La partida en sí sigue siendo P2P: el que reta
* abre una sala y el servidor solo le pasa el código al retado si acepta.
*
* Rutas (dentro de /cuenta, con el token de Firebase; todas POST):
*   /cuenta/amigos              { name, playing } -> FriendsState (la app pregunta cada tanto; también marca "conectado").
*                               Con el buzón (BUZON) trae push: true y la app abre el WebSocket de avisos.
*   GET /cuenta/amigos/avisos   el WebSocket de avisos (server/src/buzon.ts; lo atiende cuentas.ts)
*   /cuenta/amigos/buscar       { q } -> { results: Person[] }
*   /cuenta/amigos/pedir        { code }        pedir amistad (si el otro ya te había pedido, quedan amigos)
*   /cuenta/amigos/responder    { code, accept }
*   /cuenta/amigos/borrar       { code }        borra la amistad o el pedido que mandaste
*   /cuenta/amigos/bloquear     { code }        y desbloquear { code }
*   /cuenta/amigos/retar        { code, room, points, flor } -> { id }
*     (409 si el otro ya te retó y su reto sigue pendiente: se acepta el suyo)
*   /cuenta/amigos/reto         { id, action: 'aceptar' | 'rechazar' | 'cancelar' } -> { room? }
*   /cuenta/amigos/resultado    { id, n, won }  la partida n de ese reto (revanchas: 2, 3…)
*/
var FRIENDS_SCHEMA = [
	`CREATE TABLE IF NOT EXISTS perfiles (
  uid TEXT PRIMARY KEY,
  codigo TEXT NOT NULL UNIQUE,
  nombre TEXT NOT NULL,
  busca TEXT NOT NULL,
  visto INTEGER NOT NULL DEFAULT 0,
  jugando INTEGER NOT NULL DEFAULT 0
)`,
	`CREATE TABLE IF NOT EXISTS amistades (
  a TEXT NOT NULL,
  b TEXT NOT NULL,
  estado TEXT NOT NULL,
  desde INTEGER NOT NULL,
  PRIMARY KEY (a, b)
)`,
	"CREATE INDEX IF NOT EXISTS amistades_b ON amistades (b)",
	"CREATE TABLE IF NOT EXISTS bloqueos (uid TEXT NOT NULL, otro TEXT NOT NULL, PRIMARY KEY (uid, otro))",
	`CREATE TABLE IF NOT EXISTS retos (
  id TEXT PRIMARY KEY,
  de TEXT NOT NULL,
  para TEXT NOT NULL,
  sala TEXT NOT NULL,
  puntos INTEGER NOT NULL,
  flor INTEGER NOT NULL,
  estado TEXT NOT NULL,
  creado INTEGER NOT NULL
)`,
	"CREATE INDEX IF NOT EXISTS retos_para ON retos (para, estado)",
	"CREATE INDEX IF NOT EXISTS retos_de ON retos (de, creado)",
	`CREATE TABLE IF NOT EXISTS partidas_amigos (
  reto TEXT NOT NULL,
  n INTEGER NOT NULL,
  ganador TEXT NOT NULL,
  perdedor TEXT NOT NULL,
  PRIMARY KEY (reto, n)
)`,
	"CREATE INDEX IF NOT EXISTS partidas_ganador ON partidas_amigos (ganador)",
	"CREATE INDEX IF NOT EXISTS partidas_perdedor ON partidas_amigos (perdedor)"
];
/**
* Columnas agregadas después (la tabla ya existía): se intentan agregar al arrancar y, si ya están, falla y se sigue.
* sala: la sala que se puede mirar (la partida en red que estás jugando, si deja mirar), solo para tus amigos.
*/
var FRIENDS_ALTER = ["ALTER TABLE perfiles ADD COLUMN sala TEXT", "ALTER TABLE perfiles ADD COLUMN ws INTEGER NOT NULL DEFAULT 0"];
/** La marca de "conectado" se escribe como mucho cada esto (cada escritura cuenta en el plan gratis de D1). */
var SEEN_EVERY_MS = 45e3;
/**
* Con el WebSocket abierto el "conectado" lo lleva el buzón (ws = 1); "visto" se renueva solo cada tanto, por si el
* buzón no pudo anotar que se fue: pasado WS_FRESH_MS sin renovar, deja de contar.
*/
var WS_SEEN_EVERY_MS = 12e5;
var WS_FRESH_MS = 18e5;
/** Conectado: con el WebSocket de avisos abierto, o preguntó hace poco (sin avisos). */
var isOnline = (p, now) => p.ws === 1 && p.visto >= now - WS_FRESH_MS || p.visto >= now - 9e4;
/** Retos por minuto que puede mandar uno (para que no se use para molestar). */
var MAX_CHALLENGES_PER_MIN = 5;
var MAX_MATCHES_PER_CHALLENGE = 100;
var profileByUid = (db, uid) => db.prepare("SELECT uid, codigo, nombre, visto, jugando, sala, ws FROM perfiles WHERE uid = ?").bind(uid).first();
var profileByCode = (db, code) => db.prepare("SELECT uid, codigo, nombre, visto, jugando, sala, ws FROM perfiles WHERE codigo = ?").bind(code).first();
var person = (p) => ({
	code: p.codigo,
	name: p.nombre
});
async function blockedEither(db, a, b) {
	return !!await db.prepare("SELECT 1 AS x FROM bloqueos WHERE (uid = ? AND otro = ?) OR (uid = ? AND otro = ?)").bind(a, b, b, a).first();
}
async function friendship(db, a, b) {
	return db.prepare("SELECT a, b, estado FROM amistades WHERE (a = ? AND b = ?) OR (a = ? AND b = ?)").bind(a, b, b, a).first();
}
var removeFriendship = (db, a, b) => db.prepare("DELETE FROM amistades WHERE (a = ? AND b = ?) OR (a = ? AND b = ?)").bind(a, b, b, a).run();
/** Un reto pendiente que ya pasó su tiempo cuenta como vencido. */
var statusOf = (estado, creado, now) => estado === "pendiente" && creado < now - 12e4 ? "vencido" : estado;
/** Crea el perfil (con un código nuevo) o actualiza el nombre, la marca de conectado y la sala para mirar. */
async function touchProfile(db, uid, name, playing, room, now) {
	const p = await profileByUid(db, uid);
	const sala = playing ? room : null;
	if (!p) {
		for (let i = 0; i < 8; i++) {
			const code = randomFriendCode();
			if ((await db.prepare("INSERT INTO perfiles (uid, codigo, nombre, busca, visto, jugando, sala) VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT DO NOTHING").bind(uid, code, name, searchKey(name), now, playing ? 1 : 0, sala).run()).meta.changes === 1) return {
				uid,
				codigo: code,
				nombre: name,
				visto: now,
				jugando: playing ? 1 : 0,
				sala,
				ws: 0
			};
			const again = await profileByUid(db, uid);
			if (again) return again;
		}
		throw new Error("no se pudo crear el código de amigo");
	}
	const changedName = p.nombre !== name;
	const changedPlaying = p.jugando !== (playing ? 1 : 0);
	const changedRoom = (p.sala ?? null) !== sala;
	const every = p.ws === 1 ? WS_SEEN_EVERY_MS : SEEN_EVERY_MS;
	if (changedName || changedPlaying || changedRoom || p.visto < now - every) {
		await db.prepare("UPDATE perfiles SET nombre = ?, busca = ?, visto = ?, jugando = ?, sala = ? WHERE uid = ?").bind(name, searchKey(name), now, playing ? 1 : 0, sala, uid).run();
		return {
			...p,
			nombre: name,
			visto: now,
			jugando: playing ? 1 : 0,
			sala
		};
	}
	return p;
}
async function stateOf(db, me, now) {
	const rows = (await db.prepare(`SELECT f.a, f.b, f.estado, p.codigo, p.nombre, p.visto, p.jugando, p.sala, p.ws FROM amistades f
         JOIN perfiles p ON p.uid = CASE WHEN f.a = ? THEN f.b ELSE f.a END
         WHERE f.a = ? OR f.b = ? ORDER BY p.busca`).bind(me.uid, me.uid, me.uid).all()).results;
	const record = /* @__PURE__ */ new Map();
	const games = (await db.prepare("SELECT ganador, perdedor, COUNT(*) AS c FROM partidas_amigos WHERE ganador = ? OR perdedor = ? GROUP BY ganador, perdedor").bind(me.uid, me.uid).all()).results;
	for (const g of games) {
		const other = g.ganador === me.uid ? g.perdedor : g.ganador;
		const r = record.get(other) ?? {
			won: 0,
			lost: 0
		};
		if (g.ganador === me.uid) r.won += Number(g.c);
		else r.lost += Number(g.c);
		record.set(other, r);
	}
	const friends = [];
	const received = [];
	const sent = [];
	for (const r of rows) {
		const other = r.a === me.uid ? r.b : r.a;
		const online = isOnline(r, now);
		const playing = online && r.jugando === 1;
		if (r.estado === "amigos") friends.push({
			...person(r),
			online,
			playing,
			...record.get(other) ?? {
				won: 0,
				lost: 0
			},
			...playing && r.sala ? { watch: r.sala } : {}
		});
		else if (r.a === me.uid) sent.push(person(r));
		else received.push(person(r));
	}
	const blocked = (await db.prepare("SELECT p.codigo, p.nombre FROM bloqueos k JOIN perfiles p ON p.uid = k.otro WHERE k.uid = ? ORDER BY p.busca").bind(me.uid).all()).results.map(person);
	const challenges = (await db.prepare(`SELECT r.id, r.puntos, r.flor, p.codigo, p.nombre FROM retos r JOIN perfiles p ON p.uid = r.de
         WHERE r.para = ? AND r.estado = 'pendiente' AND r.creado >= ? ORDER BY r.creado DESC LIMIT 5`).bind(me.uid, now - CHALLENGE_TTL_MS).all()).results.map((r) => ({
		id: r.id,
		...person(r),
		points: r.puntos === 30 ? 30 : 15,
		flor: r.flor === 1
	}));
	const last = await db.prepare(`SELECT r.id, r.estado, r.creado, p.codigo, p.nombre FROM retos r JOIN perfiles p ON p.uid = r.para
       WHERE r.de = ? ORDER BY r.creado DESC LIMIT 1`).bind(me.uid).first();
	return {
		me: person(me),
		friends,
		received,
		sent,
		blocked,
		challenges,
		mine: last ? {
			id: last.id,
			...person(last),
			status: statusOf(last.estado, last.creado, now)
		} : null
	};
}
var newId = () => Array.from(crypto.getRandomValues(/* @__PURE__ */ new Uint8Array(9)), (b) => b.toString(16).padStart(2, "0")).join("");
/**
* notify: avisa por el buzón (sin buzón no avisa y la app pregunta más seguido). No se avisa al bloquear: bloquear
* no le cuenta nada al otro.
*/
async function handleFriends(db, uid, path, body, now, json, notify) {
	const tell = notify ?? (() => Promise.resolve());
	if (path === "/cuenta/amigos") {
		const name = cleanName(body.name);
		if (!name) return json(400, {
			error: "nombre",
			message: "Poné un nombre de 2 a 20 letras en Personalizar."
		});
		const room = typeof body.watch === "string" ? parseCode(body.watch) : null;
		const state = await stateOf(db, await touchProfile(db, uid, name, body.playing === true, room, now), now);
		return json(200, notify ? {
			...state,
			push: true
		} : state);
	}
	if (!await profileByUid(db, uid)) return json(409, { error: "sin perfil" });
	const target = async () => {
		const code = parseFriendCode(body.code);
		const p = code ? await profileByCode(db, code) : null;
		return p && p.uid !== uid ? p : null;
	};
	switch (path) {
		case "/cuenta/amigos/buscar": {
			const q = typeof body.q === "string" ? searchKey(body.q).slice(0, 20) : "";
			if (q.length < 3) return json(200, { results: [] });
			const like = `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
			return json(200, { results: (await db.prepare(`SELECT p.codigo, p.nombre FROM perfiles p WHERE p.busca LIKE ? ESCAPE '\\' AND p.uid != ?
             AND NOT EXISTS (SELECT 1 FROM bloqueos k WHERE (k.uid = p.uid AND k.otro = ?) OR (k.uid = ? AND k.otro = p.uid))
             ORDER BY p.busca LIMIT 10`).bind(like, uid, uid, uid).all()).results.map(person) });
		}
		case "/cuenta/amigos/pedir": {
			const other = await target();
			if (!other) return json(404, {
				error: "no existe",
				message: "No hay nadie con ese código."
			});
			if (await blockedEither(db, uid, other.uid)) return json(200, { ok: true });
			const f = await friendship(db, uid, other.uid);
			if (f?.estado === "amigos") return json(200, { ok: true });
			if (f && f.a === other.uid) {
				await db.prepare("UPDATE amistades SET estado = 'amigos', desde = ? WHERE a = ? AND b = ?").bind(now, other.uid, uid).run();
				await tell(other.uid, other.ws);
				return json(200, {
					ok: true,
					friends: true
				});
			}
			if (f) return json(200, { ok: true });
			const count = await db.prepare("SELECT COUNT(*) AS c FROM amistades WHERE a = ? OR b = ?").bind(uid, uid).first();
			if (Number(count?.c ?? 0) >= 100) return json(409, {
				error: "lleno",
				message: `Podés tener hasta 100 amigos.`
			});
			await db.prepare("INSERT INTO amistades (a, b, estado, desde) VALUES (?, ?, 'pedido', ?) ON CONFLICT DO NOTHING").bind(uid, other.uid, now).run();
			await tell(other.uid, other.ws);
			return json(200, { ok: true });
		}
		case "/cuenta/amigos/responder": {
			const other = await target();
			if (!other) return json(404, { error: "no existe" });
			if (body.accept === true) {
				if ((await db.prepare("UPDATE amistades SET estado = 'amigos', desde = ? WHERE a = ? AND b = ? AND estado = 'pedido'").bind(now, other.uid, uid).run()).meta.changes === 1) await tell(other.uid, other.ws);
			} else await db.prepare("DELETE FROM amistades WHERE a = ? AND b = ? AND estado = 'pedido'").bind(other.uid, uid).run();
			return json(200, { ok: true });
		}
		case "/cuenta/amigos/borrar": {
			const other = await target();
			if (!other) return json(404, { error: "no existe" });
			if ((await removeFriendship(db, uid, other.uid)).meta.changes > 0) await tell(other.uid, other.ws);
			return json(200, { ok: true });
		}
		case "/cuenta/amigos/bloquear": {
			const other = await target();
			if (!other) return json(404, { error: "no existe" });
			await db.prepare("INSERT INTO bloqueos (uid, otro) VALUES (?, ?) ON CONFLICT DO NOTHING").bind(uid, other.uid).run();
			await removeFriendship(db, uid, other.uid);
			await db.prepare("UPDATE retos SET estado = 'cancelado' WHERE estado = 'pendiente' AND ((de = ? AND para = ?) OR (de = ? AND para = ?))").bind(uid, other.uid, other.uid, uid).run();
			return json(200, { ok: true });
		}
		case "/cuenta/amigos/desbloquear": {
			const other = await target();
			if (!other) return json(404, { error: "no existe" });
			await db.prepare("DELETE FROM bloqueos WHERE uid = ? AND otro = ?").bind(uid, other.uid).run();
			return json(200, { ok: true });
		}
		case "/cuenta/amigos/retar": {
			const other = await target();
			const room = parseCode(typeof body.room === "string" ? body.room : "");
			const rules = cleanRules(body);
			if (!other || !room || !rules) return json(400, { error: "datos" });
			if ((await friendship(db, uid, other.uid))?.estado !== "amigos" || await blockedEither(db, uid, other.uid)) return json(403, { error: "no son amigos" });
			const recent = await db.prepare("SELECT COUNT(*) AS c FROM retos WHERE de = ? AND creado >= ?").bind(uid, now - 6e4).first();
			if (Number(recent?.c ?? 0) >= MAX_CHALLENGES_PER_MIN) return json(429, {
				error: "muchos retos",
				message: "Esperá un minuto para retar de nuevo."
			});
			const id = newId();
			if (!(await db.prepare(`INSERT INTO retos (id, de, para, sala, puntos, flor, estado, creado) SELECT ?, ?, ?, ?, ?, ?, 'pendiente', ?
           WHERE NOT EXISTS (SELECT 1 FROM retos WHERE de = ? AND para = ? AND estado = 'pendiente' AND creado >= ?)`).bind(id, uid, other.uid, room, rules.points, rules.flor ? 1 : 0, now, other.uid, uid, now - 12e4).run()).meta.changes) return json(409, {
				error: "te retó",
				message: `${other.nombre} ya te está retando: aceptá su reto.`
			});
			await db.prepare("UPDATE retos SET estado = 'cancelado' WHERE de = ? AND estado = 'pendiente' AND rowid < (SELECT rowid FROM retos WHERE id = ?)").bind(uid, id).run();
			await tell(other.uid, other.ws);
			return json(200, { id });
		}
		case "/cuenta/amigos/reto": {
			const id = typeof body.id === "string" ? body.id : "";
			const r = await db.prepare("SELECT id, de, para, sala, estado, creado FROM retos WHERE id = ?").bind(id).first();
			if (!r || r.de !== uid && r.para !== uid) return json(404, { error: "no existe" });
			const status = statusOf(r.estado, r.creado, now);
			const action = body.action;
			if (action === "cancelar" && r.de === uid) {
				if (status === "pendiente") {
					await db.prepare("UPDATE retos SET estado = 'cancelado' WHERE id = ?").bind(id).run();
					await tell(r.para);
				}
				return json(200, { ok: true });
			}
			if ((action === "aceptar" || action === "rechazar") && r.para === uid) {
				if (status !== "pendiente") return json(409, {
					error: status,
					message: status === "vencido" ? "El reto se venció." : "El reto ya no está."
				});
				const next = action === "aceptar" ? "aceptado" : "rechazado";
				if ((await db.prepare("UPDATE retos SET estado = ? WHERE id = ? AND estado = 'pendiente'").bind(next, id).run()).meta.changes !== 1) return json(409, {
					error: "ya no está",
					message: "El reto ya no está."
				});
				await tell(r.de);
				return json(200, action === "aceptar" ? {
					ok: true,
					room: r.sala
				} : { ok: true });
			}
			return json(400, { error: "acción" });
		}
		case "/cuenta/amigos/resultado": {
			const id = typeof body.id === "string" ? body.id : "";
			const n = body.n;
			if (typeof n !== "number" || !Number.isInteger(n) || n < 1 || n > MAX_MATCHES_PER_CHALLENGE || typeof body.won !== "boolean") return json(400, { error: "datos" });
			const r = await db.prepare("SELECT de, para, estado FROM retos WHERE id = ?").bind(id).first();
			if (!r || r.estado !== "aceptado" || r.de !== uid && r.para !== uid) return json(404, { error: "no existe" });
			const other = r.de === uid ? r.para : r.de;
			await db.prepare("INSERT INTO partidas_amigos (reto, n, ganador, perdedor) VALUES (?, ?, ?, ?) ON CONFLICT DO NOTHING").bind(id, n, body.won ? uid : other, body.won ? other : uid).run();
			return json(200, { ok: true });
		}
	}
	return json(404, { error: "no existe" });
}
/** Al borrar la cuenta: el perfil, las amistades, los bloqueos, los retos y las partidas entre amigos. */
async function deleteFriends(db, uid) {
	await db.prepare("DELETE FROM perfiles WHERE uid = ?").bind(uid).run();
	await db.prepare("DELETE FROM amistades WHERE a = ? OR b = ?").bind(uid, uid).run();
	await db.prepare("DELETE FROM bloqueos WHERE uid = ? OR otro = ?").bind(uid, uid).run();
	await db.prepare("DELETE FROM retos WHERE de = ? OR para = ?").bind(uid, uid).run();
	await db.prepare("DELETE FROM partidas_amigos WHERE ganador = ? OR perdedor = ?").bind(uid, uid).run();
}
// server/src/buzon.ts
/** Subprotocolo del WebSocket: el celular manda ['trucardo', <token de Firebase>] (el navegador no deja otro encabezado). */
var NOTICE_PROTOCOL = "trucardo";
/** Cada cuánto revisa el buzón si sus conexiones siguen vivas (solo mientras tiene alguna; cada revisión se cobra). */
var CHECK_EVERY_MS = 6e5;
/** Lo único que se manda: "pasó algo, pedí el estado". */
var NOTICE = "{\"t\":\"amigos\"}";
/**
* Marca conectado (con la hora, para que no quede colgado si después algo falla) o desconectado (sin tocar la hora:
* si no, figuraría conectado 90 s más).
*/
function setPresence(db, uid, on, now) {
	if (!db) return Promise.resolve();
	return on ? db.prepare("UPDATE perfiles SET ws = 1, visto = ? WHERE uid = ?").bind(now, uid).run() : db.prepare("UPDATE perfiles SET ws = 0 WHERE uid = ?").bind(uid).run();
}
var isOpen$1 = (ws) => ws.readyState === void 0 || ws.readyState === 1;
var Buzon = class {
	ctx;
	env;
	constructor(ctx, env) {
		this.ctx = ctx;
		this.env = env;
		const Pair = globalThis.WebSocketRequestResponsePair;
		if (Pair && ctx.setWebSocketAutoResponse) ctx.setWebSocketAutoResponse(new Pair("ping", "pong"));
	}
	async fetch(request) {
		const path = new URL(request.url).pathname;
		const uid = request.headers.get("X-Uid");
		if (!uid) return new Response("falta X-Uid", { status: 400 });
		if (path === "/avisar" && request.method === "POST") {
			const message = await request.text();
			const { alive } = this.prune(Date.now());
			const sent = this.broadcast(message, alive);
			if (sent === 0) await this.offline(uid);
			return new Response(JSON.stringify({ sent }), { headers: { "Content-Type": "application/json" } });
		}
		if (path === "/conectar") {
			if ((request.headers.get("Upgrade") ?? "").toLowerCase() !== "websocket") return new Response("solo WebSocket", { status: 426 });
			const pair = new globalThis.WebSocketPair();
			await this.accept(pair[1], uid, Date.now());
			return new Response(null, {
				status: 101,
				webSocket: pair[0],
				headers: { "Sec-WebSocket-Protocol": NOTICE_PROTOCOL }
			});
		}
		return new Response("no existe", { status: 404 });
	}
	/** Recibe un WebSocket nuevo (separado de fetch para poder probarlo sin el runtime de Cloudflare). */
	async accept(ws, uid, now) {
		this.ctx.acceptWebSocket(ws);
		ws.serializeAttachment({
			uid,
			since: now
		});
		try {
			await setPresence(this.env.DB, uid, true, now);
			if (await this.ctx.storage.getAlarm() === null) await this.ctx.storage.setAlarm(now + CHECK_EVERY_MS);
		} catch (e) {
			console.error("buzón", e);
			try {
				ws.close(1011, "reintentar");
			} catch {}
		}
	}
	/** Manda el mensaje a las conexiones (todas las abiertas si no se dice); devuelve a cuántas llegó. */
	broadcast(message, to = this.ctx.getWebSockets().filter(isOpen$1)) {
		let sent = 0;
		for (const ws of to) try {
			ws.send(message);
			sent++;
		} catch {}
		return sent;
	}
	webSocketMessage(ws, message) {
		if (message !== "ping") return;
		const a = ws.deserializeAttachment();
		if (a) ws.serializeAttachment({
			...a,
			ping: Date.now()
		});
		ws.send("pong");
	}
	async webSocketClose(ws, code) {
		try {
			ws.close(code >= 1e3 && code < 1004 ? code : 1e3, "chau");
		} catch {}
		await this.gone(ws);
	}
	async webSocketError(ws) {
		await this.gone(ws);
	}
	/** Si se fue la última conexión abierta: desconectado. */
	async gone(ws) {
		const a = ws.deserializeAttachment();
		if (!a) return;
		if (this.ctx.getWebSockets().some((x) => x !== ws && isOpen$1(x))) return;
		await this.offline(a.uid);
	}
	async offline(uid) {
		await setPresence(this.env.DB, uid, false, Date.now());
		await this.ctx.storage.deleteAlarm?.();
		if (this.ctx.getWebSockets().some(isOpen$1)) {
			const now = Date.now();
			await setPresence(this.env.DB, uid, true, now);
			await this.ctx.storage.setAlarm(now + CHECK_EVERY_MS);
		}
	}
	/** Cierra las conexiones abiertas que no mandan ping hace DEAD_AFTER_MS; devuelve las que siguen. */
	prune(now) {
		let uid = null;
		const alive = [];
		for (const ws of this.ctx.getWebSockets()) {
			const a = ws.deserializeAttachment();
			if (a) uid = a.uid;
			if (!isOpen$1(ws)) continue;
			const pong = this.ctx.getWebSocketAutoResponseTimestamp?.(ws)?.getTime() ?? 0;
			if (Math.max(pong, a?.since ?? 0, a?.ping ?? 0) >= now - 9e4) {
				alive.push(ws);
				continue;
			}
			try {
				ws.close(1001, "sin respuesta");
			} catch {}
		}
		return {
			alive,
			uid
		};
	}
	/** Revisión: cierra las conexiones sin ping y, si no queda ninguna, marca desconectado. */
	async alarm() {
		const now = Date.now();
		const { alive, uid } = this.prune(now);
		if (alive.length > 0) await this.ctx.storage.setAlarm(now + CHECK_EVERY_MS);
		else if (uid) await setPresence(this.env.DB, uid, false, now);
	}
};
/** El Worker le pasa el WebSocket al buzón del jugador (sin el token: el buzón no lo necesita). */
function connectNotices(ns, uid, request) {
	const headers = new Headers(request.headers);
	headers.delete("Sec-WebSocket-Protocol");
	headers.delete("Authorization");
	headers.set("X-Uid", uid);
	return ns.get(ns.idFromName(uid)).fetch(new Request("https://buzon/conectar", {
		method: "GET",
		headers
	}));
}
function notifier(ns, db) {
	return async (uid, ws) => {
		try {
			if ((ws ?? (await db.prepare("SELECT ws FROM perfiles WHERE uid = ?").bind(uid).first())?.ws) !== 1) return;
			await ns.get(ns.idFromName(uid)).fetch(new Request("https://buzon/avisar", {
				method: "POST",
				headers: { "X-Uid": uid },
				body: NOTICE
			}));
		} catch (e) {
			console.error("aviso", e);
		}
	};
}
// server/src/token.ts
/**
* Verificación de los tokens de Firebase Authentication, sin dependencias (WebCrypto, anda igual en Workers y en
* Node). Reglas de Firebase: firma RS256 con una de las claves públicas de Google, aud = id del proyecto,
* iss = https://securetoken.google.com/<proyecto>, sin vencer y con sub (el uid del jugador).
*/
var GOOGLE_KEYS_URL = "https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com";
var cached = null;
/** Las claves públicas de Google, guardadas el tiempo que dice Cache-Control (cambian cada tantas horas). */
async function googleKeys(fetcher = fetch) {
	const now = Date.now();
	if (cached && cached.until > now) return cached.keys;
	const res = await fetcher(GOOGLE_KEYS_URL);
	if (!res.ok) throw new Error(`claves de Google: ${res.status}`);
	const { keys } = await res.json();
	const age = /max-age=(\d+)/.exec(res.headers.get("Cache-Control") ?? "")?.[1];
	cached = {
		keys,
		until: now + (age ? Number(age) * 1e3 : 36e5)
	};
	return keys;
}
function fromBase64Url(text) {
	const b64 = text.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - text.length % 4) % 4);
	const bin = atob(b64);
	const out = new Uint8Array(new ArrayBuffer(bin.length));
	for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
	return out;
}
var decodeJson = (part) => JSON.parse(new TextDecoder().decode(fromBase64Url(part)));
/** Diferencia de reloj que se tolera, en segundos. */
var SKEW = 300;
/** El uid si el token es válido para este proyecto; si no, null. now en segundos. */
async function verifyIdToken(token, projectId, keys, now = Date.now() / 1e3) {
	const parts = token.split(".");
	if (parts.length !== 3 || token.length > 8e3) return null;
	let header;
	let claims;
	try {
		header = decodeJson(parts[0]);
		claims = decodeJson(parts[1]);
	} catch {
		return null;
	}
	if (header.alg !== "RS256" || typeof header.kid !== "string") return null;
	const jwk = (await keys()).find((k) => k.kid === header.kid);
	if (!jwk?.n || !jwk.e) return null;
	try {
		const key = await crypto.subtle.importKey("jwk", {
			kty: "RSA",
			n: jwk.n,
			e: jwk.e,
			alg: "RS256",
			ext: true
		}, {
			name: "RSASSA-PKCS1-v1_5",
			hash: "SHA-256"
		}, false, ["verify"]);
		const data = new TextEncoder().encode(`${parts[0]}.${parts[1]}`);
		if (!await crypto.subtle.verify("RSASSA-PKCS1-v1_5", key, fromBase64Url(parts[2]), data)) return null;
	} catch {
		return null;
	}
	if (claims.aud !== projectId || claims.iss !== `https://securetoken.google.com/${projectId}`) return null;
	if (typeof claims.exp !== "number" || claims.exp <= now - 60) return null;
	if (typeof claims.iat !== "number" || claims.iat > now + SKEW) return null;
	if (typeof claims.auth_time === "number" && claims.auth_time > now + SKEW) return null;
	if (typeof claims.sub !== "string" || !claims.sub || claims.sub.length > 128) return null;
	return claims.sub;
}
// server/src/traspaso.ts
var HANDOFF_SCHEMA = `CREATE TABLE IF NOT EXISTS traspasos (
  id TEXT PRIMARY KEY,
  data TEXT NOT NULL,
  at INTEGER NOT NULL
)`;
var HANDOFF_TTL = 6e5;
var ID = /^[0-9a-f]{32}$/;
var DATA = /^[A-Za-z0-9_-]{16,4000}$/;
async function handoff(db, path, body, now, json) {
	const id = typeof body.id === "string" ? body.id : "";
	if (!ID.test(id)) return json(400, { error: "id inválido" });
	await db.prepare("DELETE FROM traspasos WHERE at < ?").bind(now - HANDOFF_TTL).run();
	if (path === "/cuenta/traspaso") {
		const data = typeof body.data === "string" ? body.data : "";
		if (!DATA.test(data)) return json(400, { error: "datos inválidos" });
		await db.prepare("INSERT OR IGNORE INTO traspasos (id, data, at) VALUES (?, ?, ?)").bind(id, data, now).run();
		return json(200, { ok: true });
	}
	const row = await db.prepare("SELECT data FROM traspasos WHERE id = ?").bind(id).first();
	if (!row) return json(200, { data: null });
	await db.prepare("DELETE FROM traspasos WHERE id = ?").bind(id).run();
	return json(200, { data: row.data });
}
// server/src/cuentas.ts
/**
* Cuentas (dic 2026): monedas, compras y progreso de cada jugador en D1, con el uid de Firebase Authentication.
* El servidor es el que manda: las compras se cobran acá y las monedas que se ganan se recalculan acá con la misma
* lógica que la app (src/rewards.ts), a partir de lo que pasó en las partidas. Como las partidas contra la compu
* se juegan en el celular, eso igual lo informa la app: por eso se revisa y hay un tope por día de monedas por
* partidas.
*
* Rutas (todas con "Authorization: Bearer <token de Firebase>"):
*   POST   /cuenta          entrar: devuelve la cuenta; si no existe la crea con lo que tenía el celular
*   POST   /cuenta/hechos   { facts, date, lessons } -> suma premios
*   POST   /cuenta/compra   { kind, id } -> compra en la tienda
*   DELETE /cuenta          borra la cuenta y todo lo guardado (también lo de amigos)
*   POST   /cuenta/amigos…  amigos y retos (server/src/amigos.ts)
*   GET    /cuenta/amigos/avisos  WebSocket de avisos (server/src/buzon.ts); el token va en el subprotocolo
*
* Regalo de la beta: mientras la variable REGALO_FUNDADOR del Worker no sea "no", cada cuenta recibe el mazo
* Fundador al entrar o sincronizar. El día del lanzamiento se pone REGALO_FUNDADOR = no en el panel.
*/
var PROJECT_ID = "truco-libre";
/** Al crear la cuenta se traen las monedas del celular, hasta esto (lo local se puede tocar a mano). */
var IMPORT_MAX_COINS = 2e3;
/** XP del pase que se trae del celular al crear la cuenta (unos 10 niveles). */
var IMPORT_MAX_PASS_XP = 3e3;
var MAX_BODY$1 = 64e3;
var giftOn = (env) => (env.REGALO_FUNDADOR ?? "").trim().toLowerCase() !== "no";
var defaultDeps = {
	keys: () => googleKeys(),
	now: () => Date.now()
};
var SCHEMA = `CREATE TABLE IF NOT EXISTS cuentas (
  uid TEXT PRIMARY KEY,
  coins INTEGER NOT NULL,
  owned TEXT NOT NULL,
  progress TEXT NOT NULL,
  day TEXT NOT NULL DEFAULT '',
  day_coins INTEGER NOT NULL DEFAULT 0,
  version INTEGER NOT NULL DEFAULT 0,
  created INTEGER NOT NULL,
  updated INTEGER NOT NULL
)`;
var ready = /* @__PURE__ */ new WeakMap();
/** La tabla se crea sola la primera vez (no hace falta correr nada a mano en el panel). */
function ensureSchema(db) {
	let p = ready.get(db);
	if (!p) {
		p = db.prepare(SCHEMA).run().then(() => db.prepare(HANDOFF_SCHEMA).run()).then(async () => {
			for (const sql of FRIENDS_SCHEMA) await db.prepare(sql).run();
			for (const sql of FRIENDS_ALTER) await db.prepare(sql).run().catch(() => {});
		});
		p.catch(() => ready.delete(db));
		ready.set(db, p);
	}
	return p;
}
function parseJson(text) {
	try {
		return JSON.parse(text);
	} catch {
		return null;
	}
}
async function load(db, uid) {
	const r = await db.prepare("SELECT coins, owned, progress, day, day_coins, version FROM cuentas WHERE uid = ?").bind(uid).first();
	if (!r) return null;
	return {
		...cleanInventory({
			coins: r.coins,
			owned: parseJson(r.owned)
		}),
		progress: cleanProgress(parseJson(r.progress)),
		day: r.day,
		dayCoins: r.day_coins,
		version: r.version
	};
}
var view = (s) => ({
	coins: s.coins,
	owned: s.owned,
	progress: s.progress
});
/** Guarda si nadie la cambió mientras tanto (dos celulares a la vez); si no, vuelve a intentar. */
async function mutate(db, uid, now, json, change) {
	for (let i = 0; i < 4; i++) {
		const s = await load(db, uid);
		if (!s) return json(404, { error: "no hay cuenta" });
		const next = change(s);
		if (next instanceof Response) return next;
		if ((await db.prepare("UPDATE cuentas SET coins = ?, owned = ?, progress = ?, day = ?, day_coins = ?, version = version + 1, updated = ? WHERE uid = ? AND version = ?").bind(next.coins, JSON.stringify(next.owned), JSON.stringify(next.progress), next.day, next.dayCoins, now, uid, s.version).run()).meta.changes === 1) return next;
	}
	return json(409, { error: "probá de nuevo" });
}
/** Día del servidor (UTC). */
var utcDay = (ms) => new Date(ms).toISOString().slice(0, 10);
/**
* El día de los desafíos: el del jugador si está a un día del UTC (husos horarios), nunca para atrás (si no,
* cambiando la fecha se podrían volver a cobrar los desafíos).
*/
function challengeDay(asked, stored, nowMs) {
	const today = utcDay(nowMs);
	let day = today;
	if (typeof asked === "string" && /^\d{4}-\d{2}-\d{2}$/.test(asked)) {
		if (Math.abs(Date.parse(`${asked}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) <= 864e5) day = asked;
	}
	return stored > day ? stored : day;
}
function corsHeaders(origin, allowed) {
	const h = {
		"Access-Control-Allow-Methods": "POST, DELETE, OPTIONS",
		"Access-Control-Allow-Headers": "Content-Type, Authorization",
		"Access-Control-Max-Age": "86400",
		Vary: "Origin"
	};
	if (origin && allowed.includes(origin)) h["Access-Control-Allow-Origin"] = origin;
	return h;
}
/** Los avisos, después de contestar (si hay con qué). */
function deferred(notify, defer) {
	if (!defer) return notify;
	return (uid, ws) => {
		defer(notify(uid, ws));
		return Promise.resolve();
	};
}
async function handleAccount(request, env, origins, deps = defaultDeps) {
	const origin = request.headers.get("Origin");
	const headers = corsHeaders(origin, origins);
	const json = (status, data) => new Response(JSON.stringify(data), {
		status,
		headers: {
			"Content-Type": "application/json",
			...headers
		}
	});
	try {
		return await route(request, env, origins, deps, origin, headers, json);
	} catch (e) {
		console.error("cuentas", e);
		return json(500, { error: "error del servidor" });
	}
}
async function route(request, env, origins, deps, origin, headers, json) {
	if (origin && !origins.includes(origin)) return json(403, { error: "origen no permitido" });
	if (request.method === "OPTIONS") return new Response(null, {
		status: 204,
		headers
	});
	const db = env.DB;
	if (!db) return json(503, { error: "falta la base de datos (binding DB)" });
	let body = {};
	if (request.method === "POST") {
		const raw = await request.text();
		if (raw.length > MAX_BODY$1) return json(413, { error: "muy grande" });
		const parsed = raw ? parseJson(raw) : {};
		if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return json(400, { error: "JSON inválido" });
		body = parsed;
	}
	const path = new URL(request.url).pathname.replace(/\/+$/, "");
	const now = deps.now();
	if (path === "/cuenta/traspaso" || path === "/cuenta/traspaso/buscar") {
		if (request.method !== "POST") return json(405, { error: "solo POST" });
		await ensureSchema(db);
		return handoff(db, path, body, now, json);
	}
	if (path === "/cuenta/amigos/avisos") {
		if (!env.BUZON) return json(404, { error: "sin avisos" });
		if ((request.headers.get("Upgrade") ?? "").toLowerCase() !== "websocket") return json(426, { error: "solo WebSocket" });
		const offered = (request.headers.get("Sec-WebSocket-Protocol") ?? "").split(",").map((x) => x.trim());
		const wsToken = offered[0] === "trucardo" ? offered[1] ?? "" : "";
		const wsUid = wsToken ? await verifyIdToken(wsToken, PROJECT_ID, deps.keys, now / 1e3).catch(() => null) : null;
		if (!wsUid) return json(401, { error: "sesión vencida o inválida" });
		await ensureSchema(db);
		return connectNotices(env.BUZON, wsUid, request);
	}
	const auth = request.headers.get("Authorization") ?? "";
	const token = auth.startsWith("Bearer ") ? auth.slice(7).trim() : "";
	const uid = token ? await verifyIdToken(token, PROJECT_ID, deps.keys, now / 1e3).catch(() => null) : null;
	if (!uid) return json(401, { error: "sesión vencida o inválida" });
	await ensureSchema(db);
	const gifts = giftOn(env) ? [BETA_GIFT] : [];
	if (path === "/cuenta" && request.method === "POST") return enter(db, uid, body, now, json, gifts);
	if (path === "/cuenta" && request.method === "DELETE") {
		await db.prepare("DELETE FROM cuentas WHERE uid = ?").bind(uid).run();
		await deleteFriends(db, uid);
		return json(200, { ok: true });
	}
	if ((path === "/cuenta/amigos" || path.startsWith("/cuenta/amigos/")) && request.method === "POST") return handleFriends(db, uid, path, body, now, json, env.BUZON ? deferred(notifier(env.BUZON, db), deps.defer) : void 0);
	if (path === "/cuenta/hechos" && request.method === "POST") return facts(db, uid, body, now, json, gifts);
	if (path === "/cuenta/compra" && request.method === "POST") return purchase(db, uid, body, now, json);
	return json(404, { error: "no existe" });
}
/** Entrar: la cuenta, o una nueva con lo que tenía el celular (monedas hasta IMPORT_MAX_COINS). */
async function enter(db, uid, body, now, json, gifts) {
	const existing = await load(db, uid);
	if (existing) {
		if (gifts.every((k) => existing.owned.includes(k))) return json(200, {
			state: view(existing),
			created: false
		});
		const r = await mutate(db, uid, now, json, (s) => ({
			...s,
			...grant(s, gifts)
		}));
		if (r instanceof Response) return r;
		return json(200, {
			state: view(r),
			created: false
		});
	}
	const local = body.local && typeof body.local === "object" ? body.local : null;
	const imported = local ? cleanInventory(local) : {
		coins: 300,
		owned: []
	};
	const progress = cleanProgress(local?.progress);
	progress.pass = cleanPass(progress.pass, IMPORT_MAX_PASS_XP);
	const season = SEASONS.find((x) => x.id === progress.pass.season);
	if (season) progress.pass.level = levelFor(season, progress.pass.xp);
	const store = imported.owned.filter((k) => {
		const item = itemByKey(k);
		return item && forSale(item);
	});
	const inv = grant({
		coins: imported.coins,
		owned: store
	}, [...season ? freeItemsUpTo(season, progress.pass.level) : [], ...gifts]);
	const coins = Math.min(inv.coins, IMPORT_MAX_COINS);
	const r = await db.prepare("INSERT INTO cuentas (uid, coins, owned, progress, day, day_coins, version, created, updated) VALUES (?, ?, ?, ?, ?, 0, 0, ?, ?) ON CONFLICT(uid) DO NOTHING").bind(uid, coins, JSON.stringify(inv.owned), JSON.stringify(progress), "", now, now).run();
	const s = await load(db, uid);
	if (!s) return json(500, { error: "no se pudo crear la cuenta" });
	return json(200, {
		state: view(s),
		created: r.meta.changes === 1
	});
}
async function facts(db, uid, body, now, json, gifts) {
	const list = sanitizeFacts(body.facts);
	const lessons = typeof body.lessons === "number" && body.lessons >= 0 ? Math.min(5, Math.floor(body.lessons)) : 0;
	let gains = [];
	const r = await mutate(db, uid, now, json, (s) => {
		const date = challengeDay(body.date, s.progress.daily.date, now);
		const applied = applyFacts(s.progress, list, date, lessons);
		const day = utcDay(now);
		const used = s.day === day ? s.dayCoins : 0;
		let room = Math.max(0, 500 - used);
		gains = [];
		let earned = 0;
		let matchCoins = 0;
		for (const g of applied.gains) {
			let coins = g.coins;
			if (g.source === "match") {
				coins = Math.min(coins, room);
				room -= coins;
				matchCoins += coins;
			}
			earned += coins;
			if (coins > 0 || g.item) gains.push({
				coins,
				...g.item ? { item: g.item } : {},
				text: g.text
			});
		}
		const items = [...applied.gains.flatMap((g) => g.item ? [g.item] : []), ...gifts];
		return {
			...s,
			...grant(s, items),
			coins: s.coins + earned,
			progress: applied.progress,
			day,
			dayCoins: used + matchCoins
		};
	});
	if (r instanceof Response) return r;
	return json(200, {
		state: view(r),
		gains,
		accepted: list.length
	});
}
async function purchase(db, uid, body, now, json) {
	const item = typeof body.kind === "string" && typeof body.id === "string" ? findItem(body.kind, body.id) : void 0;
	if (!item) return json(400, { error: "no existe ese artículo" });
	if (!forSale(item)) return json(400, { error: "no se vende" });
	const r = await mutate(db, uid, now, json, (s) => {
		const next = buy(s, item);
		if (!next) return json(409, {
			error: "no alcanza",
			state: view(s)
		});
		return {
			...s,
			...next
		};
	});
	if (r instanceof Response) return r;
	return json(200, { state: view(r) });
}
// src/net/heartbeat.ts
/**
* El latido de PeerJS, tal cual lo manda la librería. El servidor propio lo contesta sin despertar la sala solo si
* coincide letra por letra (server/src/sala.ts); si una versión nueva de peerjs lo cambia, avisa heartbeat.test.ts.
*/
var HEARTBEAT = "{\"type\":\"HEARTBEAT\"}";
var RELAYED = /* @__PURE__ */ new Set([
	"OFFER",
	"ANSWER",
	"CANDIDATE"
]);
var isOpen = (ws) => ws.readyState === void 0 || ws.readyState === 1;
var attached = (ws) => ws.deserializeAttachment();
function close(ws, code, reason) {
	try {
		ws.close(code, reason);
	} catch {}
}
function send(ws, message) {
	try {
		ws.send(JSON.stringify(message));
	} catch {}
}
var Sala = class {
	ctx;
	burst = /* @__PURE__ */ new WeakMap();
	constructor(ctx) {
		this.ctx = ctx;
		const Pair = globalThis.WebSocketRequestResponsePair;
		if (Pair && ctx.setWebSocketAutoResponse) ctx.setWebSocketAutoResponse(new Pair(HEARTBEAT, HEARTBEAT));
	}
	async fetch(request) {
		if ((request.headers.get("Upgrade") ?? "").toLowerCase() !== "websocket") return new Response("solo WebSocket", { status: 426 });
		const id = request.headers.get("X-Id");
		const token = request.headers.get("X-Token");
		const code = request.headers.get("X-Sala");
		if (!id || !token || !code) return new Response("faltan datos", { status: 400 });
		const pair = new globalThis.WebSocketPair();
		this.accept(pair[1], id, token, Date.now());
		return new Response(null, {
			status: 101,
			webSocket: pair[0]
		});
	}
	/** Recibe un WebSocket nuevo (separado de fetch para poder probarlo sin el runtime de Cloudflare). */
	accept(ws, id, token, now) {
		this.ctx.acceptWebSocket(ws);
		const here = this.alive(now);
		const mine = here.filter((x) => attached(x)?.id === id);
		if (mine.some((x) => attached(x)?.token !== token)) {
			send(ws, {
				type: "ID-TAKEN",
				payload: { msg: "ID is taken" }
			});
			return close(ws, 1008, "ocupado");
		}
		if (!isHost(id) && here.length - mine.length >= 30) return close(ws, 1013, "sala llena");
		for (const x of mine) x.serializeAttachment({
			...attached(x),
			out: true
		});
		ws.serializeAttachment({
			id,
			token,
			since: now
		});
		const open = this.ctx.getWebSockets().filter(isOpen);
		if (open.length > 60) {
			for (const x of open) if (attached(x)?.out) close(x, 1013, "demasiadas");
		}
		send(ws, { type: "OPEN" });
	}
	webSocketMessage(ws, message) {
		const me = attached(ws);
		if (!me || me.out || typeof message !== "string") return;
		if (message === "{\"type\":\"HEARTBEAT\"}") {
			ws.serializeAttachment({
				...me,
				ping: Date.now()
			});
			return;
		}
		const n = (this.burst.get(ws) ?? 0) + 1;
		this.burst.set(ws, n);
		if (message.length > 16e3 || n > 1e3) return close(ws, 1008, "demasiado");
		let m;
		try {
			m = JSON.parse(message);
		} catch {
			return;
		}
		if (!m || typeof m.type !== "string" || !RELAYED.has(m.type) || typeof m.dst !== "string") return;
		if (isHost(m.dst) === isHost(me.id)) return;
		const dst = this.alive(Date.now()).find((x) => attached(x)?.id === m.dst);
		if (dst) send(dst, {
			type: m.type,
			src: me.id,
			dst: m.dst,
			payload: m.payload
		});
		else if (m.type === "OFFER") send(ws, {
			type: "EXPIRE",
			src: m.dst,
			dst: me.id
		});
	}
	webSocketClose(ws, code) {
		close(ws, code >= 1e3 && code < 1004 ? code : 1e3, "chau");
	}
	webSocketError() {}
	/** Las conexiones abiertas que dieron señales de vida hace poco; a las otras las cierra. */
	alive(now) {
		return this.ctx.getWebSockets().filter((ws) => {
			const a = attached(ws);
			if (!a || !isOpen(ws)) return false;
			const beat = this.ctx.getWebSocketAutoResponseTimestamp?.(ws)?.getTime() ?? 0;
			if (Math.max(beat, a.since, a.ping ?? 0) >= now - 9e4) return !a.out;
			close(ws, 1001, "sin respuesta");
			return false;
		});
	}
};
var GUEST_ID = /^truco-libre-g-[0-9a-f]{32}$/;
var isHost = (id) => !GUEST_ID.test(id);
var ROUTE = new RegExp(`^/sala/([A-Z2-9]{5})/peerjs$`);
/** Revisa el pedido y le pasa el WebSocket a la sala. */
async function handleSala(request, env, origins) {
	const url = new URL(request.url);
	const raw = ROUTE.exec(url.pathname)?.[1];
	const code = raw ? parseCode(raw) : null;
	if (!code || request.method !== "GET") return new Response("no existe", { status: 404 });
	if (!origins.includes(request.headers.get("Origin") ?? "")) return new Response("origen no permitido", { status: 403 });
	if ((request.headers.get("Upgrade") ?? "").toLowerCase() !== "websocket") return new Response("solo WebSocket", { status: 426 });
	if (!env.SALAS) return new Response("sin salas", { status: 503 });
	const id = url.searchParams.get("id") ?? "";
	const token = url.searchParams.get("token") ?? "";
	if (id !== peerId(code) && !GUEST_ID.test(id)) return new Response("id inválido", { status: 400 });
	if (!/^[\w-]{1,64}$/.test(token)) return new Response("token inválido", { status: 400 });
	const headers = new Headers(request.headers);
	headers.set("X-Sala", code);
	headers.set("X-Id", id);
	headers.set("X-Token", token);
	try {
		return await env.SALAS.get(env.SALAS.idFromName(code)).fetch(new Request("https://sala/entrar", {
			method: "GET",
			headers
		}));
	} catch (e) {
		console.error("sala", e);
		return new Response("error", { status: 503 });
	}
}
// server/src/ice.ts
/**
* GET /red/ice -> { iceServers, ttl }: por dónde se conectan los celulares (STUN) y, si no pueden directo (datos
* móviles), el TURN de Cloudflare que les pasa los datos. Las credenciales vencen; la clave no sale del servidor:
*   TURN_KEY_ID         (texto)   id de la clave TURN
*   TURN_KEY_API_TOKEN  (secreto) la clave
* Sin la clave: lista vacía, y la app usa los servidores públicos de siempre. Si Cloudflare no contesta: 503 (ídem, y la
* app vuelve a pedir enseguida).
* ICE_LIMITER (Rate Limiting de Workers), por IP. Holgado: con datos móviles muchos salen por la misma IP.
*/
/** Cuánto valen (s). La app pide otras a la mitad (src/net/ice.ts). */
var ICE_TTL = 7200;
/** Con todas las direcciones el navegador tarda más: una por UDP y dos por TCP para redes que bloquean lo demás. */
var KEEP = /* @__PURE__ */ new Set([
	"stun:stun.cloudflare.com:3478",
	"turn:turn.cloudflare.com:3478?transport=udp",
	"turn:turn.cloudflare.com:80?transport=tcp",
	"turns:turn.cloudflare.com:443?transport=tcp"
]);
/** Solo lo que sirve de la respuesta de Cloudflare (si cambian las direcciones, quedan todas). */
function pickServers(data) {
	const list = data?.iceServers;
	if (!Array.isArray(list)) return [];
	return list.flatMap((s) => {
		const all = (Array.isArray(s?.urls) ? s.urls : [s?.urls]).filter((u) => typeof u === "string");
		const urls = all.some((u) => KEEP.has(u)) ? all.filter((u) => KEEP.has(u)) : all;
		if (!urls.length) return [];
		return [{
			urls,
			...typeof s?.username === "string" && typeof s.credential === "string" ? {
				username: s.username,
				credential: s.credential
			} : {}
		}];
	});
}
async function turnServers(env, fetcher) {
	if (!env.TURN_KEY_ID || !env.TURN_KEY_API_TOKEN) return [];
	try {
		const r = await fetcher(`https://rtc.live.cloudflare.com/v1/turn/keys/${encodeURIComponent(env.TURN_KEY_ID.trim())}/credentials/generate-ice-servers`, {
			method: "POST",
			headers: {
				Authorization: `Bearer ${env.TURN_KEY_API_TOKEN.trim()}`,
				"Content-Type": "application/json"
			},
			body: JSON.stringify({ ttl: ICE_TTL }),
			signal: AbortSignal.timeout(4e3)
		});
		const list = r.ok ? pickServers(await r.json()) : [];
		if (list.length) return list;
		console.error("turn", r.status);
	} catch (e) {
		console.error("turn", e);
	}
	return null;
}
async function handleIce(request, env, origins, fetcher = fetch) {
	const origin = request.headers.get("Origin") ?? "";
	if (!origins.includes(origin)) return new Response("origen no permitido", { status: 403 });
	const headers = {
		"Access-Control-Allow-Origin": origin,
		Vary: "Origin",
		"Content-Type": "application/json",
		"Cache-Control": "no-store"
	};
	if (request.method === "OPTIONS") return new Response(null, {
		status: 204,
		headers
	});
	if (request.method !== "GET") return new Response("{\"error\":\"método\"}", {
		status: 405,
		headers
	});
	if (env.ICE_LIMITER) {
		const { success } = await env.ICE_LIMITER.limit({ key: `ice:${request.headers.get("CF-Connecting-IP") ?? ""}` });
		if (!success) return new Response("{\"error\":\"muchos pedidos\"}", {
			status: 429,
			headers
		});
	}
	const iceServers = await turnServers(env, fetcher);
	if (!iceServers) return new Response("{\"error\":\"turn\"}", {
		status: 503,
		headers
	});
	return new Response(JSON.stringify({
		iceServers,
		ttl: ICE_TTL
	}), {
		status: 200,
		headers
	});
}
var MAX_META_KEYS = 20;
var MAX_META_VALUE = 1500;
/** Desde dónde se puede usar (la web y la app de Android/iOS; localhost para probar). */
var ALLOWED_ORIGINS = [
	"https://chitta456.github.io",
	"https://trucardo.com.ar",
	"https://localhost",
	"capacitor://localhost",
	"http://localhost:5173",
	"http://localhost:4173"
];
/**
* Valida lo que llegó. Devuelve el reporte limpio, 'spam' (llenó el campo trampa) o un texto de error.
* @param {unknown} body
*/
function parseReport(body) {
	if (!body || typeof body !== "object" || Array.isArray(body)) return "cuerpo inválido";
	const b = body;
	if (typeof b.website === "string" && b.website.trim()) return "spam";
	if (typeof b.message !== "string" || !b.message.trim()) return "falta el mensaje";
	if (b.message.length > 2e3) return "mensaje muy largo";
	const contact = b.contact ?? "";
	if (typeof contact !== "string" || contact.length > 200) return "contacto inválido";
	const meta = b.meta ?? {};
	if (!meta || typeof meta !== "object" || Array.isArray(meta)) return "datos inválidos";
	/** @type {Record<string, string>} */
	const cleanMeta = {};
	const entries = Object.entries(meta);
	if (entries.length > MAX_META_KEYS) return "demasiados datos";
	for (const [k, v] of entries) {
		if (typeof v !== "string" || k.length > 60) return "datos inválidos";
		cleanMeta[k] = v.slice(0, MAX_META_VALUE);
	}
	const at = typeof b.at === "string" ? b.at.slice(0, 40) : "";
	return {
		message: b.message.trim(),
		contact: contact.trim(),
		meta: cleanMeta,
		at
	};
}
/** Un mail de contacto si lo parece (para "Responder"). */
function emailIn(contact) {
	const m = /[^\s@<>()]+@[^\s@<>()]+\.[^\s@<>()]+/.exec(contact);
	return m ? m[0] : null;
}
/**
* Asunto y texto del mail.
* @param {{message: string, contact: string, meta: Record<string, string>, at: string}} r
* @param {string} [country] país de la IP según Cloudflare
*/
function formatEmail(r, country) {
	return {
		subject: `Trucardo · reporte: ${r.message.replace(/\s+/g, " ").slice(0, 60)}${r.message.length > 60 ? "…" : ""}`,
		text: [
			r.message,
			"",
			"---",
			`Contacto: ${r.contact || "(no dejó)"}`,
			`Enviado: ${r.at || "?"}${country ? ` · desde ${country}` : ""}`,
			"",
			...Object.entries(r.meta).map(([k, v]) => `${k}: ${v}`)
		].join("\n")
	};
}
function cors(origin) {
	/** @type {Record<string, string>} */
	const h = {
		"Access-Control-Allow-Methods": "POST, OPTIONS",
		"Access-Control-Allow-Headers": "Content-Type",
		Vary: "Origin"
	};
	if (origin && ALLOWED_ORIGINS.includes(origin)) h["Access-Control-Allow-Origin"] = origin;
	return h;
}
function reply(status, data, origin) {
	return new Response(JSON.stringify(data), {
		status,
		headers: {
			"Content-Type": "application/json",
			...cors(origin)
		}
	});
}
/**
* @param {Request} request
* @param {{RESEND_API_KEY?: string, REPORT_TO?: string, REPORT_FROM?: string, LIMITER?: {limit(o: {key: string}): Promise<{success: boolean}>}}} env
* @param {typeof fetch} [send] para los tests
*/
async function handle(request, env, send = fetch) {
	const origin = request.headers.get("Origin");
	if (origin && !ALLOWED_ORIGINS.includes(origin)) return reply(403, { error: "origen no permitido" }, null);
	if (request.method === "OPTIONS") return new Response(null, {
		status: 204,
		headers: cors(origin)
	});
	if (request.method === "GET") return reply(200, {
		ok: true,
		servicio: "reportes de Trucardo"
	}, origin);
	if (request.method !== "POST") return reply(405, { error: "solo POST" }, origin);
	if (env.LIMITER) {
		const ip = request.headers.get("CF-Connecting-IP") ?? "sin-ip";
		const { success } = await env.LIMITER.limit({ key: ip });
		if (!success) return reply(429, { error: "muchos reportes seguidos, probá en un rato" }, origin);
	}
	const raw = await request.text();
	if (raw.length > 2e4) return reply(413, { error: "muy grande" }, origin);
	let body;
	try {
		body = JSON.parse(raw);
	} catch {
		return reply(400, { error: "JSON inválido" }, origin);
	}
	const r = parseReport(body);
	if (r === "spam") return reply(200, { ok: true }, origin);
	if (typeof r === "string") return reply(400, { error: r }, origin);
	if (!env.RESEND_API_KEY || !env.REPORT_TO) return reply(503, { error: "falta configurar el servidor" }, origin);
	const { subject, text } = formatEmail(r, request.cf?.country);
	const replyTo = emailIn(r.contact);
	const res = await send("https://api.resend.com/emails", {
		method: "POST",
		headers: {
			Authorization: `Bearer ${env.RESEND_API_KEY}`,
			"Content-Type": "application/json"
		},
		body: JSON.stringify({
			from: env.REPORT_FROM || "Trucardo <onboarding@resend.dev>",
			to: [env.REPORT_TO],
			subject,
			text,
			...replyTo ? { reply_to: replyTo } : {}
		})
	});
	if (!res.ok) {
		console.error("Resend", res.status, await res.text());
		return reply(502, { error: "no se pudo mandar el mail" }, origin);
	}
	return reply(200, { ok: true }, origin);
}
// server/src/index.ts
/**
* El Worker de Cloudflare de Trucardo: reportes ("¿Algo que debamos mejorar?"), cuentas (/cuenta…)
* y el juego en red: encuentro (/sala/…) y credenciales TURN (/red/ice).
* Se arma en un solo archivo con `npm run build:server` -> server/worker.js (ese es el que se pega en el panel).
*/
/**
* GET /version: la última versión lanzada (ultima) y las versiones de lo online (red, api). Una app más vieja que
* ultima ve un cartelito que sugiere actualizar; una con red o api más bajos, el cartel que bloquea lo online
* (src/update.ts). Por eso este worker.js se pega el día del lanzamiento,
* después de publicar en Play (LANZAMIENTO.md).
*/
function versionReply(request) {
	if (request.method !== "GET" && request.method !== "OPTIONS") return null;
	const origin = request.headers.get("Origin");
	if (origin && !ALLOWED_ORIGINS.includes(origin)) return null;
	const headers = {
		"Content-Type": "application/json",
		"Cache-Control": "no-store",
		...cors(origin)
	};
	if (request.method === "OPTIONS") return new Response(null, {
		status: 204,
		headers
	});
	return new Response(JSON.stringify({
		ultima: APP_VERSION,
		red: 7,
		api: 1
	}), {
		status: 200,
		headers
	});
}
var src_default = { fetch(request, env, ctx) {
	const path = new URL(request.url).pathname;
	if (path === "/cuenta" || path.startsWith("/cuenta/")) return handleAccount(request, env, ALLOWED_ORIGINS, ctx ? {
		...defaultDeps,
		defer: (w) => ctx.waitUntil(w)
	} : defaultDeps);
	if (path.startsWith("/sala/")) return handleSala(request, env, ALLOWED_ORIGINS);
	if (path === "/red/ice") return handleIce(request, env, ALLOWED_ORIGINS);
	if (path === "/version") {
		const r = versionReply(request);
		if (r) return Promise.resolve(r);
	}
	return handle(request, env);
} };
export { Buzon, Sala, src_default as default, versionReply };
