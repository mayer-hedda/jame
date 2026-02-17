// Card logic section
const CardLogic = (() => {
	const state = {
		round: 1,
		health: 20,
		maxHealth: 20,
		hand: [],
		persistingCards: [],
		attackTotals: {
			me: 0,
			moo: 0,
			mow: 0,
		},
		enemies: [],
		handSizeBase: 5,
		extraCardsPerRound: 0,
		selectedEnemyId: null,
		flags: {
			meDouble: false,
			meRecoil: false,
			convertMooToMowRounds: 0,
			doubleAllDamage: false,
		},
	};

	const cardsById = new Map();

	const enemyNames = {
		me: ["Mech Drifter", "Me Warden", "Me Phantom"],
		moo: ["Moo Marauder", "Moo Brute", "Moo Skulk"],
		mow: ["Mow Ravager", "Mow Siren", "Mow Stalker"],
	};

	const healthNames = ["Med Patch", "Starlight Balm", "Orbit Tea", "Lunar Syrup"];
	const attackNames = ["Solar Lance", "Comet Hammer", "Ion Pitchfork", "Nova Shot"];

	const miscCards = [
		{
			name: "Me Overdrive",
			desc: "All Me attacks deal 2x damage but hit you for 1x.",
			apply: (context) => {
				context.flags.meDouble = true;
				context.flags.meRecoil = true;
				return "Me Overdrive boosts Me damage with recoil.";
			},
			isPersistent: true,
		},
		{
			name: "Moo Shift",
			desc: "Convert all Moo damage to Mow forever.",
			apply: (context) => {
				context.flags.convertMooToMowRounds = Infinity;
				return "Moo damage will convert to Mow forever.";
			},
			isPersistent: true,
		},
		{
			name: "Total Overcharge",
			desc: "Double all damage. Your hand shrinks to 3 cards.",
			apply: (context) => {
				context.flags.doubleAllDamage = true;
				context.handSizeBase = 3;
				return "Total Overcharge doubles all damage forever.";
			},
			isPersistent: true,
		},
		{
			name: "Risky Boost",
			desc: "Get +1 card each round but lose 5 health now.",
			apply: (context) => {
				context.extraCardsPerRound += 1;
				context.health = Math.max(0, context.health - 5);
				return "Risky Boost grants extra cards at a cost.";
			},
			isPersistent: true,
		},
	];

	const randomPick = (list) => list[Math.floor(Math.random() * list.length)];
	const randomInt = (min, max) => min + Math.floor(Math.random() * (max - min + 1));

	const createEnemy = () => {
		const types = ["me", "moo", "mow"];
		const type = randomPick(types);
		const health = randomInt(8, 14);
		const attack = randomInt(2, 6);
		return {
			id: `enemy-${Date.now()}-${Math.random().toString(16).slice(2)}`,
			type,
			name: randomPick(enemyNames[type]),
			health,
			maxHealth: health,
			attack,
		};
	};

	const createEnemies = () => {
		state.enemies = Array.from({ length: 3 }, () => createEnemy());
	};

	const createCard = (id) => {
		const roll = Math.random();
		let type = "attack";
		if (roll < 0.05) {
			type = "health";
		} else if (roll < 0.7) {
			type = "attack";
		} else {
			type = "misc";
		}

		if (type === "health") {
			const value = randomInt(4, 8);
			return {
				id,
				type,
				name: randomPick(healthNames),
				value,
				desc: `Heal +${value}`,
			};
		}

		if (type === "attack") {
			const damage = {
				me: randomInt(1, 4),
				moo: randomInt(1, 4),
				mow: randomInt(1, 4),
			};
			return {
				id,
				type,
				name: randomPick(attackNames),
				damage,
				desc: "Damage per type.",
			};
		}

		const misc = randomPick(miscCards);
		return {
			id,
			type,
			name: misc.name,
			value: 0,
			desc: misc.desc,
			apply: misc.apply,
		};
	};

	const createHand = (count) => {
		state.hand = [];
		cardsById.clear();
		state.persistingCards.forEach((card) => {
			state.hand.push(card);
			cardsById.set(card.id, card);
		});
		for (let i = 0; i < count; i += 1) {
			const card = createCard(`card-${state.round}-${i}-${Date.now()}`);
			state.hand.push(card);
			cardsById.set(card.id, card);
		}
	};

	const resetRoundStats = () => {
		state.attackTotals.me = 0;
		state.attackTotals.moo = 0;
		state.attackTotals.mow = 0;
		state.flags.meDouble = false;
		state.flags.meRecoil = false;
	};

	const addPersistingCard = (card) => {
		if (!state.persistingCards.some((c) => c.id === card.id)) {
			state.persistingCards.push(card);
		}
	};

	const removePersistingCard = (cardId) => {
		state.persistingCards = state.persistingCards.filter((c) => c.id !== cardId);
	};

	const startRound = () => {
		resetRoundStats();
		createEnemies();
		const handSize = state.handSizeBase + state.extraCardsPerRound;
		createHand(handSize);
	};

	const applyCard = (card, log) => {
		if (card.type === "health") {
			state.health = Math.min(state.maxHealth, state.health + card.value);
			log.push(`${card.name} restores ${card.value} health.`);
			return;
		}

		if (card.type === "attack") {
			state.attackTotals.me += card.damage.me;
			state.attackTotals.moo += card.damage.moo;
			state.attackTotals.mow += card.damage.mow;
			log.push(`${card.name} arms Me/Moo/Mow damage.`);
			return;
		}

		if (card.apply) {
			log.push(card.apply(state));
		}
	};

	const resolveRound = (playedCards) => {
		const log = [];
		playedCards.forEach((card) => applyCard(card, log));

		let meDamage = state.attackTotals.me;
		let mooDamage = state.attackTotals.moo;
		let mowDamage = state.attackTotals.mow;

		if (state.flags.convertMooToMowRounds > 0) {
			mowDamage += mooDamage;
			mooDamage = 0;
			log.push("Moo damage converts into Mow damage.");
		}

		let recoilDamage = 0;
		if (state.flags.meDouble) {
			recoilDamage = meDamage;
			meDamage *= 2;
			log.push("Me damage surges to double power.");
		}

		const damageMultiplier = state.flags.doubleAllDamage ? 2 : 1;
		meDamage *= damageMultiplier;
		mooDamage *= damageMultiplier;
		mowDamage *= damageMultiplier;
		recoilDamage *= damageMultiplier;

		const damageByType = {
			me: meDamage,
			moo: mooDamage,
			mow: mowDamage,
		};

		state.enemies.forEach((enemy) => {
			const damage = damageByType[enemy.type] || 0;
			const before = enemy.health;
			enemy.health = Math.max(0, enemy.health - damage);
			if (damage > 0) {
				log.push(`${enemy.name} takes ${before - enemy.health} damage.`);
			}
		});

		const enemyAttack = state.enemies
			.filter((enemy) => enemy.health > 0)
			.reduce((total, enemy) => total + enemy.attack, 0);

		const totalIncoming = enemyAttack * damageMultiplier + recoilDamage;
		if (totalIncoming > 0) {
			state.health = Math.max(0, state.health - totalIncoming);
			log.push(`The wave strikes for ${totalIncoming} damage.`);
		} else {
			log.push("No damage gets through this round.");
		}

		if (recoilDamage > 0) {
			log.push(`Me Overdrive recoil hits for ${recoilDamage}.`);
		}

		if (state.flags.convertMooToMowRounds > 0) {
			state.flags.convertMooToMowRounds -= 1;
		}

		return log;
	};

	return {
		state,
		cardsById,
		startRound,
		resolveRound,
		addPersistingCard,
		removePersistingCard,
	};
})();

