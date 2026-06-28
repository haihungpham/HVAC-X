import React from "react";

interface ReportPanelProps {
  report: string | null;
}

export default function ReportPanel({ report }: ReportPanelProps) {
  if (!report) {
    return (
      <div className="bg-white border border-zinc-200 rounded-lg p-5 shadow-sm min-h-[300px] flex items-center justify-center text-center">
        <div className="text-zinc-400 max-w-sm space-y-2">
          <svg className="mx-auto h-8 w-8 text-zinc-300" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
          </svg>
          <h3 className="text-sm font-semibold text-zinc-700">Engineering Brief Not Generated</h3>
          <p className="text-xs">
            Trigger layout optimization in the panel above. The Report Agent will compile a thermodynamic review of the selected design.
          </p>
        </div>
      </div>
    );
  }

  // A lightweight custom parser to render basic markdown elements safely without dependencies
  const parseMarkdown = (text: string) => {
    const lines = text.split("\n");
    let inTable = false;
    let tableHeaders: string[] = [];
    let tableRows: string[][] = [];

    const elements: React.ReactNode[] = [];

    const parseInline = (line: string): React.ReactNode[] => {
      // Split bold (**), code (`), and variables ($)
      const parts: React.ReactNode[] = [];
      let currentText = "";
      let i = 0;

      while (i < line.length) {
        if (line.startsWith("**", i)) {
          if (currentText) {
            parts.push(currentText);
            currentText = "";
          }
          const end = line.indexOf("**", i + 2);
          if (end !== -1) {
            parts.push(<strong key={`b-${i}`} className="font-semibold text-zinc-900">{line.substring(i + 2, end)}</strong>);
            i = end + 2;
          } else {
            currentText += "**";
            i += 2;
          }
        } else if (line.startsWith("`", i)) {
          if (currentText) {
            parts.push(currentText);
            currentText = "";
          }
          const end = line.indexOf("`", i + 1);
          if (end !== -1) {
            parts.push(<code key={`c-${i}`} className="px-1.5 py-0.5 rounded bg-zinc-100 text-zinc-800 font-mono text-[11px] border border-zinc-200">{line.substring(i + 1, end)}</code>);
            i = end + 1;
          } else {
            currentText += "`";
            i += 1;
          }
        } else if (line.startsWith("$_", i) || line.startsWith("$", i)) {
          // Simple LaTeX variable matching
          if (currentText) {
            parts.push(currentText);
            currentText = "";
          }
          const startSymbol = line.startsWith("$_", i) ? "$_" : "$";
          const end = line.indexOf("$", i + startSymbol.length);
          if (end !== -1) {
            const mathVal = line.substring(i + startSymbol.length, end);
            parts.push(<span key={`m-${i}`} className="font-serif italic text-zinc-800">{mathVal}</span>);
            i = end + 1;
          } else {
            currentText += startSymbol;
            i += startSymbol.length;
          }
        } else {
          currentText += line[i];
          i++;
        }
      }
      if (currentText) {
        parts.push(currentText);
      }
      return parts;
    };

    lines.forEach((line, idx) => {
      const trimmed = line.trim();

      // Table parsing
      if (trimmed.startsWith("|")) {
        inTable = true;
        const cells = trimmed
          .split("|")
          .map((c) => c.trim())
          .filter((_, idx, arr) => idx > 0 && idx < arr.length - 1);
        
        // Skip separator lines like | --- | --- |
        if (cells.every((c) => c.startsWith("-"))) {
          return;
        }

        if (tableHeaders.length === 0) {
          tableHeaders = cells;
        } else {
          tableRows.push(cells);
        }
        return;
      } else if (inTable) {
        // We exited table block, render the table
        elements.push(
          <div key={`table-${idx}`} className="my-4 overflow-x-auto border border-zinc-200 rounded-md">
            <table className="min-w-full divide-y divide-zinc-200 text-left text-xs bg-white">
              <thead className="bg-zinc-50 font-semibold text-zinc-600">
                <tr>
                  {tableHeaders.map((h, i) => (
                    <th key={i} className="px-4 py-2 border-b border-zinc-200">{parseInline(h)}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 text-zinc-700">
                {tableRows.map((row, ri) => (
                  <tr key={ri} className="hover:bg-zinc-50">
                    {row.map((cell, ci) => (
                      <td key={ci} className="px-4 py-2 border-b border-zinc-100">{parseInline(cell)}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );
        // Reset states
        inTable = false;
        tableHeaders = [];
        tableRows = [];
      }

      if (trimmed === "") {
        return;
      }

      if (trimmed.startsWith("# ")) {
        elements.push(
          <h1 key={idx} className="text-xl font-bold text-zinc-900 border-b border-zinc-200 pb-2 mt-6 mb-4">
            {parseInline(trimmed.substring(2))}
          </h1>
        );
      } else if (trimmed.startsWith("## ")) {
        elements.push(
          <h2 key={idx} className="text-base font-semibold text-zinc-900 mt-5 mb-3">
            {parseInline(trimmed.substring(3))}
          </h2>
        );
      } else if (trimmed.startsWith("### ")) {
        elements.push(
          <h3 key={idx} className="text-sm font-semibold text-zinc-800 mt-4 mb-2">
            {parseInline(trimmed.substring(4))}
          </h3>
        );
      } else if (trimmed.startsWith("* ") || trimmed.startsWith("- ")) {
        elements.push(
          <div key={idx} className="flex items-start space-x-2 my-1 text-xs pl-2 text-zinc-700">
            <span className="text-zinc-400 mt-1">•</span>
            <div className="flex-1">{parseInline(trimmed.substring(2))}</div>
          </div>
        );
      } else if (trimmed === "---") {
        elements.push(<hr key={idx} className="border-zinc-200 my-5" />);
      } else {
        elements.push(
          <p key={idx} className="text-xs text-zinc-600 leading-relaxed my-2">
            {parseInline(trimmed)}
          </p>
        );
      }
    });

    // Check if table remains at end
    if (inTable && tableHeaders.length > 0) {
      elements.push(
        <div key="table-end" className="my-4 overflow-x-auto border border-zinc-200 rounded-md">
          <table className="min-w-full divide-y divide-zinc-200 text-left text-xs bg-white">
            <thead className="bg-zinc-50 font-semibold text-zinc-600">
              <tr>
                {tableHeaders.map((h, i) => (
                  <th key={i} className="px-4 py-2 border-b border-zinc-200">{parseInline(h)}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100 text-zinc-700">
              {tableRows.map((row, ri) => (
                <tr key={ri} className="hover:bg-zinc-50">
                  {row.map((cell, ci) => (
                    <td key={ci} className="px-4 py-2 border-b border-zinc-100">{parseInline(cell)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    }

    return elements;
  };

  return (
    <div className="bg-white border border-zinc-200 rounded-lg p-6 shadow-sm space-y-4">
      <div>
        <h2 className="text-base font-semibold text-zinc-900">Report Agent Explainable Summary</h2>
        <p className="text-xs text-zinc-500 mt-1">
          Review the thermodynamically grounded reasoning and physics calculations explaining trade-offs.
        </p>
      </div>

      <div className="border border-zinc-200 rounded-md bg-zinc-50 p-5 max-h-[500px] overflow-y-auto font-sans leading-relaxed">
        <div className="prose prose-zinc max-w-none">
          {parseMarkdown(report)}
        </div>
      </div>
    </div>
  );
}
