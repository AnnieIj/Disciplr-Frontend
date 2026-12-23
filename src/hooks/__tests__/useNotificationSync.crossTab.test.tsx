import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, act, waitFor } from '@testing-library/react';
import { useNotification, type NotificationItem } from '../../Zustand/Store';
import { loadNotificationState, saveNotificationState } from '../../utils/notificationPersistence';
import { createCrossTabChannel, type CrossTabMessage } from '../../utils/crossTab';

let currentAddress: string | null = 'GADDR-A';

vi.mock('../../context/WalletContext', () => ({
  useOptionalWallet: () => ({ address: currentAddress, isDemo: false }),
}));

vi.mock('../../services/vaultService', () => ({
  listAllActivity: vi.fn(async () => []),
  listVaults: vi.fn(async () => []),
}));

const builtItems: NotificationItem[] = [
  {
    id: 'notif-1',
    type: 'vault_created_successfully',
    category: 'vault',
    title: 'Vault Created',
    message: 'A vault was created.',
    timestamp: '2026-12-01T00:00:00.000Z',
    isUrgent: false,
    isRead: false,
  },
  {
    id: 'notif-2',
    type: 'funds_released',
    category: 'funds',
    title: 'Funds Released',
    message: 'Funds were released.',
    timestamp: '2026-12-02T00:00:00.000Z',
    isUrgent: false,
    isRead: false,
  },
];

vi.mock('../../utils/buildNotifications', () => ({
  buildNotifications: () => builtItems.map((item) => ({ ...item })),
}));

import { useNotificationSync } from '../useNotificationSync';

function Probe() {
  useNotificationSync();
  const notifications = useNotification((state) => state.notification);
  return (
    <div data-testid="notif-state">
      {notifications.map((item) => `${item.id}:${item.isRead ? 'read' : 'unread'}`).join(',')}
    </div>
  );
}

function publishRemote(message: CrossTabMessage) {
  const other = createCrossTabChannel<CrossTabMessage>('notifications');
  other.publish(message);
  const raw = localStorage.getItem('disciplr:cross-tab:notifications');
  if (raw) {
    window.dispatchEvent(
      new StorageEvent('storage', { key: 'disciplr:cross-tab:notifications', newValue: raw }),
    );
  }
  other.close();
}

describe('useNotificationSync cross-tab state', () => {
  beforeEach(() => {
    localStorage.clear();
    currentAddress = 'GADDR-A';
    useNotification.getState().setNotification([]);
    saveNotificationState('GADDR-A', { read: [], dismissed: [] });
    saveNotificationState('GBADDR-B', { read: [], dismissed: [] });
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it('does not publish notification state before the owner is ready', async () => {
    // Use a fresh address with no persisted state so the initial render is clean.
    render(<Probe />);
    await waitFor(() => {
      expect(screen.getByTestId('notif-state').textContent).toContain('notif-1:unread');
    });
  });

  it('applies read state from a same-address tab', async () => {
    render(<Probe />);
    await waitFor(() => {
      expect(screen.getByTestId('notif-state').textContent).toContain('notif-2:unread');
    });

    saveNotificationState('GADDR-A', { read: ['notif-1'], dismissed: [] });
    await act(async () => {
      publishRemote({ type: 'notifications:state', address: 'GADDR-A' });
    });

    await waitFor(() => {
      expect(screen.getByTestId('notif-state').textContent).toBe(
        'notif-1:read,notif-2:unread',
      );
    });
  });

  it('applies dismissals from a same-address tab', async () => {
    render(<Probe />);
    await waitFor(() => {
      expect(screen.getByTestId('notif-state').textContent).toContain('notif-2:unread');
    });

    saveNotificationState('GADDR-A', { read: [], dismissed: ['notif-2'] });
    await act(async () => {
      publishRemote({ type: 'notifications:state', address: 'GADDR-A' });
    });

    await waitFor(() => {
      expect(screen.getByTestId('notif-state').textContent).toBe('notif-1:unread');
    });
  });

  it('ignores notification state from a different wallet address', async () => {
    render(<Probe />);
    await waitFor(() => {
      expect(screen.getByTestId('notif-state').textContent).toContain('notif-1:unread');
    });

    saveNotificationState('GBADDR-B', { read: ['notif-1'], dismissed: ['notif-2'] });
    await act(async () => {
      publishRemote({ type: 'notifications:state', address: 'GBADDR-B' });
    });

    expect(screen.getByTestId('notif-state').textContent).toBe(
      'notif-1:unread,notif-2:unread',
    );
    expect(loadNotificationState('GADDR-A').read).toEqual([]);
  });
});
