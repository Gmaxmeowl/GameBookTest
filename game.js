
/**
 * ESCANOR ENGINE v3.4.1
 * Профессиональный конструктор интерактивного сторителлинга.
 */

let gameConfig = {
    title: "Escanor",
    version: "3.4.1",
    devMode: true,
    menuBackground: "",
    defaultPlayerName: "Герой",
    hotkeys: {
        openEditor: "Shift+5",
        openDebug: "Shift+6"
    },
    ui: {
        gameBackground: "#f8fafc",
        gameTextColor: "#0f172a",
        gameViewBg: "#ffffff",
        gameFontFamily: "serif",
        gameFontSize: "20",
        editorSidebarBg: "#0f1115",
        editorMainBg: "#161b22",
        editorAccentColor: "#6366f1"
    }
};

/**
 * БАЗОВЫЕ ДАННЫЕ (БД)
 */
let masterItems = {
    "prison_key": { name: "Тюремный ключ", desc: "Старый и немного заржавевший ключ от тяжелой двери." }
};

let masterCharacters = {
    "guard": { 
        name: "Охранник", 
        avatar: "https://api.dicebear.com/7.x/bottts/svg?seed=guard",
        initialRel: 10,
        colorGood: "#10b981",
        colorNeutral: "#3b82f6",
        colorBad: "#ef4444",
        triggers: [
            { type: "REL_LT", value: 0, actions: [
                { type: "SHOW_MSG", value: "Охранник в ярости покидает пост!" },
                { type: "REM_CHAR", value: "guard" }
            ]}
        ]
    }
};

let masterFlags = {
    "joked_with_guard": { name: "Пошутил с охранником" },
    "knowsSecret": { name: "Знает секрет" }
};

/**
 * ТЕКУЩЕЕ СОСТОЯНИЕ
 */
let gameState = {
    inventory: [],
    relationships: {},
    activeCharacters: ["guard"],
    activeItems: [], 
    flags: {},
    currentSceneId: "start",
    playerName: ""
};

const INITIAL_STATE = JSON.parse(JSON.stringify(gameState));

/**
 * СОСТОЯНИЕ РЕДАКТОРА
 */
let editorTab = 'scenes';
let editingSceneId = 'start';
let dbSearchQuery = "";
let expandedDbIds = new Set(["guard"]);
let isTestingMode = false;

/**
 * СЮЖЕТНЫЕ СЦЕНЫ
 */
let scenes = {
    "start": {
        id: "start",
        name: "Начало приключения",
        type: "normal",
        text: "Приветствую тебя, {playerName}.\n\nТы находишься в самом начале пути. Этот мир чист и ждет твоего пера. Используй Редактор (Мастерскую), чтобы создать свою первую главу.",
        choices: [
            {
                text: "Пошутить с охранником",
                isActive: true,
                nextSceneId: "start",
                ruleChains: [
                    {
                        name: "Шутка с секретом",
                        conditions: [{ type: "FLAG_SET", value: "knowsSecret" }],
                        actions: [
                            { type: "SHOW_MSG", value: "Охранник удивлен вашим знанием. 'Как ты узнал об этом?!'" },
                            { type: "CHANGE_REL", who: "guard", value: 20 }
                        ]
                    }
                ]
            }
        ]
    }
};

/**
 * ПРИМЕНЕНИЕ ДИЗАЙНА
 */
function applyUIStyles() {
    const ui = gameConfig.ui || {};
    const root = document.documentElement;
    root.style.setProperty('--game-bg', ui.gameBackground);
    root.style.setProperty('--game-text', ui.gameTextColor);
    root.style.setProperty('--game-view-bg', ui.gameViewBg);
    let fontStack = ui.gameFontFamily === 'serif' ? "'Merriweather', serif" : ui.gameFontFamily === 'monospace' ? "monospace" : "'Inter', sans-serif";
    root.style.setProperty('--game-font', fontStack);
    root.style.setProperty('--game-font-size', (ui.gameFontSize || 20) + 'px');
    root.style.setProperty('--editor-main-bg', ui.editorMainBg);
    root.style.setProperty('--editor-sidebar-bg', ui.editorSidebarBg);
    root.style.setProperty('--editor-accent', ui.editorAccentColor);
    
    if (gameConfig.devMode === false) {
        document.querySelectorAll('.dev-tool').forEach(el => el.classList.add('hidden'));
    } else {
        document.querySelectorAll('.dev-tool').forEach(el => el.classList.remove('hidden'));
    }
}

/** 
 * ГЛОБАЛЬНЫЕ ФУНКЦИИ УПРАВЛЕНИЯ ИГРОЙ
 */
window.showMainMenu = () => {
    const menu = document.getElementById('main-menu-overlay');
    const continueBtn = document.getElementById('btn-continue');
    if (menu) menu.classList.remove('hidden');
    if (localStorage.getItem('if_engine_v3') && continueBtn) continueBtn.classList.remove('hidden');
    updateUI();
};

window.startNewGame = () => {
    if (confirm("Начать новую историю? Весь текущий путь будет сброшен.")) {
        gameState = JSON.parse(JSON.stringify(INITIAL_STATE));
        Object.entries(masterCharacters).forEach(([id, data]) => {
            gameState.relationships[id] = data.initialRel || 0;
        });
        gameState.playerName = document.getElementById('player-name-input').value.trim() || gameConfig.defaultPlayerName;
        document.getElementById('main-menu-overlay').classList.add('hidden');
        renderScene('start');
    }
};

window.continueGame = () => {
    const saved = localStorage.getItem('if_engine_v3');
    if (saved) {
        gameState = JSON.parse(saved);
        document.getElementById('main-menu-overlay').classList.add('hidden');
        renderScene(gameState.currentSceneId);
    }
};

window.showDebugInfo = () => {
    if (!gameConfig.devMode) return;
    const overlay = document.getElementById('debug-overlay');
    const content = document.getElementById('debug-content');
    if (overlay && content) {
        overlay.classList.remove('hidden');
        content.textContent = JSON.stringify({ "Сцена": gameState.currentSceneId, "Игрок": gameState.playerName, "Инвентарь": gameState.inventory, "Отношения": gameState.relationships, "Флаги": gameState.flags, "Активные Персонажи": gameState.activeCharacters, "Активные Предметы": gameState.activeItems }, null, 4);
    }
};

/** 
 * ДВИЖОК ЛОГИКИ
 */
let messageQueue = [];
let typingInterval = null;
let typingText = "";
let isTyping = false;

function interpolateText(text) {
    if (!text) return "";
    const name = gameState.playerName || gameConfig.defaultPlayerName;
    return text.replace(/{playerName}/g, name);
}

async function showNextMessage() {
    if (messageQueue.length === 0) return;
    const msg = messageQueue.shift();
    const overlay = document.getElementById('message-overlay');
    const content = document.getElementById('message-content');
    content.textContent = interpolateText(msg);
    overlay.classList.remove('hidden');
    return new Promise(resolve => {
        document.getElementById('message-close').onclick = () => {
            overlay.classList.add('hidden');
            resolve();
            showNextMessage();
        };
    });
}

