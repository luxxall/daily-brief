"use client";

import { ChevronDown, Tv, X } from "lucide-react";
import { useId } from "react";

export interface ChannelOption {
  name: string;
  count: number;
}

interface ChannelFilterProps {
  channels: ChannelOption[];
  selectedChannel: string | null;
  onSelectChannel: (channel: string | null) => void;
}

export function ChannelFilter({
  channels,
  selectedChannel,
  onSelectChannel,
}: ChannelFilterProps) {
  const selectId = useId();

  if (channels.length === 0) {
    return null;
  }

  return (
    <div className="flex items-center gap-2">
      <label htmlFor={selectId} className="sr-only">
        Filtruj według kanału YouTube
      </label>

      <div className="relative flex-1 sm:max-w-[300px]">
        <Tv
          className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted"
          strokeWidth={1.8}
          aria-hidden="true"
        />

        <select
          id={selectId}
          name="channel"
          value={selectedChannel ?? ""}
          onChange={(event) => {
            const value = event.target.value;
            onSelectChannel(value ? value : null);
          }}
          className={[
            "h-10 w-full cursor-pointer appearance-none rounded-[13px] border bg-card pl-9.5 pr-9 text-[16px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent sm:text-[13.5px]",
            selectedChannel
              ? "border-accent/50 text-ink"
              : "border-line text-ink-secondary hover:border-line-strong hover:text-ink",
          ].join(" ")}
        >
          <option value="">Wszystkie kanały ({channels.length})</option>
          {channels.map(({ name, count }) => (
            <option key={name} value={name}>
              {name} ({count})
            </option>
          ))}
        </select>

        <ChevronDown
          className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted"
          strokeWidth={1.9}
          aria-hidden="true"
        />
      </div>

      {selectedChannel && (
        <button
          type="button"
          onClick={() => onSelectChannel(null)}
          aria-label="Wyczyść filtr kanału"
          title="Wyczyść filtr kanału"
          className="inline-flex h-10 shrink-0 items-center gap-1 rounded-[13px] border border-line bg-card px-3 text-[13px] font-medium text-ink-secondary transition-colors hover:border-line-strong hover:text-ink active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          <X className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
          <span className="hidden sm:inline">Wyczyść</span>
        </button>
      )}
    </div>
  );
}
