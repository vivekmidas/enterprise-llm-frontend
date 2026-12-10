'use client';

import React, { ReactNode, useId, useRef, useState } from 'react';

export interface TabItem {
  id: string;
  label: string;
  content: ReactNode;
  icon?: ReactNode;
  disabled?: boolean;
}

export interface TabsProps {
  items: TabItem[];
  defaultTab?: string;
  onChange?: (tabId: string) => void;
  variant?: 'default' | 'pill' | 'underline';
  className?: string;
}

export const Tabs: React.FC<TabsProps> = ({
  items,
  defaultTab = items[0]?.id,
  onChange,
  variant = 'default',
  className = '',
}) => {
  const [activeTab, setActiveTab] = useState(defaultTab);
  const baseId = useId();
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const handleTabChange = (tabId: string) => {
    setActiveTab(tabId);
    onChange?.(tabId);
  };

  // Standard WAI-ARIA Tabs arrow-key navigation (Left/Right/Home/End)
  const handleKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, currentIndex: number) => {
    const enabledIndices = items
      .map((item, idx) => (!item.disabled ? idx : -1))
      .filter((idx) => idx !== -1);
    if (enabledIndices.length === 0) return;

    const pos = enabledIndices.indexOf(currentIndex);
    let targetIdx: number | null = null;

    if (e.key === 'ArrowRight') {
      targetIdx = enabledIndices[(pos + 1) % enabledIndices.length];
    } else if (e.key === 'ArrowLeft') {
      targetIdx = enabledIndices[(pos - 1 + enabledIndices.length) % enabledIndices.length];
    } else if (e.key === 'Home') {
      targetIdx = enabledIndices[0];
    } else if (e.key === 'End') {
      targetIdx = enabledIndices[enabledIndices.length - 1];
    }

    if (targetIdx !== null) {
      e.preventDefault();
      const targetItem = items[targetIdx];
      handleTabChange(targetItem.id);
      tabRefs.current[targetIdx]?.focus();
    }
  };

  const variantClasses = {
    default: 'border-b border-border gap-0',
    pill: 'gap-2 bg-surface-container p-1 rounded-lg inline-flex',
    underline: 'border-b border-border gap-4',
  };

  const tabButtonClasses = {
    default: 'px-4 py-3 text-sm font-medium border-b-2 transition-colors duration-200',
    pill: 'px-4 py-2 text-sm font-medium rounded-md transition-all duration-200',
    underline: 'px-0 py-2 text-sm font-medium border-b-2 transition-colors duration-200',
  };

  const activeClasses = {
    default: 'text-foreground border-b-primary',
    pill: 'bg-card text-card-foreground shadow-xs',
    underline: 'text-foreground border-b-primary',
  };

  const inactiveClasses = {
    default: 'text-muted-foreground border-b-transparent hover:text-foreground hover:border-b-outline',
    pill: 'text-muted-foreground hover:text-foreground',
    underline: 'text-muted-foreground border-b-transparent hover:text-foreground hover:border-b-outline',
  };

  return (
    <div className={className}>
      <div role="tablist" className={`flex ${variantClasses[variant]} overflow-x-auto`}>
        {items.map((item, idx) => {
          const isSelected = activeTab === item.id;
          return (
            <button
              key={item.id}
              ref={(el) => {
                tabRefs.current[idx] = el;
              }}
              type="button"
              role="tab"
              id={`${baseId}-tab-${item.id}`}
              aria-selected={isSelected}
              aria-controls={`${baseId}-panel-${item.id}`}
              tabIndex={isSelected ? 0 : -1}
              onClick={() => !item.disabled && handleTabChange(item.id)}
              onKeyDown={(e) => handleKeyDown(e, idx)}
              disabled={item.disabled}
              className={`
                ${tabButtonClasses[variant]}
                ${isSelected ? activeClasses[variant] : inactiveClasses[variant]}
                ${item.disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}
                flex items-center gap-2 whitespace-nowrap
              `}
            >
              {item.icon}
              {item.label}
            </button>
          );
        })}
      </div>

      <div className="animate-fade-in">
        {items.map(
          (item) =>
            activeTab === item.id && (
              <div
                key={item.id}
                role="tabpanel"
                id={`${baseId}-panel-${item.id}`}
                aria-labelledby={`${baseId}-tab-${item.id}`}
                tabIndex={0}
                className="py-4"
              >
                {item.content}
              </div>
            ),
        )}
      </div>
    </div>
  );
};
