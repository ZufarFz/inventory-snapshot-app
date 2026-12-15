import React, { useEffect, useState } from 'react';

interface DateTagAutocompleteProps {
  label: string;
  required?: boolean;
  placeholder?: string;
  value: string;
  refreshToken: number;
  onChange: (value: string) => void;
  inputClassName?: string;
}

export const DateTagAutocomplete: React.FC<DateTagAutocompleteProps> = ({
  label,
  required = false,
  placeholder = 'Ketik tanggal (mis. 20261210)...',
  value,
  refreshToken,
  onChange,
  inputClassName = 'w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none',
}) => {
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);

  useEffect(() => {
    const q = value.trim();
    if (!showSuggestions || q === '') {
      if (q === '') {
        setSuggestions([]);
      }
      return;
    }

    const timer = setTimeout(async () => {
      const list = await window.electronAPI.searchFileDateTags(q);
      setSuggestions(list);
    }, 350);

    return () => clearTimeout(timer);
  }, [value, showSuggestions, refreshToken]);

  return (
    <div className="relative">
      <label className="mb-1 block text-xs font-medium text-slate-600">
        {label} {required && <span className="text-rose-600">*</span>}
      </label>
      <input
        type="text"
        required={required}
        placeholder={placeholder}
        value={value}
        onFocus={() => setShowSuggestions(true)}
        onBlur={() => {
          setTimeout(() => setShowSuggestions(false), 180);
        }}
        onChange={(e) => {
          onChange(e.target.value);
          setShowSuggestions(true);
        }}
        className={inputClassName}
      />
      {showSuggestions && value.trim() !== '' && suggestions.length > 0 && (
        <div className="absolute z-20 mt-1 max-h-48 w-full overflow-y-auto rounded-lg border border-slate-200 bg-white shadow-lg">
          {suggestions.map((tag) => (
            <button
              key={tag}
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                onChange(tag);
                setShowSuggestions(false);
              }}
              className="block w-full px-3 py-1.5 text-left font-mono text-xs text-slate-700 hover:bg-blue-50 hover:text-blue-700"
            >
              {tag}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
