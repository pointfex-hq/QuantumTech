import React from 'react';

interface AdminSwitchProps {
  label: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (checked: boolean) => void;
}

export const AdminSwitch: React.FC<AdminSwitchProps> = ({ label, checked, disabled, onChange }) => (
  <button
    type="button"
    role="switch"
    aria-label={label}
    aria-checked={checked}
    disabled={disabled}
    onClick={() => onChange(!checked)}
    className={`inline-flex h-6 w-11 shrink-0 items-center rounded-full p-0.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-quantum/50 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 ${
      checked ? 'bg-quantum' : 'bg-slate-300'
    }`}
  >
    <span
      aria-hidden="true"
      className={`pointer-events-none block h-5 w-5 rounded-full bg-white shadow-sm transition-transform motion-reduce:transition-none ${
        checked ? 'translate-x-5' : 'translate-x-0'
      }`}
    />
  </button>
);
