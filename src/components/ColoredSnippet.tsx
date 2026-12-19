import React from 'react';

interface ColoredSnippetProps {
  snippet: string;
  className?: string;
}

export function ColoredSnippet({ snippet, className = '' }: ColoredSnippetProps) {
  const lines = snippet.split('\n');

  const renderLine = (line: string) => {
    // Highlight HTML tags, attributes, and string values cleanly on a light IDE card
    const trimmed = line.trim();
    if (trimmed.startsWith('<script')) {
      return (
        <>
          <span className="text-slate-400">&lt;</span>
          <span className="text-indigo-600 font-semibold">script</span>
        </>
      );
    }
    if (trimmed === '></script>' || trimmed === '&gt;&lt;/script&gt;') {
      return (
        <>
          <span className="text-slate-400">&gt;&lt;/</span>
          <span className="text-indigo-600 font-semibold">script</span>
          <span className="text-slate-400">&gt;</span>
        </>
      );
    }
    if (trimmed === 'async') {
      return (
        <>
          {'  '}
          <span className="text-violet-600 font-medium">async</span>
        </>
      );
    }
    const attrMatch = line.match(/^(\s*)([a-zA-Z0-9-]+)=(".*")$/);
    if (attrMatch) {
      return (
        <>
          {attrMatch[1]}
          <span className="text-violet-600 font-medium">{attrMatch[2]}</span>
          <span className="text-slate-400">=</span>
          <span className="text-emerald-700">{attrMatch[3]}</span>
        </>
      );
    }
    return <span className="text-slate-800">{line}</span>;
  };

  return (
    <pre
      className={`p-4 rounded-xl bg-gradient-to-br from-slate-50 via-white to-indigo-50/50 border border-indigo-200/80 text-xs font-mono leading-relaxed overflow-x-auto shadow-inner ${className}`}
    >
      <code>
        {lines.map((line, idx) => (
          <div key={idx}>{renderLine(line)}</div>
        ))}
      </code>
    </pre>
  );
}
