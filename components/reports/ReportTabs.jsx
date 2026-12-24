"use client";

import { useState } from "react";
import { useAuth } from "../../context/AuthContext"; // apnar folder onujayi path thik korben

export default function ReportTabs({ tabs }) {
  const { storeSettings } = useAuth();
  const isBatchEnabled = Boolean(storeSettings?.batchTracking);

  // batch off thakle batch wala tab bad
  const visibleTabs = tabs.filter((t) => !t.requiresBatch || isBatchEnabled);

  const [selected, setSelected] = useState(null);
  const [visited, setVisited] = useState([]);

  // selected tab hide hoye gele prothom tab e fire jabe
  const active = visibleTabs.some((t) => t.key === selected)
    ? selected
    : visibleTabs[0]?.key;

  const openTab = (key) => {
    setSelected(key);
    setVisited((prev) => [...new Set([...prev, active, key])]);
  };

  return (
    <div className="h-full w-full min-w-0 flex flex-col overflow-hidden">
      <div className="shrink-0 flex gap-1 px-4 md:px-6 pt-3 border-b border-slate-200 bg-white overflow-x-auto">
        {visibleTabs.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => openTab(t.key)}
            className={`px-4 py-2 text-sm font-semibold whitespace-nowrap border-b-2 ${
              active === t.key
                ? "border-blue-600 text-blue-600"
                : "border-transparent text-slate-500 hover:text-slate-800"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {visibleTabs
        .filter((t) => t.key === active || visited.includes(t.key))
        .map((t) => (
          <div
            key={t.key}
            className={active === t.key ? "flex-1 min-h-0" : "hidden"}
          >
            {t.content}
          </div>
        ))}
    </div>
  );
}