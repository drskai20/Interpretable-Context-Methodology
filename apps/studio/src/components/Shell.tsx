import { useEffect, useRef, useState, type ReactNode } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  ArrowUpRight,
  ChevronDown,
  Command as CommandIcon,
  Download,
  FolderTree,
  LibraryBig,
  Menu,
  Palette,
  Plus,
  Presentation,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { exportUrl } from '../lib/api';
import { cx, percent, pluralize, timeAgo } from '../lib/format';
import { Logo, LogoMark } from './Logo';
import { CompletenessRing, Modal, Spinner, Toasts } from './ui';

const NAV = [
  { to: '/', label: 'Desk', icon: CommandIcon, end: true },
  { to: '/brand', label: 'Brand kit', icon: Palette },
  { to: '/library', label: 'Library', icon: LibraryBig },
  { to: '/studio', label: 'Studio', icon: Presentation },
  { to: '/method', label: 'The folder', icon: FolderTree },
];

const PAGE_TITLES: Record<string, string> = {
  '/': 'The desk',
  '/brand': 'Brand kit',
  '/library': 'Library',
  '/studio': 'Studio',
  '/method': 'The folder',
};

const SUGGESTIONS = [
  'Scrape https://www.blaze.ai and build the brand kit',
  'Create a new folder for a coffee brand called Northstar',
  'Make a 10-slide brand deck for a prospective client',
  'Draft a proposal for a new retainer client',
  'What proof do we have for Search?',
];

function usePageTitle(): string {
  const { pathname } = useLocation();
  if (pathname.startsWith('/brand')) return 'Brand kit';
  if (pathname.startsWith('/library')) return 'Library';
  if (pathname.startsWith('/studio')) return 'Studio';
  if (pathname.startsWith('/method')) return 'The folder';
  return 'The desk';
}

function MiniRunDock() {
  const { run } = useApp();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  if (!run?.running || pathname === '/') return null;
  const done = run.steps.filter((step) => step.status === 'done').length;
  const active = run.steps.find((step) => step.status === 'running');
  return (
    <button
      type="button"
      onClick={() => navigate('/')}
      className="fixed bottom-24 left-4 z-[70] flex items-center gap-3 rounded-full border-[1.5px] border-espresso bg-cream px-3.5 py-2.5 text-left shadow-offset animate-fade-up sm:left-6 lg:bottom-6"
    >
      <span className="relative grid h-7 w-7 place-items-center rounded-full bg-espresso text-bone">
        <Sparkles className="h-3.5 w-3.5" />
        <span className="absolute -right-0.5 -top-0.5 h-2 w-2 animate-pulse rounded-full border border-cream bg-marigold" />
      </span>
      <span>
        <span className="block font-mono text-[9px] uppercase tracking-[0.12em] text-rust">
          Clerk is working · {done}/{run.steps.length || '—'}
        </span>
        <span className="block max-w-[210px] truncate text-[12px] font-medium">
          {active?.title ?? 'Reading the workspace'}
        </span>
      </span>
      <ArrowUpRight className="h-3.5 w-3.5 text-espresso/65" />
    </button>
  );
}

