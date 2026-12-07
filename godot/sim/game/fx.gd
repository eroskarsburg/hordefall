class_name FxSink
extends RefCounted
## Interface entre a simulação e a apresentação (render/áudio/UI) — src/game/fx.ts.
## A simulação chama estes métodos; a apresentação estende a classe e sobrescreve o que usa.

## kind: 0 normal · 1 crítico · 2 supercrítico
func damage(_x: float, _y: float, _z: float, _amount: float, _kind: int, _enemy: int) -> void: pass
func burst(_x: float, _y: float, _z: float, _color: int, _count: int, _speed: float = 6.0) -> void: pass
func lightning(_x0: float, _y0: float, _z0: float, _x1: float, _y1: float, _z1: float, _color: int) -> void: pass
func cone(_x: float, _y: float, _z: float, _angle: float, _range: float, _color: int) -> void: pass
## Efeito visual próprio de uma habilidade.
func spell(_id: String, _x: float, _y: float, _z: float, _r: float, _color: int) -> void: pass
## Uma telegrafia/golpe do céu terminou o atraso e acertou (impacto visual).
func area_fired(_kind: int, _art: int, _slot: int, _x: float, _y: float, _z: float, _r: float, _color: int) -> void: pass
func sfx(_name: String, _combo: int = 0) -> void: pass
func shake(_amount: float) -> void: pass
func hitstop(_seconds: float) -> void: pass
## kind: info | warn | good | boss
func toast(_text: String, _kind: String = "info") -> void: pass
## Subiu de nível (flash, onda de choque, câmera lenta).
func level_up() -> void: pass
## Item obtido (destaque na HUD).
func item_get(_id: String) -> void: pass
## Jogador levou dano (número vermelho, tremida da barra).
func player_hit(_amount: float) -> void: pass
