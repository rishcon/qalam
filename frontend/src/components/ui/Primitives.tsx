import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import { ChevronDown, X } from 'lucide-react';

export const SPRING_SNAPPY = { type: 'spring' as const, stiffness: 420, damping: 34, mass: 0.8 };
export const SPRING_GENTLE = { type: 'spring' as const, stiffness: 300, damping: 30, mass: 0.9 };

interface QButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  size?: 'sm' | 'md' | 'lg';
}

export const QButton: React.FC<QButtonProps> = ({
  variant = 'secondary',
  size = 'md',
  className = '',
  children,
  ...rest
}) => {
  const variantCls =
    variant === 'primary'
      ? 'bg-[var(--q-accent)] text-white hover:opacity-90'
      : variant === 'danger'
        ? 'bg-[var(--q-danger)]/10 text-[var(--q-danger)] hover:bg-[var(--q-danger)]/15'
        : variant === 'ghost'
          ? 'bg-transparent text-[var(--q-text)] hover:bg-[var(--q-surface-secondary)]'
          : 'bg-[var(--q-surface)] text-[var(--q-text)] border border-[var(--q-divider)] hover:bg-[var(--q-surface-secondary)] shadow-[var(--q-shadow-sm)]';

  const sizeCls =
    size === 'sm'
      ? 'min-h-[34px] px-3 py-1.5 text-[13px] rounded-[10px]'
      : size === 'lg'
        ? 'min-h-[46px] px-5 py-2.5 text-[15px] rounded-[12px]'
        : 'min-h-[38px] px-4 py-2 text-[14px] rounded-[10px]';

  return (
    <button
      {...rest}
      className={`inline-flex items-center justify-center gap-2 font-medium whitespace-nowrap shrink-0 select-none transition-all duration-150 active:scale-[0.975] disabled:opacity-45 disabled:pointer-events-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--q-accent)] ${variantCls} ${sizeCls} ${className}`}
    >
      {children}
    </button>
  );
};

interface SegmentOption<T extends string> {
  value: T;
  label: string;
}

interface QSegmentedControlProps<T extends string> {
  options: SegmentOption<T>[];
  value: T;
  onChange: (value: T) => void;
  layoutId: string;
  className?: string;
}

export function QSegmentedControl<T extends string>({
  options,
  value,
  onChange,
  layoutId,
  className = '',
}: QSegmentedControlProps<T>) {
  return (
    <div
      role="tablist"
      className={`inline-flex items-center p-1 rounded-[11px] bg-[var(--q-surface-secondary)] border border-[var(--q-divider)] ${className}`}
    >
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            role="tab"
            type="button"
            aria-selected={active}
            onClick={() => onChange(opt.value)}
            className={`relative px-3.5 py-1.5 text-[13px] font-medium rounded-[8px] whitespace-nowrap shrink-0 transition-colors duration-150 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-[var(--q-accent)] ${
              active ? 'text-[var(--q-text)]' : 'text-[var(--q-text-secondary)] hover:text-[var(--q-text)]'
            }`}
          >
            {active && (
              <motion.span
                layoutId={layoutId}
                transition={SPRING_SNAPPY}
                className="absolute inset-0 rounded-[8px] bg-[var(--q-surface)] shadow-[var(--q-shadow-sm)]"
              />
            )}
            <span className="relative z-10">{opt.label}</span>
          </button>
        );
      })}
    </div>
  );
}

interface QModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  maxWidthClass?: string;
  children: React.ReactNode;
}