function WorkspaceMenu({
  open,
  onClose,
  onCreate,
}: {
  open: boolean;
  onClose: () => void;
  onCreate: () => void;
}) {
  const { workspaces, slug, setSlug } = useApp();
  if (!open) return null;
  return (
    <>
      <button type="button" aria-label="Close menu" className="fixed inset-0 z-30 cursor-default" onClick={onClose} />
      <div className="absolute left-0 right-0 top-[calc(100%+8px)] z-40 overflow-hidden rounded-xl border-[1.5px] border-espresso bg-bone text-espresso shadow-offset animate-fade-up">
        <p className="border-b border-espresso/10 px-3 py-2 font-mono text-[9px] uppercase tracking-[0.14em] text-muted">
          Workspaces
        </p>
        <div className="max-h-64 overflow-y-auto">
          {workspaces.map((workspace) => (
            <button
              key={workspace.slug}
              type="button"
              onClick={() => {
                setSlug(workspace.slug);
                onClose();
              }}
              className={cx(
                'flex w-full items-center gap-2.5 px-3 py-2.5 text-left transition-colors hover:bg-espresso/5',
                workspace.slug === slug && 'bg-espresso/5',
              )}
            >
              <span
                className="grid h-7 w-7 shrink-0 place-items-center rounded-md border border-espresso/20 font-display text-sm italic"
                style={{ backgroundColor: `${workspace.accent ?? '#B5562A'}22` }}
              >
                {workspace.name.slice(0, 1)}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[12.5px] font-medium">{workspace.name}</span>
                <span className="block font-mono text-[8.5px] uppercase tracking-[0.1em] text-muted">
                  {workspace.completeness}% · {pluralize(workspace.sources, 'source')}
                </span>
              </span>
              {workspace.slug === slug && <span className="h-1.5 w-1.5 rounded-full bg-teal" />}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => {
            onClose();
            onCreate();
          }}
          className="flex w-full items-center gap-2 border-t border-espresso/10 px-3 py-2.5 text-[12px] font-medium text-rust hover:bg-rust/5"
        >
          <Plus className="h-3.5 w-3.5" /> New workspace
        </button>
      </div>
    </>
  );
}

function CreateWorkspaceModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { createWorkspace, toast } = useApp();
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) {
      setName('');
      setDescription('');
    }
  }, [open]);

  const submit = async () => {
    if (!name.trim()) return;
    setSaving(true);
    try {
      await createWorkspace(name.trim(), description.trim() || undefined);
      onClose();
      navigate('/brand?interview=1');
    } catch (error) {
      toast({ tone: 'error', title: 'Could not create the workspace', message: (error as Error).message });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="sm"
      title={
        <span>
          A new <em className="italic text-rust">folder</em>
        </span>
      }
      subtitle="Five numbered stages, an AGENT.md, an interview, and a blank brand kit. Everything editable."
      footer={
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="btn-ghost px-4 py-2 text-[12px]">
            Cancel
          </button>
          <button
            type="button"
            onClick={submit}
            disabled={!name.trim() || saving}
            className="btn-primary px-4 py-2 text-[12px]"
          >
            {saving ? <Spinner /> : <Plus className="h-3.5 w-3.5" />} Create workspace
          </button>
        </div>
      }
    >
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
        className="space-y-4"
      >
        <div>
          <label className="label mb-1.5 block" htmlFor="ws-name">
            Name
          </label>
          <input
            id="ws-name"
            autoFocus
            className="field"
            placeholder="Northstar Coffee"
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        </div>
        <div>
          <label className="label mb-1.5 block" htmlFor="ws-description">
            One line about the brand <span className="normal-case tracking-normal opacity-50">(optional)</span>
          </label>
          <textarea
            id="ws-description"
            className="field resize-none"
            rows={2}
            placeholder="A neighborhood roaster for people who take their mornings seriously."
            value={description}
            onChange={(event) => setDescription(event.target.value)}
          />
        </div>
        <p className="rounded-lg border border-espresso/10 bg-bone/70 px-3 py-2 text-[11px] leading-relaxed text-muted">
          Fold writes the workspace to <span className="font-mono text-[10px] text-espresso/70">./workspaces/{name.trim() ? name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') : 'your-brand'}</span> and opens the interview.
        </p>
      </form>
    </Modal>
  );
}

function CommandPalette({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { startRun, workspace, slug, run } = useApp();
  const navigate = useNavigate();
  const [command, setCommand] = useState('');
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (open) {
      setCommand('');
      window.setTimeout(() => textareaRef.current?.focus(), 60);
    }
  }, [open]);

  const submit = () => {
    if (!command.trim() || run?.running) return;
    onClose();
    navigate('/');
    void startRun(command.trim());
  };

  return (
    <Modal open={open} onClose={onClose} size="lg" title={undefined} subtitle={undefined}>
      <div className="-mx-1">
        <div className="flex items-center justify-between border-b border-espresso/12 pb-3">
          <div className="flex items-center gap-2">
            <span className="grid h-6 w-6 place-items-center rounded-full bg-espresso text-bone">
              <Sparkles className="h-3 w-3" />
            </span>
            <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-muted">Ask Clerk</span>
          </div>
          <span className="chip">{workspace?.name ?? slug}</span>
        </div>
        <textarea
          ref={textareaRef}
          value={command}
          onChange={(event) => setCommand(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
              event.preventDefault();
              submit();
            }
            if (event.key === 'Enter' && !event.shiftKey) {
              event.preventDefault();
              submit();
            }
          }}
          rows={3}
          placeholder="Tell Clerk what to do…"
          className="mt-4 w-full resize-none border-0 bg-transparent font-display text-[26px] leading-[1.12] tracking-[-0.02em] text-espresso placeholder:text-espresso/25 focus:outline-none sm:text-[30px]"
        />
        <div className="mt-4 flex flex-wrap gap-1.5">
          {SUGGESTIONS.map((suggestion) => (
            <button
              key={suggestion}
              type="button"
              onClick={() => setCommand(suggestion)}
              className="rounded-full border border-espresso/15 bg-bone px-2.5 py-1 text-left font-mono text-[9.5px] tracking-tight text-espresso/60 transition-colors hover:border-espresso/40 hover:text-espresso"
            >
              {suggestion}
            </button>
          ))}
        </div>
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-espresso/12 pt-3">
          <p className="max-w-md text-[10.5px] leading-relaxed text-muted">
            Clerk captures pages, writes folders, and drafts deliverables. It only fetches the URLs you name.
          </p>
          <button
            type="button"
            onClick={submit}
            disabled={!command.trim() || run?.running}
            className="btn-primary px-4 py-2 text-[12px]"
          >
            {run?.running ? <Spinner /> : <Sparkles className="h-3.5 w-3.5" />}
            {run?.running ? 'Clerk is busy' : 'Send to the desk'}
            <span className="kbd border-bone/30 bg-bone/10 text-bone/70">⌘↵</span>
          </button>
        </div>
      </div>
    </Modal>
  );
}

