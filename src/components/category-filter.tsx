"use client";

import { getCategoryStyle } from "@/types/video-summary";

export interface CategoryOption {
  name: string;
  count: number;
}

interface CategoryFilterProps {
  categories: CategoryOption[];
  totalCount: number;
  selectedCategory: string | null;
  onSelectCategory: (category: string | null) => void;
}

export function CategoryFilter({
  categories,
  totalCount,
  selectedCategory,
  onSelectCategory,
}: CategoryFilterProps) {
  return (
    <nav
      aria-label="Filtrowanie według kategorii"
      className="-mx-4 flex items-center gap-2 overflow-x-auto px-4 py-1 no-scrollbar sm:mx-0 sm:px-0"
    >
      <button
        type="button"
        onClick={() => onSelectCategory(null)}
        aria-pressed={selectedCategory === null}
        className={[
          "inline-flex shrink-0 items-center gap-2 rounded-full border px-3.5 py-2 text-[13.5px] font-medium transition-all active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
          selectedCategory === null
            ? "border-transparent bg-ink text-page shadow-[0_1px_3px_rgba(0,0,0,0.12)]"
            : "border-line bg-card text-ink-secondary hover:border-line-strong hover:text-ink",
        ].join(" ")}
      >
        <span>Wszystkie</span>
        <span
          className={[
            "rounded-full px-1.5 py-0.5 text-[11px] font-semibold tabular-nums leading-none",
            selectedCategory === null
              ? "bg-page/18 text-page"
              : "bg-subtle text-ink-muted",
          ].join(" ")}
        >
          {totalCount}
        </span>
      </button>

      {categories.map(({ name, count }) => {
        const isSelected = selectedCategory === name;
        const style = getCategoryStyle(name);

        return (
          <button
            key={name}
            type="button"
            onClick={() => onSelectCategory(isSelected ? null : name)}
            aria-pressed={isSelected}
            className={[
              "inline-flex shrink-0 items-center gap-2 rounded-full border px-3.5 py-2 text-[13.5px] font-medium transition-all active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
              isSelected
                ? "border-transparent bg-ink text-page shadow-[0_1px_3px_rgba(0,0,0,0.12)]"
                : "border-line bg-card text-ink-secondary hover:border-line-strong hover:text-ink",
            ].join(" ")}
          >
            <span
              className={[
                "h-1.5 w-1.5 shrink-0 rounded-full",
                isSelected ? "bg-page/80" : style.dotClass,
              ].join(" ")}
              aria-hidden="true"
            />
            <span>{name}</span>
            <span
              className={[
                "rounded-full px-1.5 py-0.5 text-[11px] font-semibold tabular-nums leading-none",
                isSelected
                  ? "bg-page/18 text-page"
                  : "bg-subtle text-ink-muted",
              ].join(" ")}
            >
              {count}
            </span>
          </button>
        );
      })}
    </nav>
  );
}