// UI + interaction section
const handEl = document.querySelector("#hand");
const enemyGridEl = document.querySelector("#enemy-grid");
const slots = Array.from(document.querySelectorAll(".slot"));
const roundEl = document.querySelector("#round-number");
const healthEl = document.querySelector("#health");
const attackMeEl = document.querySelector("#attack-me");
const attackMooEl = document.querySelector("#attack-moo");
const attackMowEl = document.querySelector("#attack-mow");
const logEl = document.querySelector("#event-log");
const resolveButton = document.querySelector("#resolve-round");

const dragState = {
	placements: new Map(),
	slotToCard: new Map(),
	topZ: 1,
};

const setCardTransform = (card, tx, ty) => {
	card.dataset.tx = tx;
	card.dataset.ty = ty;
	card.style.setProperty("--tx", `${tx}px`);
	card.style.setProperty("--ty", `${ty}px`);
};

const resetDragState = () => {
	dragState.placements.clear();
	dragState.slotToCard.clear();
	dragState.topZ = 1;
};

const snapCardToSlot = (card, slotIndex) => {
	const slot = slots[slotIndex];
	if (!slot) {
		return;
	}

	const cardId = card.dataset.id || "";
	if (!cardId) {
		return;
	}

	const occupiedBy = dragState.slotToCard.get(slotIndex);
	if (occupiedBy && occupiedBy !== cardId) {
		return;
	}

	const cardRect = card.getBoundingClientRect();
	const slotRect = slot.getBoundingClientRect();
	const cardCenterX = cardRect.left + cardRect.width / 2;
	const cardCenterY = cardRect.top + cardRect.height / 2;
	const slotCenterX = slotRect.left + slotRect.width / 2;
	const slotCenterY = slotRect.top + slotRect.height / 2;

	const currentTx = Number(card.dataset.tx || 0);
	const currentTy = Number(card.dataset.ty || 0);
	const targetTx = currentTx + (slotCenterX - cardCenterX);
	const targetTy = currentTy + (slotCenterY - cardCenterY);

	setCardTransform(card, targetTx, targetTy);

	dragState.placements.set(cardId, slotIndex);
	dragState.slotToCard.set(slotIndex, cardId);
	card.dataset.slot = `${slotIndex}`;
};