function evaluateConditions(conditions, customState = null) {
    const state = customState || gameState;
    if (!conditions || conditions.length === 0) return true;
    return conditions.every(cond => {
        switch(cond.type) {
            case "ITEM_IN": return state.inventory.includes(cond.value);
            case "ITEM_NOT_IN": return !state.inventory.includes(cond.value);
            case "REL_GT": return (state.relationships[cond.who] || 0) >= parseInt(cond.value);
            case "REL_LT": return (state.relationships[cond.who] || 0) < parseInt(cond.value);
            case "FLAG_SET": return !!state.flags[cond.value];
            case "FLAG_NOT_SET": return !state.flags[cond.value];
            default: return true;
        }
    });
}

async function executeActions(actions) {
    if (!actions) return;
    for (const act of actions) {
        switch(act.type) {
            case "ADD_ITEM": 
                if (!gameState.inventory.includes(act.value)) gameState.inventory.push(act.value);
                break;
            case "REM_ITEM": 
                gameState.inventory = gameState.inventory.filter(i => i !== act.value);
                break;
            case "CHANGE_REL":
                if (!act.who) break;
                const oldValue = gameState.relationships[act.who] || 0;
                gameState.relationships[act.who] = oldValue + parseInt(act.value || 0);
                checkTriggers(act.who);
                break;
            case "SET_FLAG":
                gameState.flags[act.value] = true;
                break;
            case "SHOW_MSG":
                messageQueue.push(act.value);
                await showNextMessage();
                break;
            case "ADD_CHAR":
                if (!gameState.activeCharacters.includes(act.value)) gameState.activeCharacters.push(act.value);
                break;
            case "REM_CHAR":
                gameState.activeCharacters = gameState.activeCharacters.filter(c => c !== act.value);
                break;
            case "GOTO":
                renderScene(act.value);
                return true;
        }
    }
    updateUI();
    saveToLocalStorage();
    return false;
}

function checkTriggers(charId) {
    const char = masterCharacters[charId];
    if (!char || !char.triggers) return;
    const val = gameState.relationships[charId] || 0;
    char.triggers.forEach(trig => {
        if ((trig.type === "REL_GT" && val >= parseInt(trig.value)) || (trig.type === "REL_LT" && val < parseInt(trig.value))) {
            executeActions(trig.actions);
        }
    });
}

function setTypingState(active) {
    const skipBtn = document.getElementById('skip-typing');
    if (!skipBtn) return;
    if (active) {
        skipBtn.classList.remove('hidden');
    } else {
        skipBtn.classList.add('hidden');
    }
}

function startTypewriter(text) {
    const sceneEl = document.getElementById('scene-text');
    if (!sceneEl) return;
    const fullText = interpolateText(text);
    typingText = fullText;
    let index = 0;
    sceneEl.textContent = "";
    clearInterval(typingInterval);
    isTyping = true;
    setTypingState(true);
    typingInterval = setInterval(() => {
        index += 1;
        sceneEl.textContent = fullText.slice(0, index);
        if (index >= fullText.length) {
            clearInterval(typingInterval);
            isTyping = false;
            setTypingState(false);
        }
    }, 25);
}

function skipTypewriter() {
    if (!isTyping) return;
    const sceneEl = document.getElementById('scene-text');
    clearInterval(typingInterval);
    isTyping = false;
    if (sceneEl) sceneEl.textContent = typingText;
    setTypingState(false);
}

/** 
 * РЕНДЕРИНГ И ИНТЕРФЕЙС
 */
function renderScene(sceneId) {
    const scene = scenes[sceneId] || Object.values(scenes)[0];
    gameState.currentSceneId = scene.id;
    startTypewriter(scene.text);
    const container = document.getElementById('choices-container');
    if (container) {
        container.innerHTML = '';
        scene.choices.forEach((choice, index) => {
            if (choice.isActive === false) return;
            const btn = document.createElement('button');
            btn.className = 'choice-btn';
            const hasConditions = (choice.ruleChains || []).some(chain => (chain.conditions || []).length > 0);
            btn.innerHTML = `<span class="choice-number">${index+1}</span><span class="font-medium flex-grow">${choice.text}</span>${hasConditions ? '<span class="choice-meta">условие</span>' : ''}`;
            btn.onclick = async () => {
                skipTypewriter();
                const chains = choice.ruleChains || [];
                let found = false;
                for (const chain of chains) {
                    if (evaluateConditions(chain.conditions)) {
                        const didJump = await executeActions(chain.actions);
                        if (!didJump && choice.nextSceneId) renderScene(choice.nextSceneId);
                        found = true;
                        break;
                    }
                }
                if (!found && choice.nextSceneId) renderScene(choice.nextSceneId);
            };
            container.appendChild(btn);
        });
    }
    updateUI();
}

function updateUI() {
    const inv = document.getElementById('inventory-list');
    if (inv) {
        inv.innerHTML = gameState.inventory.map(id => {
            const item = masterItems[id] || { name: id };
            return `<li class="flex items-center text-sm font-bold text-gray-700 bg-gray-50 p-3 rounded-xl border border-gray-100 shadow-sm" title="${item.desc || ''}">📦 ${item.name}</li>`;
        }).join('') || '<li class="text-gray-400 italic text-sm text-center py-4 opacity-50">Пусто</li>';
    }
    const rels = document.getElementById('relationships-list');
    if (rels) {
        rels.innerHTML = gameState.activeCharacters.map(id => {
            const char = masterCharacters[id] || { name: id };
            const val = gameState.relationships[id] || 0;
            const color = val >= 70 ? (char.colorGood || '#10b981') : val <= 30 ? (char.colorBad || '#ef4444') : (char.colorNeutral || '#3b82f6');
            return `<div class="bg-white p-4 rounded-2xl border border-gray-100 shadow-sm flex items-center gap-4">
                        <img src="${char.avatar || ''}" class="w-10 h-10 rounded-full bg-gray-100 flex-shrink-0">
                        <div class="flex-grow">
                            <div class="flex justify-between text-xs mb-1 font-black uppercase tracking-widest"><span>${char.name}</span><span class="text-gray-400">${val}%</span></div>
                            <div class="w-full bg-gray-100 rounded-full h-2 overflow-hidden shadow-inner"><div class="h-full transition-all duration-1000 ease-out" style="width:${Math.min(100, Math.max(0, val))}%; background-color: ${color}"></div></div>
                        </div>
                    </div>`;
        }).join('');
    }
    applyUIStyles();
}

/** 
 * МОДУЛЬ РЕДАКТОРА
 */
window.toggleEditor = () => {
    document.getElementById('editor-overlay').classList.toggle('hidden');
    renderEditor();
};

function renderEditor() {
    renderLeftNav();
    renderCenterContent();
    renderRightDB();
}

