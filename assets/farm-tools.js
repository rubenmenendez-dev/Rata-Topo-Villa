(() => {
  const tools = [
    { id: "hoe", name: "Azada", price: 0 },
    { id: "shears", name: "Tijeras", price: 0 },
    { id: "scythe", name: "Guadaña", price: 8 },
    { id: "rake", name: "Rastrillo", price: 6 },
    { id: "pruners", name: "Hojas de podar", price: 7 },
  ];
  const requiredTool = {
    gardenGrass: "scythe",
    meadowGrass: "scythe",
    leaves: "rake",
    nettles: "pruners",
  };
  const workNames = {
    gardenGrass: "Hierba del jardín",
    meadowGrass: "Hierba del prado de las ovejas",
    leaves: "Hojas caídas",
    nettles: "Ortigas",
  };
  const wornTools = new Set(tools.map(({ id }) => id));
  const startSharpness = Object.fromEntries(tools.map(({ id }) => [id, 100]));
  const startOwnership = Object.fromEntries(tools.map(({ id }) => [id, id === "hoe" || id === "shears"]));
  let game;

  function initializeState(state) {
    const savedFieldwork = state.fieldwork ?? {};
    const week = Math.floor((Math.max(1, Math.floor(state.time / 900) + 1) - 1) / 7);
    state.toolOwned = { ...startOwnership, ...state.toolOwned };
    state.toolSharpness = { ...startSharpness, ...state.toolSharpness };
    state.fieldwork = {
      ...savedFieldwork,
      week: savedFieldwork.week ?? week,
      gardenGrass: { heightCm: 6, ...savedFieldwork.gardenGrass },
      meadowGrass: { heightCm: 10, ...savedFieldwork.meadowGrass },
      leaves: { ready: true, ...savedFieldwork.leaves },
      nettles: { ready: true, ...savedFieldwork.nettles },
      leavesCollected: savedFieldwork.leavesCollected ?? 0,
      nettlesCollected: savedFieldwork.nettlesCollected ?? 0,
    };
  }

  function available(state, id) {
    if (!wornTools.has(id)) return true;
    return state.toolOwned?.[id] === true && state.toolSharpness?.[id] > 0;
  }

  function markWear(state, id, correct) {
    if (!wornTools.has(id) || !available(state, id)) return null;
    const loss = correct ? 2 : 25;
    state.toolSharpness[id] = Math.max(0, state.toolSharpness[id] - loss);
    if (state.toolSharpness[id] === 0) {
      if (state.tool === id) state.tool = "hands";
      return `${tools.find((tool) => tool.id === id).name} se ha roto. Repárala en el granero.`;
    }
    return correct ? null : `${tools.find((tool) => tool.id === id).name}: uso incorrecto, pierde filo (${state.toolSharpness[id]} %).`;
  }

  function refresh() {
    game.refresh();
  }

  function panelMarkup(state) {
    const rows = tools.map((tool) => {
      const owned = state.toolOwned[tool.id];
      const sharpness = state.toolSharpness[tool.id];
      if (!owned) {
        return `<div class="row"><span>${tool.name}</span><button data-action="farm:collect:${tool.id}">Recoger · ${tool.price ? `${tool.price} €` : "gratis"}</button></div>`;
      }
      const action = sharpness === 0 || (tool.id === "hoe" && state.wear >= 3)
        ? `<button data-action="farm:repair:${tool.id}" ${state.money < 12 ? "disabled" : ""}>Reparar · 12 €</button>`
        : `<button data-action="farm:sharpen:${tool.id}" ${sharpness >= 100 || state.money < 2 ? "disabled" : ""}>Afilar · 2 €</button>`;
      return `<div class="row"><span>${tool.name} · ${sharpness} % de filo</span><span class="farm-tool-actions"><button data-action="farm:equip:${tool.id}" ${available(state, tool.id) ? "" : "disabled"}>Equipar</button>${action}</span></div>`;
    }).join("");
    return `<section class="farm-tools"><h3>Aperos de labranza</h3><p class="hint">Recoge y equipa aperos aquí. Un uso incorrecto los desgasta más; afílalos antes de que se rompan.</p>${rows}<p class="hint">Gestos táctiles: desliza hacia arriba para trabajar y a izquierda o derecha para cambiar de apero.</p></section>`;
  }

  function ensurePanel() {
    const dialog = document.querySelector("dialog");
    const content = document.getElementById("content");
    if (!dialog?.open || document.getElementById("heading")?.textContent !== "El granero" || !content) return;
    if (!content.querySelector(".farm-tools")) content.insertAdjacentHTML("beforeend", panelMarkup(game.state));
  }

  function handlePanelAction(event) {
    const button = event.target.closest("[data-action^='farm:']");
    if (!button) return;
    const [kind, action, id] = button.dataset.action.split(":");
    if (kind !== "farm" || !tools.some((tool) => tool.id === id)) return;
    const state = game.state;
    const tool = tools.find((entry) => entry.id === id);
    if (action === "collect") {
      if (state.toolOwned[id]) return;
      if (state.money < tool.price) return game.notice(`Necesitas ${tool.price} € para recoger la ${tool.name.toLowerCase()}.`);
      state.money -= tool.price;
      state.toolOwned[id] = true;
      state.toolSharpness[id] = 100;
      game.notice(`${tool.name} recogida del granero.`);
    } else if (action === "equip") {
      if (!available(state, id)) return game.notice(`La ${tool.name.toLowerCase()} está rota. Repárala antes de usarla.`);
      game.select(id);
    } else if (action === "sharpen") {
      if (!state.toolOwned[id] || state.toolSharpness[id] <= 0 || state.toolSharpness[id] >= 100 || state.money < 2) return;
      state.money -= 2;
      state.toolSharpness[id] = 100;
      game.notice(`${tool.name} afilada.`);
    } else if (action === "repair") {
      if (!state.toolOwned[id] || (state.toolSharpness[id] !== 0 && !(id === "hoe" && state.wear >= 3)) || state.money < 12) return;
      state.money -= 12;
      state.toolSharpness[id] = 100;
      if (id === "hoe") {
        state.wear = 0;
        state.repaired = true;
      }
      game.notice(`${tool.name} reparada y afilada.`);
    }
    refresh();
    document.querySelector(".farm-tools")?.remove();
    ensurePanel();
  }

  function describe(item) {
    const state = game.state.fieldwork;
    const name = workNames[item.work];
    if (item.work.endsWith("Grass")) {
      return `${name} · ${state[item.work].heightCm} cm · usa la guadaña`;
    }
    return `${name} · ${state[item.work].ready ? "lista para recoger" : "ya recogidas esta semana"} · usa ${item.work === "leaves" ? "el rastrillo" : "las hojas de podar"}`;
  }

  function updateVisuals() {
    for (const target of game.targets.filter((entry) => entry.type === "farmwork")) {
      const state = game.state.fieldwork[target.item.work];
      const visible = target.item.work.endsWith("Grass") ? state.heightCm > 0 : state.ready;
      if (target.item.visual) target.item.visual.visible = visible;
      if (target.item.work.endsWith("Grass")) {
        for (const blade of target.item.blades ?? []) {
          blade.visible = visible;
          blade.scale.y = Math.max(0.05, state.heightCm / 10);
        }
      }
    }
  }

  function addVisuals(context) {
    const colors = { grass: [0x6c9847, 0x82a853, 0xa0b65c], leaves: [0xc48a3d, 0xd4a24c, 0x9f6332], nettles: [0x43734a, 0x5a8d51, 0x779f57] };
    for (const target of context.targets.filter((entry) => entry.type === "farmwork")) {
      const group = new context.Group();
      const grass = target.item.work.endsWith("Grass");
      const kind = grass ? "grass" : target.item.work === "leaves" ? "leaves" : "nettles";
      const blades = [];
      const count = kind === "leaves" ? 9 : 14;
      for (let index = 0; index < count; index += 1) {
        const width = kind === "leaves" ? 0.2 : 0.035;
        const height = kind === "leaves" ? 0.035 : 0.24 + (index % 4) * 0.045;
        const mesh = new context.Mesh(
          new context.BoxGeometry(width, height, kind === "leaves" ? 0.14 : 0.035),
          new context.Material({ color: colors[kind][index % colors[kind].length], roughness: 0.9 }),
        );
        if (kind === "leaves") {
          mesh.position.set(((index % 3) - 1) * 0.15, 0.035, (Math.floor(index / 3) - 1) * 0.12);
          mesh.rotation.y = index * 0.7;
        } else {
          mesh.position.set(Math.sin(index * 2.4) * 0.28, height / 2, Math.cos(index * 1.8) * 0.24);
          mesh.rotation.z = Math.sin(index) * 0.19;
        }
        group.add(mesh);
        if (grass) blades.push(mesh);
      }
      group.position.set(target.item.x, 0, target.item.z);
      context.scene.add(group);
      target.item.visual = group;
      target.item.blades = blades;
    }
    updateVisuals();
  }

  function advanceWeek(state, day) {
    const week = Math.floor((day - 1) / 7);
    const fieldwork = state.fieldwork;
    while (fieldwork.week < week) {
      fieldwork.week += 1;
      fieldwork.gardenGrass.heightCm = Math.min(45, fieldwork.gardenGrass.heightCm + 1);
      fieldwork.meadowGrass.heightCm = Math.min(45, fieldwork.meadowGrass.heightCm + 1);
      fieldwork.leaves.ready = true;
      fieldwork.nettles.ready = true;
    }
    updateVisuals();
  }

  function perform(state, item) {
    const expected = requiredTool[item.work];
    const selected = state.tool;
    if (!expected) return "No se reconoce este trabajo.";
    if (selected !== expected) {
      const message = wornTools.has(selected)
        ? markWear(state, selected, false)
        : null;
      refresh();
      return message ?? `Para ${workNames[item.work].toLowerCase()} necesitas ${tools.find((tool) => tool.id === expected).name.toLowerCase()}.`;
    }
    if (!available(state, expected)) return `Recoge o repara ${tools.find((tool) => tool.id === expected).name.toLowerCase()} en el granero.`;

    const fieldwork = state.fieldwork;
    let result;
    if (item.work.endsWith("Grass")) {
      const grass = fieldwork[item.work];
      if (grass.heightCm < 1) return "La hierba está recién segada. Crecerá 1 cm la próxima semana.";
      const bundles = Math.max(1, Math.floor(grass.heightCm / 8));
      grass.heightCm = 0;
      state.stock[game.hayIndex] += bundles;
      state.harvested += bundles;
      result = `Hierba segada · +${bundles} ${bundles === 1 ? "fardo" : "fardos"} de heno al granero.`;
    } else if (!fieldwork[item.work].ready) {
      return item.work === "leaves" ? "Ya recogiste las hojas esta semana." : "Ya cortaste las ortigas esta semana.";
    } else if (item.work === "leaves") {
      fieldwork.leaves.ready = false;
      fieldwork.leavesCollected += 1;
      result = "Hojas recogidas y apartadas para compost.";
    } else {
      fieldwork.nettles.ready = false;
      fieldwork.nettlesCollected += 1;
      result = "Ortigas cortadas · El lindero queda despejado.";
    }
    const wearMessage = markWear(state, expected, true);
    updateVisuals();
    refresh();
    return wearMessage ? `${result} ${wearMessage}` : result;
  }

  function wrongUse(state, selected, expected, type) {
    if (type === "farmwork" || !wornTools.has(selected) || selected === expected) return null;
    return markWear(state, selected, false);
  }

  function updateBelt(state, belt) {
    for (const button of belt.children) {
      const id = button.dataset.tool;
      if (!id) continue;
      const owned = state.toolOwned?.[id] !== false;
      const sharpness = state.toolSharpness?.[id];
      button.hidden = (id === "tiller" && !state.motor) || !owned || sharpness === 0;
      button.title = `${button.getAttribute("aria-label")}${sharpness === undefined ? "" : ` · filo ${sharpness} %`}`;
      button.setAttribute("aria-disabled", String(!owned || sharpness === 0));
      button.classList.toggle("blunt", sharpness !== undefined && sharpness < 25);
    }
  }

  function init(context) {
    game = context;
    initializeState(context.state);
    addVisuals(context);
    const content = document.getElementById("content");
    content?.addEventListener("click", handlePanelAction);
    new MutationObserver(ensurePanel).observe(document.querySelector("dialog"), { childList: true, subtree: true, attributes: true, attributeFilter: ["open"] });
    const look = document.getElementById("mobileLook");
    if (look) {
      look.setAttribute("aria-label", "Desliza hacia arriba para trabajar y a los lados para cambiar de apero");
      look.innerHTML = "<span>↑ Usar apero<br>↔ Cambiar</span>";
      let start;
      look.addEventListener("pointerdown", (event) => {
        start = { x: event.clientX, y: event.clientY };
      });
      look.addEventListener("pointerup", (event) => {
        if (!start) return;
        const dx = event.clientX - start.x;
        const dy = event.clientY - start.y;
        start = undefined;
        if (Math.max(Math.abs(dx), Math.abs(dy)) < 42) return;
        event.preventDefault();
        if (Math.abs(dx) > Math.abs(dy)) {
          const availableTools = Object.keys(context.tools).filter((id) =>
            !["hands", "seed", "water", "feed", "sapling"].includes(id)
            && available(context.state, id)
            && (id !== "tiller" || context.state.motor),
          );
          const current = availableTools.indexOf(context.state.tool);
          const next = (current + (dx < 0 ? 1 : -1) + availableTools.length) % availableTools.length;
          if (availableTools.length) context.select(availableTools[next]);
        } else if (dy < 0) {
          if (context.state.held >= 0 || context.getTarget()?.type === "animal") context.pickup();
          else context.use();
        }
      });
      look.addEventListener("pointercancel", () => { start = undefined; });
    }
    updateBelt(context.state, document.getElementById("tools"));
  }

  window.RataFarmTools = {
    init,
    available,
    describe,
    perform,
    wrongUse,
    wear: markWear,
    updateBelt,
    advanceWeek,
  };
})();
