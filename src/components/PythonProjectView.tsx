import { useMemo, useState } from 'react';
import JSZip from 'jszip';
import {
  BookOpen,
  Check,
  Copy,
  Download,
  FileCode2,
  FileText,
  FolderArchive,
  Play,
  Terminal,
} from 'lucide-react';
import {
  buildPythonProjectFiles,
  PYTHON_VIVA_CONCEPTS,
} from '../data/pythonProject';
import type { Medicine, PythonProjectFile, Sale } from '../types';
import {
  computeDashboardMetrics,
  formatDateIN,
  formatINR,
  getExpiryBucket,
  getStockHealth,
  triggerTextDownload,
} from '../utils/inventory';

interface PythonProjectViewProps {
  medicines: Medicine[];
  sales: Sale[];
}

const PYTHON_KEYWORDS = new Set([
  'from',
  'import',
  'as',
  'class',
  'def',
  'return',
  'if',
  'elif',
  'else',
  'for',
  'in',
  'while',
  'break',
  'continue',
  'try',
  'except',
  'finally',
  'with',
  'raise',
  'not',
  'and',
  'or',
  'is',
  'True',
  'False',
  'None',
]);

function renderPythonLine(line: string) {
  const trimmed = line.trimStart();
  if (trimmed.startsWith('#')) {
    return <span className="text-[#789688] italic">{line}</span>;
  }

  const tokens: { text: string; className: string }[] = [];
  const regex = /("""[\s\S]*?"""|"[^"\\]*(?:\\.[^"\\]*)*"|'[^'\\]*(?:\\.[^'\\]*)*'|#.*$|\b[A-Za-z_][A-Za-z0-9_]*\b|\b\d+(?:\.\d+)?\b)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(line)) !== null) {
    if (match.index > lastIndex) {
      tokens.push({ text: line.slice(lastIndex, match.index), className: 'text-[#DCECE3]' });
    }
    const word = match[0];
    if (word.startsWith('#')) {
      tokens.push({ text: word, className: 'text-[#789688] italic' });
    } else if (word.startsWith('"') || word.startsWith("'")) {
      tokens.push({ text: word, className: 'text-[#8EE0B0]' });
    } else if (PYTHON_KEYWORDS.has(word)) {
      tokens.push({ text: word, className: 'text-[#6EE7B7] font-medium' });
    } else if (/^\d/.test(word)) {
      tokens.push({ text: word, className: 'text-[#F6C886]' });
    } else {
      tokens.push({ text: word, className: 'text-[#DCECE3]' });
    }
    lastIndex = match.index + word.length;
  }

  if (lastIndex < line.length) {
    tokens.push({ text: line.slice(lastIndex), className: 'text-[#DCECE3]' });
  }

  if (tokens.length === 0) return ' ';
  return tokens.map((token, idx) => (
    <span key={idx} className={token.className}>
      {token.text}
    </span>
  ));
}

function formatCliTable(items: Medicine[]): string {
  if (items.length === 0) return 'No medicines matched your filter.';
  const header = `${'ID'.padEnd(9)} | ${'Name'.padEnd(24)} | ${'Batch'.padEnd(8)} | ${'Qty'.padStart(4)} | ${'Price'.padStart(10)} | ${'GST'.padStart(4)} | ${'Expiry'.padEnd(10)} | Status`;
  const lines = [header, '-'.repeat(header.length)];
  for (const m of items) {
    const stock = getStockHealth(m).replace('_', ' ');
    const exp = getExpiryBucket(m.expiryDate);
    const status = exp !== 'valid' ? `${stock} / ${exp}` : stock;
    lines.push(
      `${m.medicineId.padEnd(9)} | ${m.name.slice(0, 24).padEnd(24)} | ${m.batchNumber.padEnd(8)} | ${String(m.quantity).padStart(4)} | ${formatINR(m.sellingPrice).padStart(10)} | ${`${m.gstPercent}%`.padStart(4)} | ${formatDateIN(m.expiryDate).padEnd(10)} | ${status}`
    );
  }
  return lines.join('\n');
}

export function PythonProjectView({ medicines, sales }: PythonProjectViewProps) {
  const files = useMemo(() => buildPythonProjectFiles(medicines), [medicines]);
  const [selectedName, setSelectedName] = useState<string>('main.py');
  const [mode, setMode] = useState<'code' | 'viva' | 'cli'>('code');
  const [copied, setCopied] = useState(false);
  const [zipping, setZipping] = useState(false);
  const [cliInput, setCliInput] = useState('python3 main.py report');
  const [terminalLog, setTerminalLog] = useState<
    { id: string; command: string; output: string; isError?: boolean }[]
  >([
    {
      id: 'init',
      command: 'python3 main.py report',
      output: (() => {
        const m = computeDashboardMetrics(medicines, sales);
        return [
          'RxShelf Financial & Stock Summary (Live Web State Preview)',
          '----------------------------------------------------------',
          `Total Medicines     : ${m.totalMedicines}`,
          `Total Units         : ${m.totalUnits}`,
          `Purchase Value      : ${formatINR(m.purchaseStockValue)}`,
          `Selling Value       : ${formatINR(m.sellingStockValue)}`,
          `Today's Sales       : ${formatINR(m.todaySales)} (${m.todayInvoiceCount} bills)`,
          `This Month Revenue  : ${formatINR(m.monthlyRevenue)} (${m.monthlyInvoiceCount} bills)`,
          `Low / Out of Stock  : ${m.lowStockCount} low, ${m.outOfStockCount} out`,
          `Expired / <=30/60/90: ${m.expiredCount} exp, ${m.expiring30Count} / ${m.expiring60Count} / ${m.expiring90Count}`,
        ].join('\n');
      })(),
    },
  ]);

  const activeFile: PythonProjectFile =
    files.find((f) => f.name === selectedName) ?? files[0];

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(activeFile.content);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard may be unavailable inside restricted iframes
    }
  };

  const handleDownloadSingle = () => {
    const mime =
      activeFile.language === 'csv'
        ? 'text/csv;charset=utf-8'
        : activeFile.language === 'markdown'
          ? 'text/markdown;charset=utf-8'
          : 'text/plain;charset=utf-8';
    const baseName = activeFile.name.split('/').pop() ?? activeFile.name;
    triggerTextDownload(baseName, activeFile.content, mime);
  };

  const handleDownloadZip = async () => {
    setZipping(true);
    try {
      const zip = new JSZip();
      for (const file of files) {
        zip.file(file.path, file.content);
      }
      const blob = await zip.generateAsync({ type: 'blob' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'rxshelf_python_backend.zip';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    } finally {
      setZipping(false);
    }
  };

  const runCliPreview = (raw: string) => {
    const trimmed = raw.trim();
    if (!trimmed) return;
    if (trimmed === 'clear') {
      setTerminalLog([]);
      return;
    }

    const stripped = trimmed
      .replace(/^python3?\s+main\.py\s*/, '')
      .replace(/^python3?\s+/, '')
      .trim();
    const parts = stripped.split(/\s+/);
    const cmd = (parts[0] ?? 'help').toLowerCase();

    let output = '';
    let isError = false;

    if (cmd === 'list') {
      output = formatCliTable(medicines);
    } else if (cmd === 'alerts') {
      const expired = medicines.filter((m) => getExpiryBucket(m.expiryDate) === 'expired');
      const d30 = medicines.filter((m) => getExpiryBucket(m.expiryDate) === '30d');
      const d60 = medicines.filter((m) => getExpiryBucket(m.expiryDate) === '60d');
      const d90 = medicines.filter((m) => getExpiryBucket(m.expiryDate) === '90d');
      const low = medicines.filter((m) => getStockHealth(m) === 'low_stock');
      const out = medicines.filter((m) => getStockHealth(m) === 'out_of_stock');
      const sections: string[] = [];
      if (expired.length) sections.push(`Expired Batches (${expired.length})\n${formatCliTable(expired)}`);
      if (out.length) sections.push(`Out of Stock (${out.length})\n${formatCliTable(out)}`);
      if (low.length) sections.push(`Low Stock (${low.length})\n${formatCliTable(low)}`);
      if (d30.length) sections.push(`Expiring Within 30 Days (${d30.length})\n${formatCliTable(d30)}`);
      if (d60.length) sections.push(`Expiring Within 31-60 Days (${d60.length})\n${formatCliTable(d60)}`);
      if (d90.length) sections.push(`Expiring Within 61-90 Days (${d90.length})\n${formatCliTable(d90)}`);
      output = sections.join('\n\n') || 'All batches are healthy.';
    } else if (cmd === 'report') {
      const m = computeDashboardMetrics(medicines, sales);
      output = [
        'RxShelf Financial & Stock Summary',
        '----------------------------------',
        `Total Medicines     : ${m.totalMedicines}`,
        `Total Units         : ${m.totalUnits}`,
        `Purchase Value      : ${formatINR(m.purchaseStockValue)}`,
        `Selling Value       : ${formatINR(m.sellingStockValue)}`,
        `Today's Sales       : ${formatINR(m.todaySales)} (${m.todayInvoiceCount} bills)`,
        `This Month Revenue  : ${formatINR(m.monthlyRevenue)} (${m.monthlyInvoiceCount} bills)`,
        `Low / Out of Stock  : ${m.lowStockCount} low, ${m.outOfStockCount} out`,
        `Expired / <=30/60/90: ${m.expiredCount} exp, ${m.expiring30Count} / ${m.expiring60Count} / ${m.expiring90Count}`,
      ].join('\n');
    } else if (cmd === 'search') {
      const term = parts.slice(1).join(' ').toLowerCase();
      if (!term) {
        output = 'Usage: python3 main.py search <term>';
        isError = true;
      } else {
        const matches = medicines.filter(
          (m) =>
            m.name.toLowerCase().includes(term) ||
            m.medicineId.toLowerCase().includes(term) ||
            m.batchNumber.toLowerCase().includes(term) ||
            m.supplierName.toLowerCase().includes(term)
        );
        output = formatCliTable(matches);
      }
    } else if (cmd === 'help') {
      output = [
        'Preview commands (read-only simulation against web demo data):',
        '  python3 main.py list',
        '  python3 main.py alerts',
        '  python3 main.py report',
        '  python3 main.py search Dolo',
        '  clear',
        '',
        'For real SQLite execution, download the ZIP and run locally:',
        '  cd python_backend && python3 main.py seed && python3 main.py',
        '  python3 -m unittest discover -s tests -v',
      ].join('\n');
    } else {
      output = `Command '${trimmed}' is available in the local Python CLI. Type 'help' for preview commands.`;
      isError = true;
    }

    setTerminalLog((prev) => [
      ...prev,
      { id: `${Date.now()}-${Math.random()}`, command: trimmed, output, isError },
    ]);
  };

  const lines = activeFile.content.split('\n');

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-ink">
            Python + SQLite Backend
          </h1>
          <p className="mt-1 text-sm text-ink-muted">
            Standalone college mini-project source files in <span className="font-mono">python_backend/</span> with zero external dependencies.
          </p>
        </div>

        <button
          type="button"
          onClick={handleDownloadZip}
          disabled={zipping}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-accent rounded-lg hover:bg-accent-hover disabled:opacity-60 cursor-pointer whitespace-nowrap shrink-0"
        >
          <FolderArchive className="w-4 h-4" />
          {zipping ? 'Creating ZIP...' : 'Download Python ZIP'}
        </button>
      </div>

      {/* Clear architecture separation notice */}
      <div className="bg-accent-soft border border-accent/20 rounded-xl px-4 py-3 text-xs text-ink-secondary">
        <span className="font-semibold text-accent">Storage Separation: </span>
        This web dashboard uses browser <span className="font-mono">localStorage</span> as an instant interactive demo. The actual persistent relational database (<span className="font-mono">Suppliers</span>, <span className="font-mono">Medicines</span>, <span className="font-mono">Sales</span>, <span className="font-mono">Sale_Items</span>) lives in the standalone Python + SQLite backend (<span className="font-mono">python_backend/database.py</span>) shown below.
      </div>

      {/* Mode tabs */}
      <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-surface-muted border border-line rounded-lg">
        <button
          type="button"
          onClick={() => setMode('code')}
          className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
            mode === 'code' ? 'bg-surface text-ink shadow-xs' : 'text-ink-secondary hover:text-ink'
          }`}
        >
          <FileCode2 className="w-3.5 h-3.5" />
          Source Files ({files.length})
        </button>
        <button
          type="button"
          onClick={() => setMode('viva')}
          className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
            mode === 'viva' ? 'bg-surface text-ink shadow-xs' : 'text-ink-secondary hover:text-ink'
          }`}
        >
          <BookOpen className="w-3.5 h-3.5" />
          14 Python Concepts (Viva Guide)
        </button>
        <button
          type="button"
          onClick={() => setMode('cli')}
          className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
            mode === 'cli' ? 'bg-surface text-ink shadow-xs' : 'text-ink-secondary hover:text-ink'
          }`}
        >
          <Terminal className="w-3.5 h-3.5" />
          CLI Output Preview
        </button>
      </div>

      {mode === 'code' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <aside className="lg:col-span-4 xl:col-span-3 bg-surface border border-line rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-line font-mono text-xs font-semibold text-ink">
              python_backend/
            </div>
            <nav className="divide-y divide-line">
              {files.map((file) => {
                const active = file.name === activeFile.name;
                return (
                  <button
                    key={file.name}
                    type="button"
                    onClick={() => {
                      setSelectedName(file.name);
                      setCopied(false);
                    }}
                    className={`w-full text-left px-4 py-2.5 transition-colors cursor-pointer ${
                      active ? 'bg-accent-soft' : 'hover:bg-surface-muted/50'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      {file.language === 'python' ? (
                        <FileCode2 className={`w-3.5 h-3.5 shrink-0 ${active ? 'text-accent' : 'text-ink-muted'}`} />
                      ) : (
                        <FileText className={`w-3.5 h-3.5 shrink-0 ${active ? 'text-accent' : 'text-ink-muted'}`} />
                      )}
                      <span className={`font-mono text-xs font-medium truncate ${active ? 'text-accent' : 'text-ink'}`}>
                        {file.name}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11px] leading-snug text-ink-muted pl-5">
                      {file.summary}
                    </p>
                  </button>
                );
              })}
            </nav>
          </aside>

          <section className="lg:col-span-8 xl:col-span-9 bg-[#0F1E18] border border-[#1E352B] rounded-xl overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-b border-[#1E352B] bg-[#0B1712]">
              <div className="min-w-0">
                <div className="font-mono text-xs font-medium text-[#E5F2EB] truncate">
                  {activeFile.path}
                </div>
                <div className="text-[11px] text-[#7D9B8D] tabular-nums mt-0.5">
                  {lines.length} lines · {activeFile.summary}
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleCopy}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-[#D6E8DE] bg-[#162B22] border border-[#254437] rounded-md hover:bg-[#1D372C] cursor-pointer whitespace-nowrap"
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-[#6EE7B7]" /> : <Copy className="w-3.5 h-3.5" />}
                  {copied ? 'Copied' : 'Copy'}
                </button>
                <button
                  type="button"
                  onClick={handleDownloadSingle}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-[#D6E8DE] bg-[#162B22] border border-[#254437] rounded-md hover:bg-[#1D372C] cursor-pointer whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download
                </button>
              </div>
            </div>

            <div className="overflow-auto max-h-[600px] py-3">
              <pre className="font-mono text-xs leading-5">
                <code>
                  {lines.map((line, index) => (
                    <div key={index} className="flex hover:bg-white/[0.03] px-4">
                      <span className="w-9 shrink-0 select-none text-right pr-4 text-[#4B6B5D] tabular-nums">
                        {index + 1}
                      </span>
                      <span className="whitespace-pre text-[#DCECE3]">
                        {activeFile.language === 'python' ? renderPythonLine(line) : line || ' '}
                      </span>
                    </div>
                  ))}
                </code>
              </pre>
            </div>
          </section>
        </div>
      )}

      {mode === 'viva' && (
        <section className="bg-surface border border-line rounded-xl overflow-hidden shadow-[0_1px_2px_rgba(15,31,24,0.03)]">
          <div className="px-5 py-4 border-b border-line">
            <h2 className="text-base font-semibold text-ink">
              Academic Python Concepts Demonstrated (14 / 14)
            </h2>
            <p className="text-xs text-ink-muted mt-0.5">
              Click any file name to jump directly to its real working implementation inside <span className="font-mono">python_backend/</span>.
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-line bg-surface-muted/60 text-xs font-medium text-ink-muted">
                  <th className="py-2.5 pl-5 pr-3 w-12">#</th>
                  <th className="py-2.5 px-3">Concept</th>
                  <th className="py-2.5 px-3">Source File</th>
                  <th className="py-2.5 px-3">Where Used</th>
                  <th className="py-2.5 pl-3 pr-5">How It Works</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {PYTHON_VIVA_CONCEPTS.map((item) => (
                  <tr key={item.number} className="hover:bg-surface-muted/40">
                    <td className="py-3 pl-5 pr-3 font-mono text-xs text-ink-muted tabular-nums">
                      {String(item.number).padStart(2, '0')}
                    </td>
                    <td className="py-3 px-3 font-medium text-ink whitespace-nowrap">
                      {item.concept}
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedName(item.file);
                          setMode('code');
                        }}
                        className="font-mono text-xs text-accent hover:underline cursor-pointer"
                      >
                        {item.file}
                      </button>
                    </td>
                    <td className="py-3 px-3 font-mono text-xs text-ink-secondary">
                      {item.location}
                    </td>
                    <td className="py-3 pl-3 pr-5 text-xs text-ink-secondary">
                      {item.explanation}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {mode === 'cli' && (
        <section className="bg-[#0F1E18] border border-[#1E352B] rounded-xl overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-b border-[#1E352B] bg-[#0B1712]">
            <div>
              <div className="text-xs font-mono font-medium text-[#E5F2EB]">
                Read-Only CLI Output Preview (Web State)
              </div>
              <div className="text-[11px] text-[#7D9B8D] mt-0.5">
                Simulates <span className="font-mono">python_backend/main.py</span> formatting in INR. Download ZIP for live SQLite persistence.
              </div>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {['list', 'alerts', 'report', 'search Dolo', 'help'].map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => runCliPreview(`python3 main.py ${c}`)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-mono text-[#CFE6DA] bg-[#162B22] border border-[#254437] rounded-md hover:bg-[#1F3A2F] cursor-pointer"
                >
                  <Play className="w-2.5 h-2.5" />
                  {c}
                </button>
              ))}
            </div>
          </div>

          <div className="p-4 space-y-4 font-mono text-xs min-h-[300px] max-h-[460px] overflow-y-auto">
            {terminalLog.map((entry) => (
              <div key={entry.id} className="space-y-1">
                <div className="text-[#6EE7B7]">
                  <span className="text-[#648275] mr-2">$</span>
                  {entry.command}
                </div>
                <pre
                  className={`whitespace-pre-wrap leading-5 pl-4 ${
                    entry.isError ? 'text-[#F59A9A]' : 'text-[#DCECE3]'
                  }`}
                >
                  {entry.output}
                </pre>
              </div>
            ))}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              runCliPreview(cliInput);
              setCliInput('');
            }}
            className="flex items-center gap-2 px-4 py-3 border-t border-[#1E352B] bg-[#0B1712]"
          >
            <span className="font-mono text-xs text-[#6EE7B7]">$</span>
            <input
              type="text"
              value={cliInput}
              onChange={(e) => setCliInput(e.target.value)}
              placeholder="python3 main.py list"
              className="flex-1 bg-transparent font-mono text-xs text-[#E5F2EB] placeholder:text-[#5B776A] focus:outline-none"
            />
            <button
              type="submit"
              className="px-3 py-1.5 text-xs font-medium text-white bg-accent hover:bg-accent-hover rounded-md cursor-pointer"
            >
              Run
            </button>
          </form>
        </section>
      )}
    </div>
  );
}