window.setEditorTab = (tab) => {
    editorTab = tab;
    document.querySelectorAll('nav button').forEach(b => b.classList.remove('editor-tab-active'));
    document.getElementById(`tab-btn-${tab}`)?.classList.add('editor-tab-active');
    renderEditor();
};

function renderLeftNav() {
    const list = document.getElementById('ed-scene-list');
    list.innerHTML = Object.values(scenes).map(s => `
        <button onclick="window.editScene('${s.id}')" class="w-full text-left px-4 py-3 rounded-xl text-[11px] font-bold mb-1 shadow-sm transition-all ${editingSceneId === s.id ? 'bg-indigo-600 text-white translate-x-1' : 'text-gray-400 hover:bg-white/5 hover:text-white'}">
            📍 ${s.name || s.id}
        </button>
    `).join('');
}

window.editScene = (id) => { editingSceneId = id; renderEditor(); };

function renderCenterContent() {
    const area = document.getElementById('editor-content-area');
    const s = scenes[editingSceneId];
    if (!s) return;
    
    if (editorTab === 'manual') { renderManual(area); return; }
    if (editorTab === 'appearance') { renderAppearanceEditor(area); return; }
    if (editorTab === 'settings') { renderSettingsEditor(area); return; }

    area.innerHTML = `
        <div class="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-300">
            <div class="flex justify-between items-end gap-6">
                <div class="flex-grow"><label class="text-[10px] text-gray-500 uppercase font-black tracking-widest mb-2 block">Название главы</label>
                <input type="text" value="${s.name || ''}" onchange="window.updateSceneField('name', this.value)" title="Отображаемое имя сцены" class="w-full bg-slate-800 border border-white/10 p-4 rounded-2xl text-white shadow-inner focus:ring-2 ring-indigo-500 outline-none"></div>
                <button onclick="window.toggleTestingMode()" class="px-6 py-4 rounded-2xl font-black text-[10px] uppercase tracking-widest transition-all ${isTestingMode ? 'bg-green-600 text-white shadow-lg shadow-green-600/20' : 'bg-slate-700 text-gray-400 hover:text-white'}">
                    ${isTestingMode ? '⏸ Тестирование: ВКЛ' : '🧪 Тестировать цепочки'}
                </button>
            </div>

            ${isTestingMode ? renderTestingPanel(s) : ''}

            <div><label class="text-[10px] text-gray-500 uppercase font-black tracking-widest mb-2 block">Текст истории</label>
            <textarea onchange="window.updateSceneField('text', this.value)" class="w-full h-40 bg-slate-800 border border-white/10 p-5 rounded-2xl text-base text-white shadow-inner focus:ring-2 ring-indigo-500 outline-none font-serif leading-relaxed">${s.text || ''}</textarea></div>
            
            <div class="flex justify-between items-center pt-4 border-t border-white/5"><h3 class="text-sm font-black uppercase text-indigo-400 tracking-widest">Действия игрока</h3>
            <button onclick="window.addChoice()" class="text-xs text-white bg-indigo-600 px-6 py-3 rounded-xl hover:bg-indigo-500 transition-all shadow-xl shadow-indigo-500/30 font-black uppercase">＋ Добавить выбор</button></div>
            <div class="grid grid-cols-1 gap-8" id="choices-list">${s.choices.map((c, i) => renderChoiceCard(c, i)).join('')}</div>
        </div>
    `;
}

function renderTestingPanel(scene) {
    return `
        <div class="p-6 bg-green-900/10 border border-green-500/30 rounded-3xl space-y-4">
            <h4 class="text-[10px] font-black uppercase text-green-500 tracking-widest">Песочница Отладки</h4>
            <div class="grid grid-cols-3 gap-4">
                <div class="space-y-2">
                    <p class="text-[9px] text-gray-500 uppercase font-bold">Флаги</p>
                    <div class="flex flex-wrap gap-2">
                        ${Object.keys(masterFlags).map(fId => `
                            <button onclick="window.toggleDebugFlag('${fId}')" class="px-3 py-1 rounded-full text-[9px] font-black border transition-all ${gameState.flags[fId] ? 'bg-green-600 border-green-500 text-white' : 'bg-transparent border-white/10 text-gray-500'}">
                                ${masterFlags[fId].name}
                            </button>
                        `).join('')}
                    </div>
                </div>
                <div class="space-y-2">
                    <p class="text-[9px] text-gray-500 uppercase font-bold">Инвентарь</p>
                    <div class="flex flex-wrap gap-2">
                        ${Object.keys(masterItems).map(iId => `
                            <button onclick="window.toggleDebugItem('${iId}')" class="px-3 py-1 rounded-full text-[9px] font-black border transition-all ${gameState.inventory.includes(iId) ? 'bg-indigo-600 border-indigo-500 text-white' : 'bg-transparent border-white/10 text-gray-500'}">
                                ${masterItems[iId].name}
                            </button>
                        `).join('')}
                    </div>
                </div>
                <div class="space-y-2">
                    <p class="text-[9px] text-gray-500 uppercase font-bold">Отношения</p>
                    ${Object.keys(masterCharacters).map(cId => `
                        <div class="flex items-center gap-2">
                            <span class="text-[8px] text-gray-400 w-12 truncate">${masterCharacters[cId].name}</span>
                            <input type="range" min="0" max="100" value="${gameState.relationships[cId] || 0}" oninput="window.updateDebugRel('${cId}', this.value)" class="flex-grow accent-green-500 h-1">
                            <span class="text-[8px] text-white w-6">${gameState.relationships[cId] || 0}</span>
                        </div>
                    `).join('')}
                </div>
            </div>
        </div>
    `;
}

function renderChoiceCard(c, idx) {
    return `
        <div class="p-8 bg-slate-900/60 rounded-3xl border border-white/10 relative shadow-2xl transition-all hover:border-indigo-500/30">
            <div class="flex justify-between items-start mb-6">
                <input type="text" value="${c.text}" onchange="window.updateChoiceField(${idx}, 'text', this.value)" class="bg-transparent border-b-2 border-white/10 text-xl font-black text-white focus:border-indigo-500 outline-none w-[400px] transition-all">
                <button onclick="window.removeChoice(${idx})" class="text-red-500 p-2 hover:bg-red-500/10 rounded-full">🗑</button>
            </div>
            <div class="space-y-4">
                <div class="flex justify-between items-center"><span class="text-[10px] font-black text-indigo-400 uppercase tracking-widest">Логические ветки</span><button onclick="window.addRuleChain(${idx})" class="text-[10px] font-black bg-indigo-600/20 text-indigo-400 px-4 py-2 rounded-full border border-indigo-500/20 hover:bg-indigo-600 hover:text-white transition-all">＋ Новая ветка</button></div>
                <div class="space-y-6">${(c.ruleChains || []).map((chain, cIdx) => renderRuleChainBlock(idx, cIdx, chain)).join('')}</div>
            </div>
        </div>
    `;
}

