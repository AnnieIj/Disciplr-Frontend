import { useState, useEffect, useId, useMemo } from 'react';
import { X } from 'lucide-react';
import { Modal } from './Modal';
import { Text } from './Text';
import { SHORTCUTS, type ShortcutEntry } from '@/utils/shortcuts';
import {
  registerShortcut,
  getRegisteredShortcuts,
  isEditableTarget,
} from '@/utils/shortcutRegistry';

export { isEditableTarget };

interface ShortcutsHelpProps {
  shortcuts?: ShortcutEntry[];
  isOpen?: boolean;
  onClose?: () => void;
}

export function ShortcutsHelp({ shortcuts, isOpen: controlledIsOpen, onClose }: ShortcutsHelpProps) {
  const [internalIsOpen, setInternalIsOpen] = useState(false);
  const isOpen = controlledIsOpen !== undefined ? controlledIsOpen : internalIsOpen;

  const titleId = useId();
  const descId = useId();

  // Register '?' in the shortcut registry
  useEffect(() => {
    return registerShortcut({
      keys: '?',
      description: 'Show keyboard shortcuts',
      handler: () => {
        setInternalIsOpen((prev) => !prev);
      },
    });
  }, []);

  // Listen for programmatic open requests from CommandPalette or other actions
  useEffect(() => {
    const handleOpen = () => setInternalIsOpen(true);
    window.addEventListener('disciplr:open-shortcuts', handleOpen);
    return () => window.removeEventListener('disciplr:open-shortcuts', handleOpen);
  }, []);

  const displayShortcuts = useMemo(() => {
    if (shortcuts !== undefined) return shortcuts;
    const registered = getRegisteredShortcuts();
    const seen = new Set<string>();
    const list: ShortcutEntry[] = [];
    for (const s of registered) {
      if (!seen.has(s.key)) {
        seen.add(s.key);
        list.push(s);
      }
    }
    for (const s of SHORTCUTS) {
      if (!seen.has(s.key)) {
        seen.add(s.key);
        list.push(s);
      }
    }
    return list;
  }, [shortcuts]);

  return (
    <Modal
      isOpen={isOpen}
      onClose={() => (onClose ? onClose() : setInternalIsOpen(false))}
      ariaLabelledBy={titleId}
      ariaDescribedBy={descId}
      contentClassName="modal-content-default rounded-xl max-w-md w-full overflow-hidden flex flex-col"
    >
      <div className="flex items-center justify-between px-6 py-4 border-b border-[var(--border)]">
        <Text role="subtitle" as="h2" id={titleId}>
          Keyboard Shortcuts
        </Text>
        <button
          type="button"
          aria-label="Close keyboard shortcuts"
          onClick={() => (onClose ? onClose() : setInternalIsOpen(false))}
          className="text-[var(--muted)] hover:text-[var(--text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring-color)] focus-visible:ring-offset-2 rounded-md p-1 transition-colors"
        >
          <X size={20} aria-hidden="true" />
        </button>
      </div>

      <div className="px-6 py-4" id={descId}>
        {displayShortcuts.length === 0 ? (
          <Text role="body" as="p" className="text-[var(--muted)]">
            No shortcuts registered.
          </Text>
        ) : (
          <table className="w-full" aria-label="Keyboard shortcuts">
            <tbody>
              {displayShortcuts.map(({ key, description }: ShortcutEntry) => (
                <tr
                  key={key}
                  className="border-b border-[var(--border)] last:border-0"
                >
                  <td className="py-2 pr-6 w-24">
                    <kbd className="kbd">
                      {key}
                    </kbd>
                  </td>
                  <td className="py-2">
                    <Text role="body" as="span">
                      {description}
                    </Text>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </Modal>
  );
}
