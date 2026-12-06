import React, { useEffect } from 'react';
import { WifiOff, X } from 'lucide-react';
import { NO_INTERNET_MESSAGE, NO_INTERNET_TOAST_MS } from '../logic/networkStatus';

interface NoInternetToastProps {
  featureName?: string;
  triggerId?: number;
  onClose: () => void;
}

export const NoInternetToast: React.FC<NoInternetToastProps> = ({
  featureName,
  triggerId = 0,
  onClose,
}) => {
  useEffect(() => {
    const timeoutId = window.setTimeout(onClose, NO_INTERNET_TOAST_MS);
    return () => window.clearTimeout(timeoutId);
  }, [triggerId, onClose]);

  return (
    <div
      role="status"
      aria-live="assertive"
      data-testid="no-internet-toast"
      className="pointer-events-none fixed inset-x-0 bottom-5 z-[120] flex justify-center px-4"
    >
      <div className="pointer-events-auto flex w-full max-w-sm items-center gap-3 rounded-xl border border-indigo-400/50 bg-[#0b1120]/96 px-4 py-3 text-left shadow-2xl backdrop-blur">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-indigo-400/35 bg-indigo-500/15 text-indigo-300">
          <WifiOff className="h-4 w-4" aria-hidden="true" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold text-indigo-100">{NO_INTERNET_MESSAGE}</p>
          <p className="mt-0.5 text-[11px] leading-relaxed text-slate-300">
            {featureName || 'AI'} requires an active internet connection.
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Dismiss internet unavailable message"
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-800 hover:text-white cursor-pointer"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
};