function renderRuleChainBlock(choiceIdx, cIdx, chain) {
    const isMet = evaluateConditions(chain.conditions);
    return `
        <div class="rounded-2xl border border-white/10 bg-slate-800/80 overflow-hidden shadow-xl border-l-8 ${isMet ? 'border-l-green-500' : 'border-l-slate-700'}">
            <div class="flex justify-between items-center p-3 bg-white/5 border-b border-white/5">
                <input type="text" value="${chain.name || ''}" onchange="window.updateChainField(${choiceIdx}, ${cIdx}, 'name', this.value)" class="bg-transparent text-xs font-black text-indigo-300 border-none p-0 w-48 outline-none" placeholder="Назови ветку...">
                <button onclick="window.removeChain(${choiceIdx}, ${cIdx})" class="text-red-500 hover:text-red-300 text-[10px] font-bold">УДАЛИТЬ</button>
            </div>
            <div class="p-6 grid grid-cols-2 gap-8 bg-slate-900/30">
                <div><div class="flex justify-between mb-2 font-black text-[9px] uppercase text-gray-500">ЕСЛИ <button onclick="window.addLogic(${choiceIdx}, ${cIdx}, 'conditions')" class="text-indigo-400">＋</button></div>
                <div class="space-y-3">${chain.conditions.map((l, li) => renderLogicRow(choiceIdx, li, 'conditions', l, cIdx)).join('')}</div></div>
                <div><div class="flex justify-between mb-2 font-black text-[9px] uppercase text-gray-500">ТО <button onclick="window.addLogic(${choiceIdx}, ${cIdx}, 'actions')" class="text-indigo-400">＋</button></div>
                <div class="space-y-3">${chain.actions.map((l, li) => renderLogicRow(choiceIdx, li, 'actions', l, cIdx)).join('')}</div></div>
            </div>
        </div>
    `;
}

function renderLogicRow(choiceIdx, logicIdx, type, item, chainIdx) {
    const isCond = type === 'conditions';
    const changeFn = (field, val) => `window.updateLogic(${choiceIdx}, ${logicIdx}, '${type}', '${field}', this.value, ${chainIdx})`;
    const logicType = item.type;
    
    return `
        <div class="flex flex-col gap-2 bg-slate-800 p-3 rounded-2xl border border-white/20 hover:bg-slate-700 transition-colors">
            <div class="flex gap-2 items-center">
                <select onchange="${changeFn('type')}" class="bg-indigo-600 border-none p-2 rounded-xl text-white text-[9px] font-black uppercase cursor-pointer">
                    ${isCond ? `
                        <option value="ITEM_IN" ${logicType==='ITEM_IN'?'selected':''}>Инвентарь ЕСТЬ</option>
                        <option value="ITEM_NOT_IN" ${logicType==='ITEM_NOT_IN'?'selected':''}>Инвентарь НЕТ</option>
                        <option value="REL_GT" ${logicType==='REL_GT'?'selected':''}>Отношения ></option>
                        <option value="REL_LT" ${logicType==='REL_LT'?'selected':''}>Отношения <</option>
                        <option value="FLAG_SET" ${logicType==='FLAG_SET'?'selected':''}>Флаг +</option>
                        <option value="FLAG_NOT_SET" ${logicType==='FLAG_NOT_SET'?'selected':''}>Флаг -</option>
                    ` : `
                        <option value="SHOW_MSG" ${logicType==='SHOW_MSG'?'selected':''}>Сообщение</option>
                        <option value="ADD_ITEM" ${logicType==='ADD_ITEM'?'selected':''}>Дать Вещь</option>
                        <option value="REM_ITEM" ${logicType==='REM_ITEM'?'selected':''}>Забрать Вещь</option>
                        <option value="CHANGE_REL" ${logicType==='CHANGE_REL'?'selected':''}>Дружба +/-</option>
                        <option value="SET_FLAG" ${logicType==='SET_FLAG'?'selected':''}>Вкл. Флаг</option>
                        <option value="GOTO" ${logicType==='GOTO'?'selected':''}>Сцена GOTO</option>
                    `}
                </select>
                ${renderLogicValue(choiceIdx, logicIdx, type, item, chainIdx)}
                <button onclick="window.removeLogic(${choiceIdx}, ${logicIdx}, '${type}', ${chainIdx})" class="ml-auto text-red-500 font-black p-1">✕</button>
            </div>
            ${logicType === 'SHOW_MSG' ? `<div class="p-3 bg-white/5 rounded-xl text-[10px] italic border-l-2 border-indigo-500 text-gray-400 mt-2">Предпросмотр: ${interpolateText(item.value)}</div>` : ''}
        </div>
    `;
}

function renderLogicValue(cIdx, lIdx, type, item, chainIdx) {
    const changeFn = (field, val) => `window.updateLogic(${cIdx}, ${lIdx}, '${type}', '${field}', this.value, ${chainIdx})`;
    const logicType = item.type;
    const isChar = logicType.includes('REL') || logicType.includes('CHAR');
    
    if (isChar) {
        const charId = item.who || Object.keys(masterCharacters)[0];
        const char = masterCharacters[charId] || { name: '?' };
        return `
            <div class="flex-grow flex items-center gap-2">
                <button onclick="window.openCharPicker(${cIdx}, ${lIdx}, '${type}', ${chainIdx})" title="Выбрать персонажа" class="flex items-center gap-2 bg-slate-900 border border-indigo-500/30 p-1.5 rounded-xl hover:bg-slate-800 transition-all flex-grow">
                    <img src="${char.avatar || ''}" class="w-6 h-6 rounded-lg bg-gray-800">
                    <span class="text-[9px] font-black text-indigo-300 uppercase truncate">${char.name}</span>
                </button>
                <input type="number" value="${item.value||0}" onchange="${changeFn('value')}" class="w-12 bg-slate-900 text-white p-2 rounded-xl text-[10px] font-black text-center border border-white/5">
            </div>
        `;
    }
    
    const selectStyle = "bg-slate-900 text-indigo-300 border border-indigo-500/30 p-2 rounded-xl font-bold text-[10px] flex-grow cursor-pointer shadow-inner";
    const inputStyle = "bg-slate-900 text-white border border-white/10 p-2 rounded-xl text-[10px] shadow-inner font-bold flex-grow";

    if (logicType.includes('ITEM')) return `<select onchange="${changeFn('value')}" class="${selectStyle}">${Object.entries(masterItems).map(([id, it]) => `<option value="${id}" ${item.value===id?'selected':''}>${it.name}</option>`).join('')}</select>`;
    if (logicType.includes('FLAG')) return `<select onchange="${changeFn('value')}" class="${selectStyle}">${Object.entries(masterFlags).map(([id, fl]) => `<option value="${id}" ${item.value===id?'selected':''}>${fl.name}</option>`).join('')}</select>`;
    if (logicType === 'SHOW_MSG') return `<input type="text" value="${item.value||''}" onchange="${changeFn('value')}" class="${inputStyle}" placeholder="Текст сообщения...">`;
    if (logicType === 'GOTO') return `<select onchange="${changeFn('value')}" class="${selectStyle}">${Object.values(scenes).map(s => `<option value="${s.id}" ${item.value===s.id?'selected':''}>${s.name || s.id}</option>`).join('')}</select>`;
    return '';
}

