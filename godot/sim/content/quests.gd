class_name Quests
## Missões e desafios (progressão no estilo Megabonk). Cada missão é um feito; ao completá-la, o
## conteúdo que ela libera pode ser comprado com essência e passa a aparecer nas runs.
## Conteúdo bloqueado no começo: ITENS_BLOQUEADOS + ARMAS_BLOQUEADAS (fora do sorteio até comprar).

const LOCKED_ITEMS := ["rusty_nail", "death_bell", "glass_eye", "ghost_lantern", "black_rose", "beating_heart", "hell_momentum", "stopped_clock", "abyss_eye", "eclipse_crown", "necro_tome"]
const LOCKED_WEAPONS := ["blast_seed", "shard_rain", "orbit_blades"]

## kind: "run" (feito numa run só, lido do resumo) ou "total" (somado entre runs, lido de counters).
## stat: campo do resumo (run) ou do counters (total). unlock: item/arma liberado. cost: essência.
const LIST := [
	{ "id": "urns_30", "name": "Quebra-Urnas", "desc": "Quebre 30 urnas funerárias.", "kind": "total", "stat": "urns", "goal": 30, "unlock": "rusty_nail", "cost": 25 },
	{ "id": "chests_25", "name": "Saqueador de Tumbas", "desc": "Abra 25 baús pagos.", "kind": "total", "stat": "chests", "goal": 25, "unlock": "glass_eye", "cost": 40 },
	{ "id": "bell_1", "name": "O Sino Dobra", "desc": "Vença um Sino do Desafio.", "kind": "total", "stat": "bells", "goal": 1, "unlock": "death_bell", "cost": 30 },
	{ "id": "bells_5", "name": "Campanário", "desc": "Vença 5 Sinos do Desafio.", "kind": "total", "stat": "bells", "goal": 5, "unlock": "black_rose", "cost": 60 },
	{ "id": "angel_3", "name": "Graça de Pedra", "desc": "Receba 3 dádivas do Anjo de Pedra.", "kind": "total", "stat": "angels", "goal": 3, "unlock": "ghost_lantern", "cost": 50 },
	{ "id": "cauldron_1", "name": "Receita Proibida", "desc": "Copie um item no Caldeirão da Bruxa.", "kind": "total", "stat": "cauldrons", "goal": 1, "unlock": "beating_heart", "cost": 70 },
	{ "id": "kills_5000", "name": "Ceifeiro", "desc": "Derrote 5.000 inimigos (somando as runs).", "kind": "total", "stat": "kills", "goal": 5000, "unlock": "hell_momentum", "cost": 80 },
	{ "id": "villains_5", "name": "Caçador de Vilões", "desc": "Derrote 5 vilões (somando as runs).", "kind": "total", "stat": "villains", "goal": 5, "unlock": "abyss_eye", "cost": 120 },
	{ "id": "diff_30", "name": "Abraço da Noite", "desc": "Termine uma run com dificuldade +30% ou mais.", "kind": "run", "stat": "difficultyPct", "goal": 30, "unlock": "eclipse_crown", "cost": 150 },
	{ "id": "level_40", "name": "Além do Limite", "desc": "Chegue ao nível 40 numa run.", "kind": "run", "stat": "level", "goal": 40, "unlock": "stopped_clock", "cost": 150 },
	{ "id": "tomb_1", "name": "Profanador", "desc": "Desperte e derrote o vilão de uma Lápide Maldita.", "kind": "total", "stat": "tombs", "goal": 1, "unlock": "necro_tome", "cost": 120 },
	{ "id": "swarm_2", "name": "Noite Sem Fim", "desc": "Sobreviva 2 minutos no Enxame Final.", "kind": "run", "stat": "overtimeSec", "goal": 120, "unlock": "blast_seed", "cost": 60 },
	{ "id": "evolve_3", "name": "Alquimista", "desc": "Evolua 3 armas (somando as runs).", "kind": "total", "stat": "evolutions", "goal": 3, "unlock": "shard_rain", "cost": 60 },
	{ "id": "challenge_1", "name": "Provação", "desc": "Vença o Ato I em qualquer desafio.", "kind": "total", "stat": "challenges", "goal": 1, "unlock": "orbit_blades", "cost": 60 },
	{ "id": "quests_5", "name": "Aprendiz das Sombras", "desc": "Complete 5 missões.", "kind": "total", "stat": "quests", "goal": 5, "reward": 50 },
	{ "id": "quests_10", "name": "Veterano da Noite", "desc": "Complete 10 missões.", "kind": "total", "stat": "quests", "goal": 10, "reward": 120 },
]