function MobileMenu({
  open,
  onClose,
  onCreate,
  onCommand,
}: {
  open: boolean;
  onClose: () => void;
  onCreate: () => void;
  onCommand: () => void;
}) {
  const { workspace, workspaces, slug, setSlug, brand } = useApp();
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[65] lg:hidden">
      <button type="button" aria-label="Close menu" className="absolute inset-0 bg-espresso/50 backdrop-blur-sm" onClick={onClose} />
      <div className="grain absolute inset-y-0 left-0 flex w-[86%] max-w-sm flex-col border-r-[1.5px] border-espresso bg-espresso text-bone">
        <div className="flex items-center justify-between border-b border-bone/10 px-5 py-4">
          <Logo />
          <button type="button" onClick={onClose} className="grid h-9 w-9 place-items-center rounded-full border border-bone/20">
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="px-4 py-4">
          <div className="flex items-center justify-between rounded-xl border border-bone/15 bg-bone/5 p-3">
            <div className="flex items-center gap-3">
              <span className="grid h-9 w-9 place-items-center rounded-lg border border-bone/20 bg-bone/10 font-display text-lg italic">
                {(workspace?.name ?? 'F').slice(0, 1)}
              </span>
              <div>
                <p className="text-[13px] font-medium">{workspace?.name ?? 'Workspace'}</p>
                <p className="font-mono text-[9px] uppercase tracking-[0.1em] text-bone/45">
                  {brand?.meta.completeness ?? 0}% complete
                </p>
              </div>
            </div>
            <button type="button" onClick={onCreate} className="grid h-8 w-8 place-items-center rounded-full border border-bone/20 text-bone/70">
              <Plus className="h-3.5 w-3.5" />
            </button>
          </div>
          {workspaces.length > 1 && (
            <div className="mt-2 space-y-0.5">
              {workspaces
                .filter((item) => item.slug !== slug)
                .map((item) => (
                  <button
                    key={item.slug}
                    type="button"
                    onClick={() => {
                      setSlug(item.slug);
                      onClose();
                    }}
                    className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-[12px] text-bone/55 hover:bg-bone/5 hover:text-bone"
                  >
                    <span>{item.name}</span>
                    <span className="font-mono text-[9px]">{item.completeness}%</span>
                  </button>
                ))}
            </div>
          )}
        </div>
        <nav className="space-y-1 px-3">
          {NAV.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              onClick={onClose}
              className={({ isActive }) => cx('nav-item', isActive && 'nav-item-active')}
            >
              <Icon className="h-4 w-4" strokeWidth={1.7} />
              {label}
            </NavLink>
          ))}
        </nav>
        <div className="mt-auto space-y-3 px-4 pb-8">
          <button
            type="button"
            onClick={() => {
              onClose();
              onCommand();
            }}
            className="flex w-full items-center justify-center gap-2 rounded-full border border-bone/25 bg-bone px-4 py-2.5 text-[12px] font-medium text-espresso"
          >
            <Sparkles className="h-3.5 w-3.5" /> Ask Clerk
          </button>
          <p className="text-center font-mono text-[8.5px] uppercase tracking-[0.18em] text-bone/30">
            Local-first · folder-native
          </p>
        </div>
      </div>
    </div>
  );
}

