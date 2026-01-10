
/**
 * Глобальное состояние игры
 */
export interface GameState {
  inventory: string[];
  relationships: Record<string, number>; // Имя персонажа -> Число (0-100)
  flags: Record<string, any>; // Сюжетные флаги и переменные
  currentSceneId: string;
}

/**
 * Вариант выбора игрока
 */
export interface Choice {
  text: string;
  nextSceneId: string;
  /** Условие отображения выбора. Если true или отсутствует — кнопка видна. */
  condition?: (state: GameState) => boolean;
  /** Действие, выполняемое при выборе (изменение состояния). */
  action?: (state: GameState, setState: (update: (prev: GameState) => GameState) => void) => void;
}

/**
 * Описание игровой сцены
 */
export interface Scene {
  id: string;
  text: string;
  choices: Choice[];
}

/**
 * Хранилище всех сцен
 */
export type Scenes = Record<string, Scene>;
