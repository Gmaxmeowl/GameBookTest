
import React, { useState, useEffect, useCallback } from 'react';
import { GameState, Scene, Choice } from './types';
import { INITIAL_STATE, scenes } from './constants/scenes';
import StatusPanel from './components/StatusPanel';

const App: React.FC = () => {
  const [gameState, setGameState] = useState<GameState>(() => {
    const saved = localStorage.getItem('if_game_save');
    return saved ? JSON.parse(saved) : INITIAL_STATE;
  });

  // Текущая сцена на основе ID из состояния
  const currentScene: Scene = scenes[gameState.currentSceneId] || scenes['start'];

  // Функция сохранения
  const saveGame = () => {
    localStorage.setItem('if_game_save', JSON.stringify(gameState));
    alert('Игра сохранена!');
  };

  // Функция загрузки
  const loadGame = () => {
    const saved = localStorage.getItem('if_game_save');
    if (saved) {
      setGameState(JSON.parse(saved));
    } else {
      alert('Нет сохранений');
    }
  };

  // Функция сброса
  const resetGame = () => {
    if (confirm('Вы уверены, что хотите начать сначала? Весь прогресс будет сброшен.')) {
      setGameState(INITIAL_STATE);
      localStorage.removeItem('if_game_save');
    }
  };

  // Обработка выбора
  const handleChoice = (choice: Choice) => {
    // 1. Выполняем действие, если оно есть
    if (choice.action) {
      choice.action(gameState, setGameState);
    }

    // 2. Переходим к новой сцене
    setGameState(prev => ({
      ...prev,
      currentSceneId: choice.nextSceneId
    }));

    // Прокрутка наверх при смене сцены
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="min-h-screen flex flex-col max-w-6xl mx-auto px-4 py-6">
      {/* HEADER / STATUS BAR */}
      <header className="flex flex-col sm:flex-row justify-between items-center bg-white p-4 rounded-xl shadow-sm border border-gray-100 mb-6 gap-4">
        <div>
          <h1 className="text-xl font-bold text-gray-800">Интерактивный Конструктор</h1>
          <p className="text-xs text-gray-400 uppercase tracking-widest font-semibold">Движок v1.0.0</p>
        </div>
        <div className="flex gap-2">
          <button 
            onClick={saveGame}
            className="px-4 py-2 bg-indigo-50 text-indigo-600 rounded-lg text-sm font-semibold hover:bg-indigo-100 transition-colors"
          >
            💾 Сохранить
          </button>
          <button 
            onClick={loadGame}
            className="px-4 py-2 bg-indigo-50 text-indigo-600 rounded-lg text-sm font-semibold hover:bg-indigo-100 transition-colors"
          >
            📂 Загрузить
          </button>
          <button 
            onClick={resetGame}
            className="px-4 py-2 bg-red-50 text-red-600 rounded-lg text-sm font-semibold hover:bg-red-100 transition-colors"
          >
            🔄 Сброс
          </button>
        </div>
      </header>

      {/* MAIN LAYOUT */}
      <div className="flex flex-col lg:flex-row gap-6 flex-grow">
        
        {/* STORY WINDOW (70%) */}
        <main className="lg:w-2/3 bg-white p-8 sm:p-12 rounded-2xl shadow-sm border border-gray-100 flex flex-col">
          <div className="flex-grow">
            <div className="story-text text-lg sm:text-xl text-gray-800 mb-12 whitespace-pre-wrap">
              {currentScene.text}
            </div>
          </div>

          {/* КНОПКИ ВЫБОРА */}
          <div className="grid grid-cols-1 gap-4 mt-auto">
            {currentScene.choices
              .filter(choice => !choice.condition || choice.condition(gameState))
              .map((choice, index) => (
                <button
                  key={index}
                  onClick={() => handleChoice(choice)}
                  className="w-full text-left p-4 rounded-xl border-2 border-indigo-100 bg-white hover:bg-indigo-50 hover:border-indigo-200 transition-all duration-200 group flex items-center"
                >
                  <span className="w-8 h-8 flex items-center justify-center bg-indigo-100 text-indigo-600 rounded-lg mr-4 font-bold text-xs group-hover:bg-indigo-600 group-hover:text-white transition-colors">
                    {index + 1}
                  </span>
                  <span className="text-gray-700 font-medium">{choice.text}</span>
                </button>
              ))
            }
          </div>
        </main>

        {/* STATUS SIDEBAR (30%) */}
        <aside className="lg:w-1/3 order-first lg:order-none">
          <StatusPanel state={gameState} />
        </aside>

      </div>

      <footer className="mt-8 text-center text-gray-400 text-xs">
        Создано с помощью Interactive Fiction Engine &bull; {new Date().getFullYear()}
      </footer>
    </div>
  );
};

export default App;