const clearCardSlot = (card) => {
	const cardId = card.dataset.id || "";
	if (!cardId) {
		return;
	}

	const previousSlot = dragState.placements.get(cardId);
	if (previousSlot !== undefined) {
		dragState.slotToCard.delete(previousSlot);
	}
	dragState.placements.delete(cardId);
	card.dataset.slot = "";
};

const attachCardInteractions = (card) => {
	card.addEventListener("click", () => {
		if (card.dataset.skipClick === "true") {
			card.dataset.skipClick = "false";
			return;
		}

		card.classList.toggle("flipped");
		card.classList.toggle("selected");
	});

	card.addEventListener("pointerdown", (event) => {
		event.preventDefault();
		card.setPointerCapture(event.pointerId);
		dragState.topZ += 1;
		card.style.zIndex = String(dragState.topZ);

		const startX = event.clientX;
		const startY = event.clientY;
		const startTx = Number(card.dataset.tx || 0);
		const startTy = Number(card.dataset.ty || 0);

		let moved = false;
		card.classList.add("dragging");
		clearCardSlot(card);

		const handleMove = (moveEvent) => {
			moveEvent.preventDefault();
			const dx = moveEvent.clientX - startX;
			const dy = moveEvent.clientY - startY;

			if (!moved && (Math.abs(dx) > 3 || Math.abs(dy) > 3)) {
				moved = true;
			}

			const tx = startTx + dx;
			const ty = startTy + dy;
			setCardTransform(card, tx, ty);
		};

		const handleUp = (upEvent) => {
			card.releasePointerCapture(upEvent.pointerId);
			card.classList.remove("dragging");
			card.removeEventListener("pointermove", handleMove);
			card.removeEventListener("pointerup", handleUp);
			card.removeEventListener("pointercancel", handleUp);

			const cardRect = card.getBoundingClientRect();
			const cardCenterX = cardRect.left + cardRect.width / 2;
			const cardCenterY = cardRect.top + cardRect.height / 2;
			let nearestSlotIndex = -1;
			let nearestDistance = Number.POSITIVE_INFINITY;

			slots.forEach((slot, index) => {
				const slotRect = slot.getBoundingClientRect();
				const slotCenterX = slotRect.left + slotRect.width / 2;
				const slotCenterY = slotRect.top + slotRect.height / 2;
				const dx = slotCenterX - cardCenterX;
				const dy = slotCenterY - cardCenterY;
				const distance = Math.hypot(dx, dy);

				if (distance < nearestDistance) {
					nearestDistance = distance;
					nearestSlotIndex = index;
				}
			});

			if (nearestSlotIndex !== -1 && nearestDistance < 90) {
				snapCardToSlot(card, nearestSlotIndex);
			}

			if (moved) {
				card.dataset.skipClick = "true";
			}
		};

		card.addEventListener("pointermove", handleMove);
		card.addEventListener("pointerup", handleUp);
		card.addEventListener("pointercancel", handleUp);
	});
};

