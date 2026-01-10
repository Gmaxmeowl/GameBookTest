
import { Scenes, GameState } from '../types';

/**
 * ИНИЦИАЛЬНОЕ СОСТОЯНИЕ
 * Здесь задаются начальные значения инвентаря, отношений и флагов.
 */
export const INITIAL_STATE: GameState = {
  inventory: [],
  relationships: {
    "Алекс": 50,
    "Охранник": 10
  },
  flags: {
    "knowsSecret": false,
    "hasSpokenToGuard": false
  },
  currentSceneId: "start"
};

/**
 * БАЗА ДАННЫХ СЦЕН
 * Здесь вы пишете весь текст и логику переходов.
 */
export const scenes: Scenes = {
  "start": {
    id: "start",
    // ТЕКСТ СЦЕНЫ ПИШЕТСЯ ЗДЕСЬ
    text: "ТЕКСТ_СЦЕНЫ_С_ID_СТАРТ: Вы стоите перед тяжелой железной дверью. В карманах пусто, а в коридоре пахнет сыростью.",
    choices: [
      {
        text: "Поискать что-нибудь полезное на полу",
        nextSceneId: "find_key",
        action: (state, setState) => {
          setState(prev => ({
            ...prev,
            inventory: [...prev.inventory, "Ржавый ключ"]
          }));
        },
        condition: (state) => !state.inventory.includes("Ржавый ключ")
      },
      {
        text: "Попытаться открыть дверь",
        nextSceneId: "check_door"
      },
      {
        text: "Поговорить с охранником в тени",
        nextSceneId: "talk_guard",
        condition: (state) => !state.flags.hasSpokenToGuard
      }
    ]
  },

  "find_key": {
    id: "find_key",
    // ТЕКСТ СЦЕНЫ ПИШЕТСЯ ЗДЕСЬ
    text: "ТЕКСТ_СЦЕНЫ_С_ID_FIND_KEY: Вы шарите рукой в пыли и находите холодный кусок металла. Теперь у вас есть ключ.",
    choices: [
      {
        text: "Вернуться к двери",
        nextSceneId: "start"
      }
    ]
  },

  "check_door": {
    id: "check_door",
    // ТЕКСТ СЦЕНЫ ПИШЕТСЯ ЗДЕСЬ
    text: "ТЕКСТ_СЦЕНЫ_С_ID_CHECK_DOOR: Вы дергаете ручку, но она не поддается.",
    choices: [
      {
        text: "Использовать ключ",
        nextSceneId: "win",
        condition: (state) => state.inventory.includes("Ржавый ключ")
      },
      {
        text: "Уйти ни с чем",
        nextSceneId: "start"
      }
    ]
  },

  "talk_guard": {
    id: "talk_guard",
    // ТЕКСТ СЦЕНЫ ПИШЕТСЯ ЗДЕСЬ
    text: "ТЕКСТ_СЦЕНЫ_С_ID_TALK_GUARD: Охранник хмуро смотрит на вас. 'Что тебе нужно?'",
    choices: [
      {
        text: "Пошутить (Отношения +10)",
        nextSceneId: "start",
        action: (state, setState) => {
          setState(prev => ({
            ...prev,
            relationships: { ...prev.relationships, "Охранник": prev.relationships["Охранник"] + 10 },
            flags: { ...prev.flags, hasSpokenToGuard: true }
          }));
        }
      },
      {
        text: "Оскорбить (Отношения -20)",
        nextSceneId: "start",
        action: (state, setState) => {
          setState(prev => ({
            ...prev,
            relationships: { ...prev.relationships, "Охранник": prev.relationships["Охранник"] - 20 },
            flags: { ...prev.flags, hasSpokenToGuard: true }
          }));
        }
      }
    ]
  },

  "win": {
    id: "win",
    // ТЕКСТ СЦЕНЫ ПИШЕТСЯ ЗДЕСЬ
    text: "ТЕКСТ_СЦЕНЫ_С_ID_WIN: Ключ идеально подошел. Дверь со скрипом открывается, впуская яркий свет. Вы свободны!",
    choices: [
      {
        text: "Начать сначала",
        nextSceneId: "start",
        action: (state, setState) => {
          // Специальное действие для сброса можно вызвать и кнопкой в UI
        }
      }
    ]
  }
};