export const QModal: React.FC<QModalProps> = ({
  open,
  onClose,
  title,
  subtitle,
  maxWidthClass = 'max-w-lg',
  children,
}) => {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-label={title}
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/35 dark:bg-black/60 backdrop-blur-[4px]"
          />
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 6 }}
            transition={SPRING_SNAPPY}
            className={`relative z-10 w-full ${maxWidthClass} max-h-[88vh] flex flex-col rounded-[20px] bg-[var(--q-surface)] border border-[var(--q-divider)] shadow-[var(--q-shadow-md)] overflow-hidden`}
          >
            <div className="flex items-start justify-between gap-4 px-6 pt-5 pb-4 border-b border-[var(--q-divider)]">
              <div className="min-w-0">
                <h2 className="text-[18px] font-semibold tracking-tight text-[var(--q-text)] truncate">
                  {title}
                </h2>
                {subtitle && (
                  <p className="mt-0.5 text-[13px] text-[var(--q-text-secondary)] truncate">{subtitle}</p>
                )}
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Закрыть окно"
                className="min-w-[36px] min-h-[36px] rounded-full flex items-center justify-center text-[var(--q-text-secondary)] hover:text-[var(--q-text)] hover:bg-[var(--q-surface-secondary)] transition-colors active:scale-95"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="overflow-y-auto px-6 py-5">{children}</div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};

interface QBottomSheetProps {
  open: boolean;
  onClose: () => void;
  title?: string;
  children: React.ReactNode;
}

export const QBottomSheet: React.FC<QBottomSheetProps> = ({ open, onClose, title, children }) => {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center"
          role="dialog"
          aria-modal="true"
          aria-label={title || 'Панель действий'}
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/40 backdrop-blur-[3px]"
          />
          <motion.div
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={SPRING_GENTLE}
            className="relative z-10 w-full max-w-xl max-h-[86vh] flex flex-col rounded-t-[24px] bg-[var(--q-surface)] border-t border-[var(--q-divider)] shadow-[var(--q-shadow-md)] pb-safe"
          >
            <div className="pt-2.5 pb-1 flex justify-center">
              <div className="w-9 h-1 rounded-full bg-[var(--q-text-secondary)]/30" />
            </div>
            {title && (
              <div className="flex items-center justify-between px-5 py-2.5 border-b border-[var(--q-divider)]">
                <h3 className="text-[16px] font-semibold text-[var(--q-text)]">{title}</h3>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Закрыть"
                  className="min-w-[44px] min-h-[44px] -mr-2 flex items-center justify-center text-[var(--q-text-secondary)] hover:text-[var(--q-text)]"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            )}
            <div className="overflow-y-auto px-5 py-4">{children}</div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};

export interface MenuAction {
  id: string;
  label: string;
  icon?: React.ReactNode;
  danger?: boolean;
  dividerBefore?: boolean;
  onSelect: () => void;
}

interface QContextMenuProps {
  open: boolean;
  onClose: () => void;
  actions: MenuAction[];
  anchorRef?: React.RefObject<HTMLElement | null>;
  align?: 'left' | 'right';
}