const renderEnemies = () => {
	enemyGridEl.innerHTML = "";
	CardLogic.state.enemies.forEach((enemy) => {
		const card = document.createElement("div");
		card.className = "enemy-card";
		card.dataset.type = enemy.type;
		card.dataset.id = enemy.id;
		if (CardLogic.state.selectedEnemyId === enemy.id) {
			card.classList.add("selected");
		}
		card.innerHTML = `
			<div class="enemy-tag">${enemy.type}</div>
			<div class="enemy-name">${enemy.name}</div>
			<div class="enemy-stats">
				<div>HP <strong>${enemy.health}</strong></div>
				<div>ATK <strong>${enemy.attack}</strong></div>
			</div>
		`;
		card.addEventListener("click", () => {
			if (CardLogic.state.selectedEnemyId === enemy.id) {
				CardLogic.state.selectedEnemyId = null;
			} else {
				CardLogic.state.selectedEnemyId = enemy.id;
			}
			renderEnemies();
		});
		enemyGridEl.appendChild(card);
	});
};

const renderHand = () => {
	handEl.innerHTML = "";
	CardLogic.state.hand.forEach((cardData) => {
		const card = document.createElement("div");
		card.className = "card";
		card.dataset.id = cardData.id;
		card.dataset.type = cardData.type;

		const attackGrid =
			cardData.type === "attack"
				? `
					<div class="attack-grid">
						<span>Me ${cardData.damage.me}</span>
						<span>Moo ${cardData.damage.moo}</span>
						<span>Mow ${cardData.damage.mow}</span>
					</div>
				`
				: "";

		card.innerHTML = `
			<div class="card-inner">
				<div class="card-face card-front">
					<span class="card-type">${cardData.type}</span>
					<div class="planet"></div>
					<div class="card-title">${cardData.name}</div>
					${attackGrid}
					<div class="card-effect">${cardData.desc}</div>
				</div>
				<div class="card-face card-back">
					<div class="card-back-art"></div>
					<p>Cosmic Cow</p>
				</div>
			</div>
		`;

		attachCardInteractions(card);
		handEl.appendChild(card);
	});
};

const updateStats = () => {
	roundEl.textContent = String(CardLogic.state.round);
	healthEl.textContent = String(CardLogic.state.health);
	attackMeEl.textContent = String(CardLogic.state.attackTotals.me);
	attackMooEl.textContent = String(CardLogic.state.attackTotals.moo);
	attackMowEl.textContent = String(CardLogic.state.attackTotals.mow);
};

const logMessage = (message) => {
	const item = document.createElement("li");
	item.textContent = message;
	logEl.prepend(item);
};

const getPlayedCards = () => {
	const entries = Array.from(dragState.placements.entries()).map(([cardId, slotIndex]) => ({
		cardId,
		slotIndex,
	}));

	return entries
		.sort((a, b) => a.slotIndex - b.slotIndex)
		.map((entry) => CardLogic.cardsById.get(entry.cardId))
		.filter(Boolean);
};

const clearHandAndSlots = () => {
	resetDragState();
	handEl.innerHTML = "";
};

const startRound = () => {
	CardLogic.startRound();
	clearHandAndSlots();
	renderEnemies();
	renderHand();
	updateStats();
	logMessage(`Round ${CardLogic.state.round} begins.`);
};

resolveButton.addEventListener("click", () => {
	const played = getPlayedCards();

	// Extract and persist misc cards
	const miscCardsPlayed = played.filter((c) => c.type === "misc");
	miscCardsPlayed.forEach((card) => {
		CardLogic.addPersistingCard(card);
	});

	const log = CardLogic.resolveRound(played);
	log.forEach((entry) => logMessage(entry));

	if (CardLogic.state.health <= 0) {
		logMessage("The cow is lost in the void. Refresh to try again.");
		resolveButton.disabled = true;
		resolveButton.textContent = "Run Ended";
		updateStats();
		return;
	}

	CardLogic.state.round += 1;
	startRound();
});

startRound();
