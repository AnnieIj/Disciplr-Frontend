import type { CSSProperties } from "react";

export type SortDirection = "asc" | "desc";

export interface SortableHeaderProps<K extends string> {
  columnKey: K;
  label: string;
  announcementLabel?: string;
  activeKey: K;
  dir: SortDirection;
  defaultDir?: SortDirection;
  onSort: (key: K, nextDir: SortDirection, announcementLabel: string) => void;
  align?: "left" | "right";
  style?: CSSProperties;
  className?: string;
}

export function formatSortAnnouncement(label: string, dir: SortDirection): string {
  return `Sorted by ${label.toLowerCase()}, ${dir === "asc" ? "ascending" : "descending"}`;
}

const SR_ONLY_STYLE: CSSProperties = {
  position: "absolute",
  width: 1,
  height: 1,
  padding: 0,
  margin: -1,
  overflow: "hidden",
  clip: "rect(0, 0, 0, 0)",
  whiteSpace: "nowrap",
  border: 0,
};

export function SortLiveRegion({ message }: { message: string }) {
  return (
    <div role="status" aria-live="polite" aria-atomic="true" style={SR_ONLY_STYLE}>
      {message}
    </div>
  );
}

export function SortableHeader<K extends string>({
  columnKey,
  label,
  announcementLabel,
  activeKey,
  dir,
  defaultDir = "asc",
  onSort,
  align = "left",
  style,
  className,
}: SortableHeaderProps<K>) {
  const isActive = activeKey === columnKey;
  const ariaSort: "ascending" | "descending" | "none" = isActive
    ? dir === "asc"
      ? "ascending"
      : "descending"
    : "none";

  const handleClick = () => {
    const nextDir: SortDirection = isActive
      ? dir === "asc"
        ? "desc"
        : "asc"
      : defaultDir;
    onSort(columnKey, nextDir, announcementLabel ?? label);
  };

  const icon = isActive ? (dir === "asc" ? "▲" : "▼") : "⇅";

  return (
    <th
      scope="col"
      aria-sort={ariaSort}
      className={className}
      style={{
        padding: 8,
        textAlign: align,
        ...style,
      }}
    >
      <button
        type="button"
        onClick={handleClick}
        style={{
          display: "inline-flex",
          alignItems: "center",
          gap: 4,
          background: "transparent",
          border: "none",
          color: "inherit",
          font: "inherit",
          fontWeight: "inherit",
          cursor: "pointer",
          padding: 0,
          justifyContent: align === "right" ? "flex-end" : "flex-start",
        }}
      >
        <span>{label}</span>
        <span aria-hidden="true" style={{ fontSize: "0.75em", opacity: isActive ? 1 : 0.55 }}>
          {icon}
        </span>
      </button>
    </th>
  );
}