window.openCharPicker = (cIdx, lIdx, type, chainIdx) => {
    const picker = document.createElement('div');
    picker.className = "fixed inset-0 z-[500] bg-black/80 backdrop-blur-sm flex items-center justify-center p-6";
    picker.innerHTML = `
        <div class="bg-[#1a1d23] border border-white/10 rounded-[2.5rem] p-8 max-w-lg w-full shadow-2xl animate-in zoom-in-95 duration-200">
            <h3 class="text-xl font-black text-white uppercase tracking-widest mb-6">Выберите персонажа</h3>
            <div class="grid grid-cols-2 gap-4 max-h-[400px] overflow-y-auto pr-2">
                ${Object.entries(masterCharacters).map(([id, char]) => `
                    <button onclick="window.selectCharFromPicker('${id}', ${cIdx}, ${lIdx}, '${type}', ${chainIdx})" class="flex items-center gap-4 p-4 bg-white/5 rounded-2xl border border-white/5 hover:bg-indigo-600 hover:border-indigo-400 transition-all group">
                        <img src="${char.avatar || ''}" class="w-12 h-12 rounded-xl group-hover:scale-110 transition-transform bg-gray-800">
                        <div class="text-left"><p class="text-[10px] font-black uppercase text-gray-500 group-hover:text-indigo-200">${id}</p><p class="text-sm font-bold text-white">${char.name}</p></div>
                    </button>
                `).join('')}
            </div>
            <button onclick="this.closest('.fixed').remove()" class="w-full mt-8 py-4 text-gray-400 font-black uppercase text-xs hover:text-white transition-colors">Отмена</button>
        </div>
    `;
    document.body.appendChild(picker);
};

window.selectCharFromPicker = (id, cIdx, lIdx, type, chainIdx) => {
    window.updateLogic(cIdx, lIdx, type, 'who', id, chainIdx);
    const picker = document.querySelector('.fixed.z-\\[500\\]');
    if (picker) picker.remove();
};

function renderRightDB() {
    const area = document.getElementById('db-content-area');
    const table = editorTab === 'items' ? masterItems : editorTab === 'characters' ? masterCharacters : editorTab === 'flags' ? masterFlags : null;
    if(!table) { area.innerHTML = ""; return; }
    
    const query = dbSearchQuery.toLowerCase();
    const filtered = Object.entries(table).filter(([id, data]) => id.toLowerCase().includes(query) || (data.name || "").toLowerCase().includes(query));

    area.innerHTML = `
        <div class="mb-6"><input type="text" value="${dbSearchQuery}" oninput="window.setDbSearch(this.value)" placeholder="Поиск по ID или имени..." class="w-full bg-slate-800 border border-white/10 p-3 rounded-xl text-xs text-white focus:ring-1 ring-indigo-500 outline-none"></div>
        <h4 class="text-[10px] font-black uppercase text-gray-600 mb-6 tracking-widest">${editorTab === 'items' ? 'ПРЕДМЕТЫ' : editorTab === 'characters' ? 'ПЕРСОНАЖИ' : 'ФЛАГИ'}</h4>
        <div class="space-y-4">
            ${filtered.map(([id, data]) => {
                const isChar = editorTab === 'characters';
                const isItem = editorTab === 'items';
                const isExp = expandedDbIds.has(id);
                return `
                <div class="p-4 bg-slate-800/40 rounded-2xl border border-white/5 shadow-lg transition-all hover:bg-slate-800/60">
                    <div class="flex justify-between items-center mb-2 cursor-pointer" onclick="window.toggleDbExpand('${id}')">
                        <div class="flex items-center gap-3">
                            ${isChar ? `<img src="${data.avatar || ''}" class="w-8 h-8 rounded-lg bg-gray-900">` : ''}
                            <div><p class="text-[8px] font-mono text-indigo-400 uppercase opacity-60">${id}</p><p class="text-xs font-bold text-white">${data.name}</p></div>
                        </div>
                        <span class="text-gray-500 text-[10px] transition-transform ${isExp ? 'rotate-180' : ''}">▼</span>
                    </div>
                    
                    <div class="${isExp ? 'block animate-in slide-in-from-top-2 duration-200' : 'hidden'} mt-4 pt-4 border-t border-white/5 space-y-3">
                        <div><label class="text-[8px] uppercase text-gray-500 font-black">Название</label><input type="text" value="${data.name}" onchange="window.updateDB('${editorTab}', '${id}', 'name', this.value)" class="w-full bg-slate-900 p-2 rounded-xl text-white text-[10px] font-bold"></div>
                        ${isItem ? `<div><label class="text-[8px] uppercase text-gray-500 font-black">Описание</label><textarea onchange="window.updateDB('items', '${id}', 'desc', this.value)" class="w-full bg-slate-900 p-2 rounded-xl text-white text-[9px] h-16">${data.desc || ''}</textarea></div>` : ''}
                        ${isChar ? renderCharSettings(id, data) : ''}
                        <button onclick="window.removeDB('${editorTab}', '${id}')" class="text-red-500 text-[9px] font-bold uppercase tracking-widest hover:text-red-400">Удалить</button>
                    </div>
                </div>`;
            }).join('')}
            <button onclick="window.addDB('${editorTab}')" class="w-full py-3 bg-indigo-600/10 text-indigo-400 font-black text-[10px] rounded-xl border border-dashed border-indigo-500/30 hover:bg-indigo-600 hover:text-white transition-all uppercase tracking-widest">＋ Добавить</button>
        </div>`;
}

