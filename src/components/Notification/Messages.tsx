import { useRef, useState } from "react";
import { getNotificationTypeMapping } from "./notificationType";
import { formatRelativeTime } from "../../utils/relativeTime";

const MAX_PREVIEW_LENGTH = 30;

interface MessageProps {
  id: string;
  type: string;
  title: string;
  message: string;
  timestamp: string;
  read: boolean;
  isFullPage: boolean;
  setRead: (id: string) => void;
  onDismiss: (id: string) => void;
}

export default function Message({
  id,
  type,
  title,
  message,
  timestamp,
  read,
  isFullPage,
  setRead,
  onDismiss,
}: MessageProps) {
  const [isOpen, setIsOpen] = useState(false);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const mapping = getNotificationTypeMapping(type);
  const Icon = mapping?.icon;
  const color = mapping?.color ?? "#667589";
  const label = mapping?.label ?? "Notification";
  const safeTimestamp =
    typeof timestamp === "string" && timestamp.trim().length > 0
      ? timestamp
      : "";
  const timeAgo = safeTimestamp ? formatRelativeTime(safeTimestamp) : "";
  const safeTitle =
    typeof title === "string" && title.trim().length > 0
      ? title
      : "Untitled notification";
  const safeMessage = typeof message === "string" ? message : "";
  const previewMessage =
    safeMessage.length > MAX_PREVIEW_LENGTH
      ? `${safeMessage.slice(0, MAX_PREVIEW_LENGTH)}...`
      : safeMessage;

  const handleOpen = () => {
    if (typeof id !== "string" || id.length === 0) {
      return;
    }
    previousFocusRef.current = document.activeElement as HTMLElement | null;
    setIsOpen(true);
    setRead(id);
  };

  const handleClose = () => {
    setIsOpen(false);
    previousFocusRef.current?.focus();
    previousFocusRef.current = null;
  };

  const safeRead = Boolean(read);

  return (
    <>
      <div className="cursor-pointer w-full">
        <div className="flex gap-5">
          <Icon
            size={30}
            color={color}
            aria-label={label}
            role="img"
          />
          <div className="w-full">
            <div className="flex justify-between items-center">
              <div
                onClick={handleOpen}
                className="w-full"
              >
                <h2
                  className={`${
                    safeRead
                      ? "text-[var(--muted)]"
                      : "text-[var(--text)]"
                  } font-bold`}
                >
                  {safeTitle}
                </h2>
                <p className="text-sm text-[var(--muted)]">
                  {previewMessage}
                </p>
              </div>

              {isFullPage && (
                <button
                  type="button"
                  onClick={() => onDismiss(id)}
                  className="bg-[var(--accent)] text-[var(--accent-fg)] px-2 py-1 rounded-md"
                >
                  Delete
                </button>
              )}
            </div>

            <div className="flex justify-between w-full">
              <div
                className={`${
                  !safeRead ? "bg-[var(--accent)] text-[var(--accent-fg)]" : ""
                } rounded-md mb-1 px-2`}
              >
                <p className="font-bold">{safeRead ? "" : "New"}</p>
              </div>

              <p
                className="text-sm text-[var(--muted)]"
                data-testid="message-time-ago"
              >
                {timeAgo}
              </p>
            </div>
          </div>
        </div>
      </div>

      {isOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={safeTitle}
          className={`fixed ${
            isFullPage
              ? "w-[90%] lg:w-[40%] h-auto min-h-[40%] bg-[var(--surface-raised)] left-[50%] translate-x-[-50%] top-[5%]"
              : "w-full h-full bg-[var(--surface-raised)] left-0 top-0"
          }`}
        >
          <div className="flex justify-end p-4">
            <button
              type="button"
              onClick={handleClose}
              aria-label="Close message"
              className="rounded-full text-[var(--muted)] w-7 h-7 flex items-center justify-center hover:text-[var(--text)] focus:outline-none focus:ring-2 focus:ring-[var(--focus-ring-color)] focus:ring-offset-2"
            >
              <span aria-hidden="true">X</span>
            </button>
          </div>

          <div className="px-2">
            <h2 className="text-[var(--text)] font-bold text-xl">{safeTitle}</h2>
            <p className="mt-5 text-[#667589]">{safeMessage}</p>
          </div>
        </div>
      )}
    </>
  );
}