"use client";

import { useId, useState, type ReactNode } from "react";

export type TabItem = {
  id: string;
  label: string;
  count?: number;
  countTone?: "default" | "danger";
  content: ReactNode;
};

export function ViewTabs({
  tabs,
  defaultTab,
  ariaLabel = "Secciones",
}: {
  tabs: TabItem[];
  defaultTab?: string;
  ariaLabel?: string;
}) {
  const baseId = useId();
  const validDefault =
    defaultTab && tabs.some((tab) => tab.id === defaultTab)
      ? defaultTab
      : tabs[0]?.id ?? "";
  const [activeId, setActiveId] = useState(validDefault);

  const activeTab = tabs.find((tab) => tab.id === activeId) ?? tabs[0];
  if (!activeTab) return null;

  return (
    <div className="view-tabs">
      <div className="view-tabs-bar" role="tablist" aria-label={ariaLabel}>
        {tabs.map((tab) => {
          const isSelected = tab.id === activeTab.id;
          return (
            <button
              key={tab.id}
              id={`${baseId}-tab-${tab.id}`}
              type="button"
              role="tab"
              aria-selected={isSelected}
              aria-controls={`${baseId}-panel-${tab.id}`}
              className="view-tab-btn"
              onClick={() => setActiveId(tab.id)}
            >
              <span>{tab.label}</span>
              {typeof tab.count === "number" && (
                <span
                  className={`view-tab-count ${
                    tab.countTone === "danger" && tab.count > 0 ? "danger" : ""
                  }`.trim()}
                >
                  {tab.count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      <div
        id={`${baseId}-panel-${activeTab.id}`}
        role="tabpanel"
        aria-labelledby={`${baseId}-tab-${activeTab.id}`}
        className="view-tab-panel"
        key={activeTab.id}
      >
        {activeTab.content}
      </div>
    </div>
  );
}