function renderCharSettings(id, data) {
    return `
        <div class="space-y-3">
            <div>
                <label class="text-[8px] uppercase text-gray-500 font-black mb-1 block">Аватар</label>
                <div class="flex gap-2">
                    <img src="${data.avatar || ''}" class="w-12 h-12 rounded-xl bg-gray-900 flex-shrink-0 object-cover border border-white/10">
                    <div class="flex flex-col gap-1 flex-grow">
                        <input type="text" value="${data.avatar || ''}" onchange="window.updateDB('characters', '${id}', 'avatar', this.value)" placeholder="URL картинки..." class="w-full bg-slate-900 p-1.5 rounded-lg text-white text-[8px]">
                        <label class="cursor-pointer bg-indigo-600/20 text-indigo-400 text-[8px] font-black p-1.5 rounded-lg text-center hover:bg-indigo-600 hover:text-white transition-all">
                            ЗАГРУЗИТЬ С ПК
                            <input type="file" accept="image/*" class="hidden" onchange="window.handleAvatarUpload('${id}', this)">
                        </label>
                    </div>
                </div>
            </div>
            <div class="grid grid-cols-3 gap-2">
                <div><label class="text-[7px] uppercase font-bold text-green-500">Гуд</label><input type="color" value="${data.colorGood || '#10b981'}" onchange="window.updateDB('characters', '${id}', 'colorGood', this.value)" class="w-full h-6 bg-transparent border-none"></div>
                <div><label class="text-[7px] uppercase font-bold text-blue-500">Нейтр</label><input type="color" value="${data.colorNeutral || '#3b82f6'}" onchange="window.updateDB('characters', '${id}', 'colorNeutral', this.value)" class="w-full h-6 bg-transparent border-none"></div>
                <div><label class="text-[7px] uppercase font-bold text-red-500">Бэд</label><input type="color" value="${data.colorBad || '#ef4444'}" onchange="window.updateDB('characters', '${id}', 'colorBad', this.value)" class="w-full h-6 bg-transparent border-none"></div>
            </div>
            <div class="flex justify-between items-center"><span class="text-[9px] uppercase font-black text-indigo-400">Авто-триггеры</span><button onclick="window.addTrigger('${id}')" class="text-indigo-400 font-bold">＋</button></div>
            <div class="space-y-2">${(data.triggers || []).map((t, ti) => `
                <div class="bg-black/30 p-2 rounded-xl border border-white/5">
                    <div class="flex justify-between items-center gap-1 mb-2">
                        <select onchange="window.updateTrigger('${id}', ${ti}, 'type', this.value)" class="bg-indigo-900 text-[8px] p-1 rounded-lg text-white font-bold flex-grow"><option value="REL_GT" ${t.type==='REL_GT'?'selected':''}>Отношения ></option><option value="REL_LT" ${t.type==='REL_LT'?'selected':''}>Отношения <</option></select>
                        <input type="number" value="${t.value}" onchange="window.updateTrigger('${id}', ${ti}, 'value', this.value)" class="w-10 bg-indigo-900 text-[8px] p-1 rounded-lg text-white text-center">
                        <button onclick="window.removeTrigger('${id}', ${ti})" class="text-red-500">✕</button>
                    </div>
                    <div class="space-y-1">${(t.actions || []).map((ta, tai) => renderTriggerActionRow(id, ti, tai, ta)).join('')}<button onclick="window.addTriggerAction('${id}', ${ti})" class="w-full py-1 text-[7px] font-black uppercase text-indigo-300">＋ Действие</button></div>
                </div>`).join('')}</div>
        </div>
    `;
}

window.handleAvatarUpload = (id, input) => {
    const file = input.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (e) => {
        const base64 = e.target.result;
        window.updateDB('characters', id, 'avatar', base64);
    };
    reader.readAsDataURL(file);
};

function renderManual(area) {
    area.innerHTML = `
        <div class="space-y-12 max-w-4xl text-gray-300 leading-loose animate-in fade-in duration-700">
            <h1 class="text-4xl font-black text-white uppercase tracking-tighter border-b-4 border-indigo-600 pb-6 mb-10">Руководство Творца Escanor</h1>
            
            <section class="space-y-6">
                <h2 class="text-2xl font-black text-white flex items-center gap-4"><span class="w-10 h-10 bg-indigo-600 rounded-lg flex items-center justify-center text-sm">1</span> Сохранение проекта</h2>
                <div class="p-8 bg-white/5 border border-white/10 rounded-3xl space-y-4 shadow-2xl">
                    <p>Браузер сохраняет изменения временно (в LocalStorage). Чтобы не потерять прогресс:</p>
                    <ol class="list-decimal ml-6 space-y-4">
                        <li><b class="text-white">Кнопка Сохранить:</b> Используйте её часто, чтобы зафиксировать текущий прогресс в памяти браузера.</li>
                        <li><b class="text-white">Экспорт:</b> Нажмите <span class="bg-indigo-600 px-3 py-1 rounded text-white text-[10px] font-black uppercase">Экспортировать игру</span>.</li>
                        <li>Вы получите файл <code class="text-indigo-400 font-mono">game.js</code>. Положите его в папку проекта, заменив старый файл. Это «настоящее» сохранение на диске.</li>
                    </ol>
                </div>
            </section>

            <section class="space-y-6">
                <h2 class="text-2xl font-black text-white flex items-center gap-4"><span class="w-10 h-10 bg-indigo-600 rounded-lg flex items-center justify-center text-sm">2</span> Создание EXE и Приложений</h2>
                <div class="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div class="p-6 bg-white/5 border border-white/10 rounded-3xl">
                        <h4 class="font-black text-white mb-4 uppercase tracking-widest text-sm underline underline-offset-4">EXE для Windows</h4>
                        <p class="text-sm opacity-80 leading-relaxed italic">Используйте инструмент <b class="text-indigo-400">NW.js</b> или <b class="text-indigo-400">Web2Exe</b>. Просто укажите папку с вашим index.html, и программа создаст исполняемый файл для ПК.</p>
                    </div>
                    <div class="p-6 bg-white/5 border border-white/10 rounded-3xl">
                        <h4 class="font-black text-white mb-4 uppercase tracking-widest text-sm underline underline-offset-4">Мобильные (APK/iOS)</h4>
                        <p class="text-sm opacity-80 leading-relaxed italic">Используйте <b class="text-indigo-400">Apache Cordova</b> или сервис <b class="text-indigo-400">Website 2 APK Builder</b>. Они превратят ваш веб-проект в полноценное мобильное приложение.</p>
                    </div>
                </div>
            </section>

            <section class="space-y-6">
                <h2 class="text-2xl font-black text-white flex items-center gap-4"><span class="w-10 h-10 bg-indigo-600 rounded-lg flex items-center justify-center text-sm">3</span> Отключение Редактора</h2>
                <div class="p-8 bg-indigo-900/20 border border-indigo-500/30 rounded-3xl space-y-4 shadow-2xl">
                    <p>Для финального релиза игры:</p>
                    <ol class="list-decimal ml-6 space-y-3">
                        <li>Перейдите во вкладку <b class="text-white">ПРОЕКТ</b>.</li>
                        <li>Измените <b class="text-indigo-400">Режим разработчика</b> на «ВЫКЛЮЧЕН».</li>
                        <li>После этого экспортируйте игру. Игрок не увидит кнопок Мастерской и не сможет войти в редактор по горячим клавишам.</li>
                    </ol>
                </div>
            </section>
        </div>
    `;
}

function renderSettingsEditor(area) {
    area.innerHTML = `
        <div class="space-y-10 max-w-2xl animate-in fade-in duration-500">
            <h2 class="text-3xl font-black text-white uppercase tracking-tighter">Настройки Проекта</h2>
            <div class="space-y-6">
                <div><label class="text-[10px] text-gray-500 uppercase font-black tracking-widest mb-2 block">Название игры</label>
                <input type="text" value="${gameConfig.title}" onchange="window.updateConfig('title', this.value)" class="w-full bg-slate-800 border border-white/10 p-4 rounded-2xl text-white shadow-inner focus:ring-2 ring-indigo-500 outline-none"></div>
                <div><label class="text-[10px] text-gray-500 uppercase font-black tracking-widest mb-2 block">Режим разработчика</label>
                <select onchange="window.updateConfig('devMode', this.value === 'true')" class="w-full bg-slate-800 border border-white/10 p-4 rounded-2xl text-white focus:ring-2 ring-indigo-500 outline-none cursor-pointer">
                    <option value="true" ${gameConfig.devMode?'selected':''}>ВКЛЮЧЕН (Виден редактор)</option>
                    <option value="false" ${!gameConfig.devMode?'selected':''}>ВЫКЛЮЧЕН (Для игроков)</option>
                </select></div>
            </div>
        </div>
    `;
}