## Desafios de run: regras que deixam a run mais difícil em troca de essência extra.
const CHALLENGES := [
	{ "id": "", "name": "Nenhum", "desc": "Run normal." },
	{ "id": "one_weapon", "name": "Arma Única", "desc": "Só a arma inicial: nenhuma arma nova aparece. Essência ×1,5." },
	{ "id": "no_items", "name": "Mãos Vazias", "desc": "Baús, mercadores e anjos não dão itens. Essência ×1,5." },
	{ "id": "swift_horde", "name": "Horda Veloz", "desc": "Inimigos 30% mais rápidos. Essência ×1,5." },
	{ "id": "no_heal", "name": "Sangue Frio", "desc": "Sem regeneração, corações nem fogueiras. Essência ×1,5." },
]
const CHALLENGE_ESSENCE := 1.5

static func by_id(id: String) -> Dictionary:
	for q in LIST:
		if q.id == id: return q
	return {}

static func challenge(id: String) -> Dictionary:
	for c in CHALLENGES:
		if c.id == id: return c
	return CHALLENGES[0]

## Progresso atual (0..goal) de uma missão.
static func progress(q: Dictionary, save: Dictionary, summary: Dictionary = {}) -> float:
	if q.kind == "run":
		return float(save.get("questBest", {}).get(q.stat, 0.0)) if summary.is_empty() else maxf(float(save.get("questBest", {}).get(q.stat, 0.0)), float(summary.get(q.stat, 0.0)))
	if q.stat == "quests": return float((save.get("questsDone", []) as Array).size())
	return float(save.get("counters", {}).get(q.stat, 0.0))

## Itens/armas ainda bloqueados para este save.
static func locked_for(save: Dictionary) -> Dictionary:
	var out := {}
	var owned: Array = save.get("unlocks", [])
	for id in LOCKED_ITEMS + LOCKED_WEAPONS:
		if not (id in owned): out[id] = true
	return out

## Fim de run: soma os contadores, marca missões completas. Devolve os ids recém-completados.
static func apply_run(save: Dictionary, s: Dictionary) -> Array:
	var cnt: Dictionary = save.get("counters", {})
	for k in ["urns", "chests", "bells", "angels", "cauldrons", "kills", "villains", "tombs", "evolutions"]:
		cnt[k] = float(cnt.get(k, 0.0)) + float(s.get(k, 0.0))
	if s.get("challenge", "") != "" and s.won: cnt.challenges = float(cnt.get("challenges", 0.0)) + 1.0
	save.counters = cnt
	var best: Dictionary = save.get("questBest", {})
	for k in ["difficultyPct", "level", "overtimeSec"]: best[k] = maxf(float(best.get(k, 0.0)), float(s.get(k, 0.0)))
	save.questBest = best
	var done: Array = save.get("questsDone", [])
	var fresh := []
	# duas passadas: as missões de "complete N missões" contam as recém-completadas
	for _pass in 2:
		for q in LIST:
			if q.id in done: continue
			if progress(q, save) >= q.goal:
				done.append(q.id)
				fresh.append(q.id)
				if q.has("reward"): save.essence = float(save.essence) + q.reward
	save.questsDone = done
	return fresh
