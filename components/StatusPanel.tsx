
import React from 'react';
import { GameState } from '../types';

interface StatusPanelProps {
  state: GameState;
}

const StatusPanel: React.FC<StatusPanelProps> = ({ state }) => {
  return (
    <div className="bg-white p-6 rounded-lg shadow-sm border border-gray-200 h-full overflow-y-auto space-y-8">
      {/* ИНВЕНТАРЬ */}
      <section>
        <h3 className="text-xs font-bold text-gray-400 uppercase tracking-widest mb-4">Инвентарь</h3>
        {state.inventory.length === 0 ? (
          <p className="text-gray-400 italic text-sm">Пусто</p>
        ) : (
          <ul className="space-y-2">
            {state.inventory.map((item, idx) => (
              <li key={idx} className="flex items-center text-sm font-medium text-gray-700 bg-gray-50 p-2 rounded border border-gray-100">
                <span className="mr-2">📦</span> {item}
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* ОТНОШЕНИЯ */}
      <section>
        <h3 className="text-xs font-bold text-gray-400 uppercase tracking-widest mb-4">Отношения</h3>
        {Object.entries(state.relationships).length === 0 ? (
          <p className="text-gray-400 italic text-sm">Нет данных</p>
        ) : (
          <div className="space-y-4">
            {Object.entries(state.relationships).map(([name, value]) => {
              // Ensure value is treated as a number for comparisons
              const numericValue = value as number;
              // Цвет полоски в зависимости от значения
              const barColor = numericValue >= 60 ? 'bg-green-500' : numericValue >= 30 ? 'bg-blue-500' : 'bg-red-500';
              return (
                <div key={name}>
                  <div className="flex justify-between text-sm mb-1">
                    <span className="font-semibold">{name}</span>
                    <span className="text-gray-500">{numericValue}%</span>
                  </div>
                  <div className="w-full bg-gray-100 rounded-full h-2">
                    <div 
                      className={`${barColor} h-2 rounded-full transition-all duration-500`} 
                      style={{ width: `${Math.min(100, Math.max(0, numericValue))}%` }}
                    ></div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* ТЕХНИЧЕСКАЯ ИНФОРМАЦИЯ (ДЛЯ РАЗРАБОТКИ) */}
      <section className="pt-4 border-t border-gray-100">
        <h3 className="text-xs font-bold text-gray-300 uppercase tracking-widest mb-2">Отладка Флагов</h3>
        <div className="text-[10px] text-gray-400 font-mono break-all">
          {JSON.stringify(state.flags)}
        </div>
      </section>
    </div>
  );
};

export default StatusPanel;