export function Shell({ children }: { children: ReactNode }) {
  const {
    workspace,
    brand,
    health,
    slug,
    run,
    booting,
    bootError,
    refreshAll,
    toast,
  } = useApp();
  const pageTitle = usePageTitle();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const [workspaceMenu, setWorkspaceMenu] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setPaletteOpen(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    setMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, [pathname]);

  const completeness = brand?.meta.completeness ?? workspace?.completeness ?? 0;

  return (
    <div className="min-h-screen">
      <div className="lg:grid lg:grid-cols-[264px_minmax(0,1fr)]">
        {/* Desktop rail */}
        <aside className="grain sticky top-0 z-40 hidden h-screen flex-col overflow-hidden border-r-[1.5px] border-espresso bg-espresso text-bone lg:flex">
          <div className="border-b border-bone/10 px-6 py-5">
            <Logo />
          </div>

          <div className="relative px-4 pt-4">
            <button
              type="button"
              onClick={() => setWorkspaceMenu((open) => !open)}
              className="flex w-full items-center gap-3 rounded-xl border border-bone/15 bg-bone/[0.06] p-2.5 text-left transition-colors hover:bg-bone/10"
            >
              <span
                className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-bone/25 font-display text-lg italic"
                style={{ backgroundColor: `${workspace?.accent ?? '#B5562A'}33` }}
              >
                {(workspace?.name ?? 'F').slice(0, 1)}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[13px] font-medium">{workspace?.name ?? 'Workspace'}</span>
                <span className="block font-mono text-[8.5px] uppercase tracking-[0.12em] text-bone/45">
                  {workspace?.kind ?? 'brand'} · {pluralize(workspace?.sources ?? 0, 'source')}
                </span>
              </span>
              <ChevronDown className={cx('h-3.5 w-3.5 text-bone/40 transition-transform', workspaceMenu && 'rotate-180')} />
            </button>
            <WorkspaceMenu open={workspaceMenu} onClose={() => setWorkspaceMenu(false)} onCreate={() => setCreateOpen(true)} />
          </div>

          <nav className="mt-6 space-y-0.5 px-3">
            <p className="mb-2 px-3 font-mono text-[8.5px] uppercase tracking-[0.2em] text-bone/30">Workspace</p>
            {NAV.slice(0, 4).map(({ to, label, icon: Icon, end }) => (
              <NavLink
                key={to}
                to={to}
                end={end}
                className={({ isActive }) => cx('nav-item', isActive && 'nav-item-active')}
              >
                <Icon className="h-[17px] w-[17px]" strokeWidth={1.7} />
                {label}
                {to === '/brand' && brand?.gaps.length ? (
                  <span className="ml-auto rounded-full bg-rust px-1.5 py-0.5 font-mono text-[8px] text-bone">
                    {brand.gaps.length}
                  </span>
                ) : null}
              </NavLink>
            ))}
            <p className="mb-2 mt-6 px-3 font-mono text-[8.5px] uppercase tracking-[0.2em] text-bone/30">Method</p>
            {NAV.slice(4).map(({ to, label, icon: Icon }) => (
              <NavLink
                key={to}
                to={to}
                className={({ isActive }) => cx('nav-item', isActive && 'nav-item-active')}
              >
                <Icon className="h-[17px] w-[17px]" strokeWidth={1.7} />
                {label}
              </NavLink>
            ))}
          </nav>

          <div className="mt-auto space-y-3 border-t border-bone/10 px-4 py-4">
            <div className="rounded-xl border border-bone/12 bg-bone/[0.04] px-3 py-2.5">
              <div className="flex items-center justify-between">
                <span className="font-mono text-[8.5px] uppercase tracking-[0.14em] text-bone/40">Kit completeness</span>
                <span className="font-mono text-[10px] text-marigold">{percent(completeness)}%</span>
              </div>
              <div className="mt-2 h-1 overflow-hidden rounded-full bg-bone/10">
                <div className="h-full rounded-full bg-marigold transition-all duration-700" style={{ width: `${percent(completeness)}%` }} />
              </div>
              <button
                type="button"
                onClick={() => navigate('/brand?interview=1')}
                className="mt-2 flex items-center gap-1 font-mono text-[9px] uppercase tracking-[0.1em] text-bone/50 hover:text-bone"
              >
                Finish the interview <ArrowUpRight className="h-2.5 w-2.5" />
              </button>
            </div>
            <div className="flex items-center justify-between">
              <a
                href={exportUrl(slug)}
                className="flex items-center gap-1.5 font-mono text-[9px] uppercase tracking-[0.1em] text-bone/50 transition-colors hover:text-bone"
              >
                <Download className="h-3 w-3" /> Export kit
              </a>
              <span className="flex items-center gap-1.5 font-mono text-[8px] uppercase tracking-[0.12em] text-bone/60">
                <span className={cx('h-1.5 w-1.5 rounded-full', health ? 'bg-[#74A98A]' : 'bg-rust')} />
                {health?.model.configured ? 'model' : 'local'}
              </span>
            </div>
            <p className="font-mono text-[8px] uppercase tracking-[0.16em] text-bone/20">
              Fold · v{health?.version ?? '0.1.0'}
            </p>
          </div>
        </aside>

        <div className="flex min-h-screen min-w-0 flex-col">
          {/* Topbar */}
          <header className="sticky top-0 z-30 border-b border-espresso/10 bg-bone/85 backdrop-blur-md">
            <div className="flex items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:px-8">
              <div className="flex min-w-0 items-center gap-3">
                <button
                  type="button"
                  onClick={() => setMenuOpen(true)}
                  className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-espresso/20 lg:hidden"
                  aria-label="Open menu"
                >
                  <Menu className="h-4 w-4" />
                </button>
                <div className="flex min-w-0 items-center gap-2 font-mono text-[9.5px] uppercase tracking-[0.12em] text-muted">
                  <span className="hidden truncate sm:inline">{workspace?.name ?? 'Fold'}</span>
                  <span className="hidden opacity-40 sm:inline">/</span>
                  <span className="truncate text-espresso/80">{pageTitle}</span>
                </div>
                {run?.running && (
                  <span className="hidden items-center gap-1.5 rounded-full border border-marigold/50 bg-marigold/10 px-2 py-1 font-mono text-[8.5px] uppercase tracking-[0.1em] text-espresso/70 sm:flex">
                    <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-marigold" /> Clerk working
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => refreshAll()}
                  className="hidden font-mono text-[9px] uppercase tracking-[0.12em] text-muted transition-colors hover:text-espresso sm:block"
                >
                  Refresh
                </button>
                <button
                  type="button"
                  onClick={() => setPaletteOpen(true)}
                  className="btn-outline gap-2 px-3 py-2 text-[11.5px] normal-case tracking-normal"
                >
                  <Search className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Ask Clerk</span>
                  <span className="kbd hidden sm:inline">⌘K</span>
                </button>
                <button
                  type="button"
                  onClick={() => navigate('/brand?interview=1')}
                  className="relative grid h-9 w-9 place-items-center rounded-full border-[1.5px] border-espresso bg-cream text-espresso shadow-offset-sm"
                  aria-label={`Open brand interview — ${percent(completeness)}% complete`}
                >
                  <CompletenessRing value={completeness} size={34} stroke={3} showLabel={false} />
                  <span className="absolute inset-0 grid place-items-center font-mono text-[7.5px] font-medium">
                    {percent(completeness)}
                  </span>
                </button>
              </div>
            </div>
          </header>

          <main className="flex-1 px-4 pb-28 pt-6 sm:px-6 sm:pt-8 lg:px-8 lg:pb-16">
            {booting ? (
              <div className="mx-auto flex max-w-6xl flex-col gap-4 py-10">
                <div className="skeleton h-5 w-32" />
                <div className="skeleton h-12 w-2/3" />
                <div className="skeleton h-40 w-full" />
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="skeleton h-56" />
                  <div className="skeleton h-56" />
                </div>
              </div>
            ) : bootError && !workspace ? (
              <div className="mx-auto max-w-xl rounded-2xl border-[1.5px] border-rust/40 bg-cream p-6 shadow-offset">
                <LogoMark className="h-10 w-10 text-espresso" />
                <h1 className="display mt-4 text-3xl">The desk is closed.</h1>
                <p className="mt-2 text-[13px] leading-relaxed text-muted">{bootError}</p>
                <div className="mt-4 rounded-lg bg-espresso p-3 font-mono text-[11px] text-bone">
                  <p>$ pnpm dev</p>
                  <p className="text-bone/50"># API on :8787 · studio on :5173</p>
                </div>
                <button type="button" onClick={() => window.location.reload()} className="btn-primary mt-4 px-4 py-2 text-[12px]">
                  Try again
                </button>
              </div>
            ) : (
              children
            )}
          </main>

          <footer className="hidden border-t border-espresso/10 px-8 py-4 lg:block">
            <div className="flex items-center justify-between font-mono text-[8.5px] uppercase tracking-[0.14em] text-muted">
              <span>Local-first · folder-native · open source</span>
              <span className="flex items-center gap-3">
                <span className={`inline-flex items-center gap-1.5 ${health?.ok ? 'text-teal' : 'text-rust'}`}>
                  <span className={`h-1 w-1 rounded-full ${health?.ok ? 'bg-teal' : 'bg-rust'}`} />
                  API {health?.ok ? 'connected' : 'offline'}
                </span>
                <span>{health?.model.configured ? `${health.model.provider} · ${health.model.model}` : 'local router'}</span>
              </span>
            </div>
          </footer>
        </div>
      </div>

      {/* Mobile bottom nav */}
      <nav className="fixed inset-x-0 bottom-0 z-50 border-t border-espresso/15 bg-bone/95 backdrop-blur-md lg:hidden safe-bottom">
        <div className="mx-auto grid max-w-md grid-cols-5">
          {NAV.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                cx(
                  'flex flex-col items-center gap-1 px-1 py-2.5 font-mono text-[8px] uppercase tracking-[0.06em] transition-colors',
                  isActive ? 'text-rust' : 'text-espresso/65',
                )
              }
            >
              <Icon className="h-[18px] w-[18px]" strokeWidth={1.6} />
              <span className="truncate">{label}</span>
            </NavLink>
          ))}
        </div>
      </nav>

      <MobileMenu
        open={menuOpen}
        onClose={() => setMenuOpen(false)}
        onCreate={() => setCreateOpen(true)}
        onCommand={() => setPaletteOpen(true)}
      />
      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} />
      <CreateWorkspaceModal open={createOpen} onClose={() => setCreateOpen(false)} />
      <MiniRunDock />
      <Toasts />
    </div>
  );
}