export const QContextMenu: React.FC<QContextMenuProps> = ({
  open,
  onClose,
  actions,
  anchorRef,
  align = 'right',
}) => {
  const markerRef = useRef<HTMLSpanElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const [coords, setCoords] = useState<{ top: number; left: number; ready: boolean }>({
    top: 0,
    left: 0,
    ready: false,
  });

  useLayoutEffect(() => {
    if (!open) {
      setCoords((prev) => (prev.ready ? { ...prev, ready: false } : prev));
      return;
    }

    const updatePosition = () => {
      const anchorEl = anchorRef?.current ?? markerRef.current?.parentElement;
      if (!anchorEl) return;
      const anchorRect = anchorEl.getBoundingClientRect();
      const menuEl = menuRef.current;
      const menuWidth = menuEl?.offsetWidth || 216;
      const menuHeight = menuEl?.offsetHeight || actions.length * 38 + 16;

      let left =
        align === 'right' ? anchorRect.right - menuWidth : anchorRect.left;
      left = Math.max(8, Math.min(left, window.innerWidth - menuWidth - 8));

      let top = anchorRect.bottom + 6;
      if (top + menuHeight > window.innerHeight - 8 && anchorRect.top - 6 - menuHeight >= 8) {
        top = anchorRect.top - 6 - menuHeight;
      } else {
        top = Math.max(8, Math.min(top, window.innerHeight - menuHeight - 8));
      }

      setCoords({ top, left, ready: true });
    };

    updatePosition();
    const raf = requestAnimationFrame(updatePosition);
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
    };
  }, [open, align, anchorRef, actions.length]);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      const anchorEl = anchorRef?.current ?? markerRef.current?.parentElement;
      if (
        menuRef.current &&
        !menuRef.current.contains(target) &&
        !(anchorEl && anchorEl.contains(target))
      ) {
        onClose();
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleKey);
    };
  }, [open, onClose, anchorRef]);

  return (
    <>
      <span ref={markerRef} aria-hidden="true" className="hidden" />
      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {open && (
              <motion.div
                ref={menuRef}
                role="menu"
                initial={{ opacity: 0, scale: 0.94, y: -4 }}
                animate={{ opacity: coords.ready ? 1 : 0, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.95, y: -4 }}
                transition={{ duration: 0.14 }}
                style={{
                  position: 'fixed',
                  top: coords.top,
                  left: coords.left,
                }}
                className="z-[70] min-w-[210px] py-1.5 rounded-[14px] q-glass shadow-[var(--q-shadow-md)]"
              >
                {actions.map((item) => (
                  <React.Fragment key={item.id}>
                    {item.dividerBefore && <div className="my-1 border-t border-[var(--q-divider)]" />}
                    <button
                      type="button"
                      role="menuitem"
                      onClick={(e) => {
                        e.stopPropagation();
                        item.onSelect();
                        onClose();
                      }}
                      className={`w-full px-3.5 py-2.5 text-left text-[13.5px] flex items-center gap-2.5 transition-colors active:scale-[0.99] ${
                        item.danger
                          ? 'text-[var(--q-danger)] hover:bg-[var(--q-danger)]/10'
                          : 'text-[var(--q-text)] hover:bg-[var(--q-surface-secondary)]/70'
                      }`}
                    >
                      {item.icon && (
                        <span className="w-4 h-4 flex items-center justify-center opacity-75">
                          {item.icon}
                        </span>
                      )}
                      <span className="truncate">{item.label}</span>
                    </button>
                  </React.Fragment>
                ))}
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}
    </>
  );
};

interface QDisclosureProps {
  title: string;
  subtitle?: string;
  defaultOpen?: boolean;
  action?: React.ReactNode;
  children: React.ReactNode;
}

export const QDisclosure: React.FC<QDisclosureProps> = ({
  title,
  subtitle,
  defaultOpen = false,
  action,
  children,
}) => {
  const [open, setOpen] = React.useState(defaultOpen);

  return (
    <div className="border-b border-[var(--q-divider)] last:border-b-0">
      <div className="flex items-center justify-between gap-3 py-3.5">
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
          className="flex-1 flex items-center justify-between gap-3 text-left min-h-[36px] group"
        >
          <div className="min-w-0">
            <span className="text-[15px] font-medium text-[var(--q-text)] group-hover:text-[var(--q-accent)] transition-colors">
              {title}
            </span>
            {subtitle && !open && (
              <p className="text-[13px] text-[var(--q-text-secondary)] truncate mt-0.5">{subtitle}</p>
            )}
          </div>
          <motion.span
            animate={{ rotate: open ? 180 : 0 }}
            transition={{ duration: 0.18 }}
            className="text-[var(--q-text-secondary)] shrink-0"
          >
            <ChevronDown className="w-4 h-4" />
          </motion.span>
        </button>
        {action && open && <div className="shrink-0">{action}</div>}
      </div>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            className="overflow-hidden"
          >
            <div className="pb-4">{children}</div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

interface QEmptyStateProps {
  icon: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
}

export const QEmptyState: React.FC<QEmptyStateProps> = ({ icon, title, description, action }) => (
  <div className="flex flex-col items-center justify-center text-center py-16 px-6 max-w-md mx-auto">
    <div className="w-12 h-12 rounded-2xl bg-[var(--q-surface-secondary)] flex items-center justify-center text-[var(--q-text-secondary)] mb-4">
      {icon}
    </div>
    <h3 className="text-[17px] font-semibold text-[var(--q-text)] tracking-tight">{title}</h3>
    <p className="mt-1.5 text-[14px] leading-relaxed text-[var(--q-text-secondary)]">{description}</p>
    {action && <div className="mt-5">{action}</div>}
  </div>
);