function renderAppearanceEditor(area) {
    const ui = gameConfig.ui || {};
    area.innerHTML = `
        <div class="space-y-10 max-w-4xl animate-in fade-in duration-500">
            <h2 class="text-3xl font-black text-white uppercase tracking-tighter">Дизайн Интерфейса</h2>
            <div class="grid grid-cols-2 gap-12">
                <div class="space-y-8">
                    <h3 class="text-xs font-black text-indigo-400 uppercase tracking-widest border-b border-white/5 pb-2">Стиль Повествования</h3>
                    <div class="space-y-6">
                        <div><label class="block text-[10px] text-gray-500 mb-2 uppercase font-black">Размер шрифта в игре (${ui.gameFontSize}px)</label>
                        <input type="range" min="14" max="36" value="${ui.gameFontSize}" onchange="window.updateUIConfig('gameFontSize', this.value)" class="w-full accent-indigo-500"></div>
                        <div class="grid grid-cols-2 gap-4">
                            <div><label class="block text-[10px] text-gray-500 mb-1 uppercase font-black">Фон окна</label>
                            <input type="color" value="${ui.gameViewBg}" onchange="window.updateUIConfig('gameViewBg', this.value)" class="w-full h-12 bg-transparent border-none cursor-pointer"></div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    `;
}

/** 
 * ОБРАБОТЧИКИ 
 */
window.toggleDbExpand = (id) => { if (expandedDbIds.has(id)) expandedDbIds.delete(id); else expandedDbIds.add(id); renderRightDB(); };
window.setDbSearch = (v) => { dbSearchQuery = v; renderRightDB(); };
window.toggleTestingMode = () => { isTestingMode = !isTestingMode; renderEditor(); };
window.toggleDebugFlag = (id) => { gameState.flags[id] = !gameState.flags[id]; renderEditor(); renderScene(gameState.currentSceneId); };
window.toggleDebugItem = (id) => { if (gameState.inventory.includes(id)) gameState.inventory = gameState.inventory.filter(i => i !== id); else gameState.inventory.push(id); renderEditor(); renderScene(gameState.currentSceneId); };
window.updateDebugRel = (id, v) => { gameState.relationships[id] = parseInt(v); renderEditor(); updateUI(); };

window.updateConfig = (f, v) => { gameConfig[f] = v; updateUI(); };
window.updateUIConfig = (f, v) => { gameConfig.ui[f] = v; updateUI(); };
window.resetUI = () => { gameConfig.ui = JSON.parse(JSON.stringify(INITIAL_STATE.ui || { gameBackground: "#f8fafc", gameTextColor: "#0f172a", gameViewBg: "#ffffff", gameFontFamily: "serif", gameFontSize: "20", editorSidebarBg: "#0f1115", editorMainBg: "#161b22", editorAccentColor: "#6366f1" })); updateUI(); renderEditor(); };
window.updateSceneField = (f, v) => { scenes[editingSceneId][f] = v; renderEditor(); renderScene(gameState.currentSceneId); };
window.updateChoiceField = (idx, f, v) => { scenes[editingSceneId].choices[idx][f] = v; renderEditor(); renderScene(gameState.currentSceneId); };
window.addChoice = () => { scenes[editingSceneId].choices.push({ text: "Новый выбор", isActive: true, ruleChains: [], nextSceneId: "start" }); renderEditor(); };
window.removeChoice = (i) => { scenes[editingSceneId].choices.splice(i, 1); renderEditor(); };
window.addRuleChain = (cI) => { scenes[editingSceneId].choices[cI].ruleChains.push({ name: "Новая ветка", conditions: [], actions: [] }); renderEditor(); };
window.removeChain = (cI, chI) => { scenes[editingSceneId].choices[cI].ruleChains.splice(chI, 1); renderEditor(); };
window.moveChain = (cI, chI, dir) => { const arr = scenes[editingSceneId].choices[cI].ruleChains; const n = chI + dir; if (n >= 0 && n < arr.length) { [arr[chI], arr[n]] = [arr[n], arr[chI]]; renderEditor(); } };
window.updateChainField = (cI, chI, f, v) => { scenes[editingSceneId].choices[cI].ruleChains[chI][f] = v; renderEditor(); };
window.addLogic = (cI, chI, type) => { scenes[editingSceneId].choices[cI].ruleChains[chI][type].push(type==='conditions'?{type:"ITEM_IN",value:Object.keys(masterItems)[0]}:{type:"SHOW_MSG",value:"..."}); renderEditor(); };
window.updateLogic = (cI, lI, type, f, v, chI) => { 
    if (type === 'actions' && f === 'type' && v === 'CHANGE_REL') { scenes[editingSceneId].choices[cI].ruleChains[chI][type][lI].who = Object.keys(masterCharacters)[0]; }
    scenes[editingSceneId].choices[cI].ruleChains[chI][type][lI][f] = v; 
    renderEditor(); 
};
window.removeLogic = (cI, lI, type, chI) => { scenes[editingSceneId].choices[cI].ruleChains[chI][type].splice(lI, 1); renderEditor(); };
window.addTrigger = (charId) => { masterCharacters[charId].triggers = masterCharacters[charId].triggers || []; masterCharacters[charId].triggers.push({ type: "REL_LT", value: 0, actions: [] }); renderEditor(); };
window.removeTrigger = (charId, ti) => { masterCharacters[charId].triggers.splice(ti, 1); renderEditor(); };
window.updateTrigger = (charId, ti, f, v) => { masterCharacters[charId].triggers[ti][f] = v; renderEditor(); };
window.addTriggerAction = (charId, ti) => { masterCharacters[charId].triggers[ti].actions.push({ type: "SHOW_MSG", value: "" }); renderEditor(); };
window.removeTriggerAction = (charId, ti, tai) => { masterCharacters[charId].triggers[ti].actions.splice(tai, 1); renderEditor(); };
window.updateTriggerAction = (charId, ti, tai, f, v) => { masterCharacters[charId].triggers[ti].actions[tai][f] = v; renderEditor(); };
window.updateDB = (tab, id, f, v) => { (tab==='items'?masterItems:tab==='characters'?masterCharacters:masterFlags)[id][f]=v; updateUI(); renderRightDB(); };
window.removeDB = (tab, id) => { if(confirm(`Удалить ${id}? Это может нарушить логику игры!`)) { delete (tab==='items'?masterItems:tab==='characters'?masterCharacters:masterFlags)[id]; renderEditor(); updateUI(); } };
window.addDB = (tab) => { const id = prompt("ID (только латиница):"); if(id) { (tab==='items'?masterItems:tab==='characters'?masterCharacters:masterFlags)[id]={name:"Новая запись"}; if(tab==='items') masterItems[id].desc = ""; renderEditor(); } };
window.addNewScene = () => { const id = prompt("ID Сцены:"); if(id && !scenes[id]) { scenes[id]={id,name:id,text:"...",type:"normal",choices:[]}; editingSceneId=id; renderEditor(); } };

