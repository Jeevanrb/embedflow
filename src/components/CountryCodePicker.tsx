import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, Search, X } from 'lucide-react';
import { COUNTRY_CODES, type CountryCodeOption } from '../lib/countryCodes';

interface CountryCodePickerProps {
  value: string; // ISO code e.g. 'IN'
  onChange: (option: CountryCodeOption) => void;
}

function flagUrl(iso: string, width: 40 | 80 = 40): string {
  return `https://flagcdn.com/w${width}/${iso.toLowerCase()}.png`;
}

export function CountryCodePicker({ value, onChange }: CountryCodePickerProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const selected = useMemo(
    () => COUNTRY_CODES.find((c) => c.iso === value) ?? COUNTRY_CODES[0],
    [value],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return COUNTRY_CODES;
    return COUNTRY_CODES.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.iso.toLowerCase().includes(q) ||
        c.dialCode.includes(q),
    );
  }, [query]);

  useEffect(() => {
    if (!open) return;
    const timer = window.setTimeout(() => searchInputRef.current?.focus(), 40);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setQuery('');
          setOpen(true);
        }}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`Selected country ${selected.name} ${selected.dialCode}`}
        className="h-11 px-2.5 rounded-xl bg-white/75 border border-indigo-200/80 hover:bg-white hover:border-indigo-300 text-sm text-[#111936] transition-all focus:outline-none focus:bg-white focus:border-[#4338ca] focus:ring-2 focus:ring-[#4338ca]/15 shrink-0 inline-flex items-center gap-2 cursor-pointer"
      >
        <img
          src={flagUrl(selected.iso, 40)}
          srcSet={`${flagUrl(selected.iso, 40)} 1x, ${flagUrl(selected.iso, 80)} 2x`}
          alt=""
          className="w-6 h-4 object-cover rounded-[2px] border border-slate-200/80 shrink-0"
          loading="lazy"
        />
        <span className="font-medium tabular-nums text-[13px] text-[#111936]">
          {selected.dialCode}
        </span>
        <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
      </button>

      {open && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-950/35 backdrop-blur-[2px]"
          onClick={() => setOpen(false)}
          role="presentation"
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Select a Country"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[380px] rounded-2xl bg-white border border-slate-200 shadow-2xl shadow-slate-900/20 overflow-hidden flex flex-col max-h-[520px]"
          >
            {/* Subtle top grabber bar matching clean picker style */}
            <div className="pt-2.5 pb-1 flex justify-center">
              <span className="w-10 h-1 rounded-full bg-slate-200" aria-hidden="true" />
            </div>

            {/* Header */}
            <div className="px-5 pt-1 pb-3 flex items-center justify-between">
              <span className="w-6" aria-hidden="true" />
              <h2 className="text-[16px] font-semibold text-slate-700 tracking-tight">
                Select a Country
              </h2>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close country picker"
                className="w-6 h-6 rounded-full inline-flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            {/* Search bar */}
            <div className="px-5 pb-3 border-b border-slate-100">
              <div className="relative flex items-center">
                <Search className="w-4 h-4 text-slate-300 absolute left-2 pointer-events-none" aria-hidden="true" />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search"
                  className="w-full h-9 pl-8 pr-3 bg-transparent text-sm text-slate-800 placeholder-slate-400 focus:outline-none"
                />
              </div>
            </div>

            {/* Country list */}
            <ul
              role="listbox"
              className="overflow-y-auto flex-1 py-1 divide-y divide-slate-50"
            >
              {filtered.length === 0 ? (
                <li className="px-5 py-8 text-center text-sm text-slate-400">
                  No matching countries
                </li>
              ) : (
                filtered.map((country) => {
                  const isActive = country.iso === selected.iso;
                  return (
                    <li key={country.iso}>
                      <button
                        type="button"
                        role="option"
                        aria-selected={isActive}
                        onClick={() => {
                          onChange(country);
                          setOpen(false);
                        }}
                        className={`w-full px-5 py-3 flex items-center justify-between gap-3 text-left transition-colors cursor-pointer ${
                          isActive
                            ? 'bg-indigo-50/80 text-indigo-900'
                            : 'hover:bg-slate-50 text-slate-700'
                        }`}
                      >
                        <div className="flex items-center gap-3.5 min-w-0">
                          <img
                            src={flagUrl(country.iso, 40)}
                            srcSet={`${flagUrl(country.iso, 40)} 1x, ${flagUrl(country.iso, 80)} 2x`}
                            alt={`${country.name} flag`}
                            className="w-8 h-5 object-cover rounded-[2px] border border-slate-200/80 shadow-xs shrink-0"
                            loading="lazy"
                          />
                          <span className="text-[14px] font-medium truncate">
                            {country.name} ({country.iso})
                          </span>
                        </div>
                        <span className="text-[14px] font-medium text-slate-600 tabular-nums shrink-0">
                          {country.dialCode}
                        </span>
                      </button>
                    </li>
                  );
                })
              )}
            </ul>
          </div>
        </div>
      )}
    </>
  );
}
