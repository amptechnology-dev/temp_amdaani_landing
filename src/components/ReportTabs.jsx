"use client";

import { useState } from "react";

export default function ReportTabs({ tabs }) {
  const [active, setActive] = useState(tabs[0].key);
  const [visited, setVisited] = useState([tabs[0].key]);

  const openTab = (key) => {
    setActive(key);
    setVisited((prev) => (prev.includes(key) ? prev : [...prev, key]));
  };

  return (
    <div className="h-full w-full min-w-0 flex flex-col overflow-hidden">
      <div className="shrink-0 flex gap-1 px-4 md:px-6 pt-3 border-b border-slate-200 bg-white overflow-x-auto">
        {tabs.map((t) => (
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

      {tabs
        .filter((t) => visited.includes(t.key))
        .map((t) => (
          <div key={t.key} className={active === t.key ? "flex-1 min-h-0" : "hidden"}>
            {t.content}
          </div>
        ))}
    </div>
  );
}