window.exportGameFile = () => {
    const fileContent = `/** ESCANOR EXPORT v3.4.1 **/\nlet gameConfig = ${JSON.stringify(gameConfig, null, 4)};\nlet masterItems = ${JSON.stringify(masterItems, null, 4)};\nlet masterCharacters = ${JSON.stringify(masterCharacters, null, 4)};\nlet masterFlags = ${JSON.stringify(masterFlags, null, 4)};\nlet scenes = ${JSON.stringify(scenes, null, 4)};\nlet gameState = ${JSON.stringify(gameState, null, 4)};\nconst INITIAL_STATE = JSON.parse(JSON.stringify(gameState));\n\n${applyUIStyles.toString()}\n${interpolateText.toString()}\n${showNextMessage.toString()}\n${setTypingState.toString()}\n${startTypewriter.toString()}\n${skipTypewriter.toString()}\n${evaluateConditions.toString()}\n${executeActions.toString()}\n${checkTriggers.toString()}\n${renderScene.toString()}\n${updateUI.toString()}\n${saveToLocalStorage.toString()}\n\ndocument.addEventListener('DOMContentLoaded', () => {\n    document.getElementById('skip-typing')?.addEventListener('click', skipTypewriter);\n    const fontSelect = document.getElementById('font-selector');\n    if (fontSelect) {\n        fontSelect.value = gameConfig.ui.gameFontFamily === 'serif' ? 'serif' : gameConfig.ui.gameFontFamily === 'monospace' ? 'monospace' : 'sans';\n        fontSelect.addEventListener('change', (event) => {\n            const nextFont = event.target.value;\n            gameConfig.ui.gameFontFamily = nextFont === 'serif' ? 'serif' : nextFont === 'monospace' ? 'monospace' : 'sans';\n            applyUIStyles();\n        });\n    }\n    const saved = localStorage.getItem('if_engine_v3');\n    if(saved) gameState = JSON.parse(saved);\n    applyUIStyles();\n    window.showMainMenu();\n});`.trim();
    const b = new Blob([fileContent], { type: 'application/javascript' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = 'game.js'; a.click();
};

function renderTriggerActionRow(charId, ti, tai, ta) {
    const options = [{ val: "SHOW_MSG", label: "СООБЩ" }, { val: "ADD_CHAR", label: "+ ПЕРС" }, { val: "ADD_ITEM", label: "+ ПРЕД" }, { val: "REM_CHAR", label: "- ПЕРС" }, { val: "REM_ITEM", label: "- ПРЕД" }, { val: "SET_FLAG", label: "ФЛАГ" }];
    const changeValFn = `window.updateTriggerAction('${charId}', ${ti}, ${tai}, 'value', this.value)`;
    let valueField = ta.type.includes('CHAR') ? `<select onchange="${changeValFn}" class="bg-slate-900 p-1 rounded-lg text-[8px] font-bold text-white flex-grow">${Object.entries(masterCharacters).map(([cid, c]) => `<option value="${cid}" ${ta.value === cid ? 'selected' : ''}>${c.name}</option>`).join('')}</select>` : ta.type.includes('ITEM') ? `<select onchange="${changeValFn}" class="bg-slate-900 p-1 rounded-lg text-[8px] font-bold text-white flex-grow">${Object.entries(masterItems).map(([iid, i]) => `<option value="${iid}" ${ta.value === iid ? 'selected' : ''}>${i.name}</option>`).join('')}</select>` : ta.type.includes('FLAG') ? `<select onchange="${changeValFn}" class="bg-slate-900 p-1 rounded-lg text-[8px] font-bold text-white flex-grow">${Object.entries(masterFlags).map(([fid, f]) => `<option value="${fid}" ${ta.value === fid ? 'selected' : ''}>${f.name}</option>`).join('')}</select>` : `<input type="text" value="${ta.value || ''}" onchange="${changeValFn}" class="bg-slate-900 p-1 rounded-lg text-[8px] font-bold text-white flex-grow min-w-0">`;
    return `<div class="flex gap-1 text-[8px] items-center bg-slate-700/30 p-1 rounded-xl border border-white/5"><select onchange="window.updateTriggerAction('${charId}', ${ti}, ${tai}, 'type', this.value)" class="bg-indigo-600 p-1 rounded-lg text-white flex-shrink-0">${options.map(o => `<option value="${o.val}" ${ta.type === o.val ? 'selected' : ''}>${o.label}</option>`).join('')}</select>${valueField}<button onclick="window.removeTriggerAction('${charId}', ${ti}, ${tai})" class="text-red-500 font-bold ml-1">✕</button></div>`;
}

function saveToLocalStorage() { localStorage.setItem('if_engine_v3', JSON.stringify(gameState)); }

// Исправлено сочетание Shift+5
window.addEventListener('keydown', (e) => { 
    if (!gameConfig.devMode) return;
    const isFive = e.key === '5' || e.code === 'Digit5' || e.code === 'Numpad5';
    const isSix = e.key === '6' || e.code === 'Digit6' || e.code === 'Numpad6';
    
    if (e.shiftKey && isFive) { e.preventDefault(); window.toggleEditor(); } 
    if (e.shiftKey && isSix) { e.preventDefault(); window.showDebugInfo(); }
});

document.addEventListener('DOMContentLoaded', () => {
    document.getElementById('btn-save').onclick = () => { saveToLocalStorage(); alert('Сохранено!'); };
    document.getElementById('btn-load').onclick = () => { window.continueGame(); alert('Загружено!'); };
    document.getElementById('btn-reset').onclick = () => { window.startNewGame(); };
    document.getElementById('skip-typing')?.addEventListener('click', skipTypewriter);
    const fontSelect = document.getElementById('font-selector');
    if (fontSelect) {
        fontSelect.value = gameConfig.ui.gameFontFamily === 'serif' ? 'serif' : gameConfig.ui.gameFontFamily === 'monospace' ? 'monospace' : 'sans';
        fontSelect.addEventListener('change', (event) => {
            const nextFont = event.target.value;
            gameConfig.ui.gameFontFamily = nextFont === 'serif' ? 'serif' : nextFont === 'monospace' ? 'monospace' : 'sans';
            applyUIStyles();
        });
    }
    const saved = localStorage.getItem('if_engine_v3');
    if (saved) gameState = JSON.parse(saved);
    updateUI();
    window.showMainMenu();
});
