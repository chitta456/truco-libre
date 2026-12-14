// ARCHIVO GENERADO con `npm run build:server` desde server/src/. No editarlo: se pega entero en el panel de Cloudflare.
// src/compat.ts
/**
* Versión de esta app (la de package.json). Se sube al armar cada versión para Play (LANZAMIENTO.md). El servidor
* publica la última lanzada; si es más nueva que esta, se sugiere actualizar con un cartelito que se puede cerrar
* (sin bloquear nada: el bloqueo es solo por NET_VERSION/API_VERSION).
*/
var APP_VERSION = "0.1.0";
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
*   DELETE /cuenta          borra la cuenta y todo lo guardado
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
		p = db.prepare(SCHEMA).run().then(() => db.prepare(HANDOFF_SCHEMA).run());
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
	const auth = request.headers.get("Authorization") ?? "";
	const token = auth.startsWith("Bearer ") ? auth.slice(7).trim() : "";
	const uid = token ? await verifyIdToken(token, PROJECT_ID, deps.keys, now / 1e3).catch(() => null) : null;
	if (!uid) return json(401, { error: "sesión vencida o inválida" });
	await ensureSchema(db);
	const gifts = giftOn(env) ? [BETA_GIFT] : [];
	if (path === "/cuenta" && request.method === "POST") return enter(db, uid, body, now, json, gifts);
	if (path === "/cuenta" && request.method === "DELETE") {
		await db.prepare("DELETE FROM cuentas WHERE uid = ?").bind(uid).run();
		return json(200, { ok: true });
	}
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
* El Worker de Cloudflare de Trucardo: reportes ("¿Algo que debamos mejorar?") y cuentas (/cuenta…).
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
		red: 6,
		api: 1
	}), {
		status: 200,
		headers
	});
}
var src_default = { fetch(request, env) {
	const path = new URL(request.url).pathname;
	if (path === "/cuenta" || path.startsWith("/cuenta/")) return handleAccount(request, env, ALLOWED_ORIGINS);
	if (path === "/version") {
		const r = versionReply(request);
		if (r) return Promise.resolve(r);
	}
	return handle(request, env);
} };
export { src_default as default, versionReply };
