import { Bell } from "lucide-react";
import { useUnreadCount } from "@/Zustand/Store";
import { useT } from "@/i18n";
import NavLink from "../NavLink";
import "./NotificationBell.css";

export default function NotificationBell() {
  const t = useT();
  const unreadCount = useUnreadCount();

  const hasUnread = unreadCount > 0;
  
  // Accessible label: always includes the translated unread count
  const ariaLabel = t("notifications.bell.ariaLabel", { count: unreadCount });

  return (
    <NavLink
      to="/notifications"
      className="notification-bell-link"
      ariaLabel={ariaLabel}
      title={ariaLabel}
    >
      <div className="notification-bell-icon-wrapper">
        <Bell className="notification-bell-icon" size={20} aria-hidden="true" />
        {hasUnread && (
          <span className="notification-bell-badge" aria-hidden="true">
            {unreadCount}
          </span>
        )}
      </div>
    </NavLink>
  );
}
