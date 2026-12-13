import { useMemo } from 'react';
import {
  Folder,
  FolderTree,
  Globe2,
  LibraryBig,
  MousePointer2,
  Palette,
  Presentation,
  Sparkles,
} from 'lucide-react';
import type { BrandKit, CursorZone, WorkspaceSummary } from '@fold/core';
import { useApp, type LiveRun } from '../context/AppContext';
import { cx, host } from '../lib/format';

const ZONES: Record<CursorZone, { x: number; y: number; label: string }> = {
  address: { x: 56, y: 8.5, label: 'the address bar' },
  page: { x: 28, y: 46, label: 'the captured page' },
  canvas: { x: 48, y: 48, label: 'the canvas' },
  folder: { x: 8.5, y: 66, label: 'the stage folders' },
  console: { x: 45, y: 88, label: 'the desk console' },
  palette: { x: 66, y: 66, label: 'the palette' },
  brand: { x: 72.5, y: 47, label: 'the brand card' },
  library: { x: 38, y: 82, label: 'the library' },
  studio: { x: 79, y: 82, label: 'the studio' },
};

export function DeskStage({
  run,
  brand,
  workspace,
}: {
  run: LiveRun | null;
  brand?: BrandKit;
  workspace?: WorkspaceSummary;
}) {
  const { slug } = useApp();
  const zone: CursorZone = run?.running ? run.cursor : 'page';
  const position = ZONES[zone] ?? ZONES.page;
  const address = run?.address ?? brand?.website ?? workspace?.description ?? 'fold://workspace';
  const isRunning = Boolean(run?.running);

  const colors = useMemo(() => {
    const list = brand?.visual.colors?.filter((color) => color.hex) ?? [];
    const preferred = ['paper', 'ink', 'accent', 'signal', 'support'];
    const ordered = preferred
      .map((role) => list.find((color) => color.role === role))
      .filter((color): color is NonNullable<typeof color> => Boolean(color));
    return [...ordered, ...list.filter((color) => !ordered.includes(color))].slice(0, 5);
  }, [brand?.visual.colors]);

  return (
    <div className="select-none">
      <div className="overflow-hidden rounded-2xl border-[1.5px] border-espresso bg-espresso shadow-offsetXl">
        {/* Browser chrome */}
        <div className="flex items-center gap-2 px-3 py-2.5">
          <span className="flex gap-1.5">
            <span className="h-2 w-2 rounded-full bg-[#E86A4A]" />
            <span className="h-2 w-2 rounded-full bg-[#F2B03B]" />
            <span className="h-2 w-2 rounded-full bg-[#6FA287]" />
          </span>
          <div
            className={cx(
              'mx-auto flex h-6 w-[62%] items-center gap-1.5 rounded-md border px-2 font-mono text-[8px] tracking-wide transition-all',
              zone === 'address'
                ? 'border-marigold bg-espresso text-bone shadow-[0_0_0_3px_rgba(250,143,33,0.25)]'
                : 'border-bone/15 bg-bone/10 text-bone/50',
            )}
          >
            <span className="h-1.5 w-1.5 rounded-full bg-teal" />
            <span className="truncate">{host(address) || address}</span>
            {isRunning && zone === 'address' && <span className="ml-auto h-1 w-1 animate-pulse rounded-full bg-marigold" />}
          </div>
          <span className="font-mono text-[8px] uppercase tracking-[0.12em] text-bone/35">
            {workspace?.slug ?? slug}
          </span>
        </div>

        {/* Screen */}
        <div className="relative m-1.5 mt-0 overflow-hidden rounded-lg bg-bone" style={{ aspectRatio: '4 / 3.05' }}>
          <div className="absolute inset-0 grid grid-cols-[16%_84%]">
            {/* Folder rail */}
            <div
              className={cx(
                'relative flex flex-col gap-1 border-r border-espresso/10 bg-sand/60 px-1.5 py-3 transition-shadow',
                zone === 'folder' && 'bg-marigold/15 shadow-[inset_0_0_0_2px_#FA8F21]',
              )}
            >
              <div className="mb-2 flex items-center gap-1 px-1">
                <FolderTree className="h-2.5 w-2.5 text-rust" />
                <span className="font-mono text-[5.5px] uppercase tracking-[0.1em] text-espresso/50">stages</span>
              </div>
              {['01 discovery', '02 capture', '03 synthesis', '04 kit', '05 output'].map((item, index) => (
                <div
                  key={item}
                  className={cx(
                    'flex items-center gap-1 rounded px-1 py-[3px] font-mono text-[5.5px] leading-none tracking-[0.02em]',
                    index === 3 ? 'bg-espresso text-bone' : 'text-espresso/55',
                  )}
                >
                  <span className="opacity-40">{String(index + 1).padStart(2, '0')}</span>
                  <span className="truncate">{item.slice(3)}</span>
                </div>
              ))}
              <div className="mt-auto space-y-1">
                <div className="rounded border border-espresso/15 bg-bone/60 px-1 py-1">
                  <p className="font-mono text-[5px] uppercase tracking-wider text-espresso/40">completeness</p>
                  <div className="mt-1 h-[3px] overflow-hidden rounded-full bg-espresso/10">
                    <div
                      className="h-full rounded-full bg-rust"
                      style={{ width: `${brand?.meta.completeness ?? 0}%` }}
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Main surface */}
            <div className="relative overflow-hidden px-3 py-3">
              <div
                className={cx(
                  'relative h-full rounded-md border p-2.5 transition-all',
                  zone === 'page'
                    ? 'border-marigold shadow-[0_0_0_2px_rgba(250,143,33,0.25)]'
                    : 'border-espresso/12',
                  'bg-[#FCF8F0]',
                )}
              >
                <div className="flex items-center justify-between">
                  <span className="font-display text-[13px] italic leading-none text-espresso/80">
                    {brand?.name || 'New brand'}
                  </span>
                  <span className="rounded-full border border-espresso/20 px-1.5 py-[2px] font-mono text-[5px] uppercase tracking-[0.1em] text-espresso/45">
                    {brand?.website ? host(brand.website) : 'capture'}
                  </span>
                </div>

                <div className="mt-3 max-w-[92%]">
                  <p className="font-display text-[15px] leading-[1.04] tracking-[-0.02em] text-espresso">
                    {brand?.oneLiner || 'Give Clerk a URL. It reads the page, keeps the evidence, and builds the kit.'}
                  </p>
                  <div className="mt-2 flex flex-wrap gap-1">
                    {(brand?.keywords ?? ['warm', 'direct', 'useful']).slice(0, 3).map((keyword) => (
                      <span
                        key={keyword}
                        className="rounded-full border border-espresso/15 px-1.5 py-[1px] font-mono text-[4.5px] uppercase tracking-[0.08em] text-espresso/45"
                      >
                        {keyword}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="mt-3 grid grid-cols-3 gap-1">
                  {colors.length > 0 ? (
                    colors.slice(0, 3).map((color) => (
                      <div key={color.hex} className="overflow-hidden rounded-[3px] border border-espresso/10">
                        <div className="h-5" style={{ backgroundColor: color.hex }} />
                        <p className="px-1 py-[2px] font-mono text-[4px] uppercase tracking-wide text-espresso/40">
                          {color.role}
                        </p>
                      </div>
                    ))
                  ) : (
                    ['#F7F2E8', '#B5562A', '#2A1A12'].map((hex) => (
                      <div key={hex} className="h-6 rounded-[3px] border border-espresso/10" style={{ backgroundColor: hex }} />
                    ))
                  )}
                </div>

                <div className="mt-2 grid grid-cols-[1fr_auto] items-end gap-2">
                  <div className="space-y-1">
                    <div className="h-1 w-[80%] rounded-full bg-espresso/10" />
                    <div className="h-1 w-[64%] rounded-full bg-espresso/10" />
                    <div className="h-1 w-[72%] rounded-full bg-espresso/10" />
                  </div>
                  <div className="rounded border border-espresso/20 bg-marigold px-2 py-1 font-mono text-[4.5px] uppercase tracking-[0.08em] text-espresso">
                    capture page
                  </div>
                </div>

                {isRunning && zone === 'page' && (
                  <div className="pointer-events-none absolute inset-x-0 top-0 h-full overflow-hidden">
                    <div className="h-6 w-full bg-gradient-to-b from-transparent via-marigold/25 to-transparent shimmer" />
                  </div>
                )}
              </div>

              {/* Brand card overlay */}
              <div
                className={cx(
                  'absolute bottom-2 right-2 w-[44%] rounded-md border bg-cream px-2 py-1.5 shadow-[2px_2px_0_rgba(42,26,18,0.85)] transition-all',
                  zone === 'brand' ? 'border-marigold shadow-[0_0_0_2px_rgba(250,143,33,0.35),2px_2px_0_rgba(42,26,18,0.85)]' : 'border-espresso/70',
                )}
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[4.5px] uppercase tracking-[0.1em] text-rust">brand kit</span>
                  <span className="font-mono text-[4.5px] text-espresso/45">{brand?.meta.completeness ?? 0}%</span>
                </div>
                <p className="mt-0.5 truncate font-display text-[9px] leading-none">{brand?.name || 'Untitled'}</p>
                <p className="mt-0.5 truncate font-mono text-[4px] leading-tight text-espresso/40">
                  {brand?.tagline || 'A kit, not a mood board.'}
                </p>
              </div>

              {/* Palette strip */}
              <div
                className={cx(
                  'absolute bottom-2 left-2 flex gap-0.5 rounded-full border bg-bone p-[2px] transition-all',
                  zone === 'palette' ? 'border-marigold shadow-[0_0_0_2px_rgba(250,143,33,0.3)]' : 'border-espresso/15',
                )}
              >
                {colors.map((color) => (
                  <span
                    key={color.hex + color.role}
                    className="h-2 w-2 rounded-full border border-espresso/15"
                    style={{ backgroundColor: color.hex }}
                  />
                ))}
              </div>
            </div>
          </div>

          {/* Dock */}
          <div className="absolute inset-x-0 bottom-1.5 flex justify-center">
            <div className="flex items-center gap-1 rounded-full border border-espresso/15 bg-cream/90 px-2 py-1 shadow-sm backdrop-blur">
              {[
                { icon: Globe2, active: ['page', 'address'].includes(zone) },
                { icon: Palette, active: ['brand', 'palette'].includes(zone) },
                { icon: LibraryBig, active: zone === 'library' },
                { icon: Presentation, active: zone === 'studio' },
                { icon: Folder, active: zone === 'folder' },
              ].map(({ icon: Icon, active }, index) => (
                <span
                  key={index}
                  className={cx(
                    'grid h-4 w-4 place-items-center rounded-full',
                    active ? 'bg-espresso text-bone' : 'text-espresso/40',
                  )}
                >
                  <Icon className="h-2 w-2" />
                </span>
              ))}
            </div>
          </div>

          {/* Console ticker */}
          <div
            className={cx(
              'absolute inset-x-10 bottom-7 rounded border px-2 py-1 font-mono text-[5px] tracking-[0.04em] transition-all',
              zone === 'console'
                ? 'border-marigold bg-espresso text-bone'
                : 'border-espresso/10 bg-bone/85 text-espresso/45 backdrop-blur',
            )}
          >
            {isRunning ? (
              <span className="flex items-center gap-1">
                <span className="h-1 w-1 animate-pulse rounded-full bg-marigold" />
                clerk · {ZONES[zone]?.label ?? 'working'}
              </span>
            ) : (
              <span className="flex items-center gap-1">
                <Sparkles className="h-1.5 w-1.5" /> ready · every action lands in the folder
              </span>
            )}
          </div>

          {/* Cursor */}
          <div
            className="desk-cursor pointer-events-none absolute z-30"
            style={{ left: `${position.x}%`, top: `${position.y}%` }}
          >
            <div className={cx(isRunning ? 'animate-pulse' : 'idle-cursor')}>
              <MousePointer2 className="h-5 w-5 -rotate-[8deg] fill-espresso text-bone drop-shadow-md" strokeWidth={1.5} />
              <span className="ml-4 mt-0.5 inline-flex items-center gap-1 rounded-full border border-espresso/20 bg-bone/95 px-1.5 py-[2px] font-mono text-[5px] uppercase tracking-[0.12em] text-espresso/70 shadow-sm backdrop-blur">
                <span className={cx('h-1 w-1 rounded-full', isRunning ? 'bg-marigold' : 'bg-teal')} />
                clerk
              </span>
            </div>
          </div>
        </div>
      </div>

      <div className="mt-2.5 flex items-center justify-between px-1">
        <p className="font-mono text-[9px] uppercase tracking-[0.14em] text-muted">
          Cursor · {ZONES[zone]?.label ?? 'the desk'}
        </p>
        <p className="flex items-center gap-1 font-mono text-[9px] uppercase tracking-[0.14em] text-muted">
          <span className={cx('h-1.5 w-1.5 rounded-full', isRunning ? 'animate-pulse bg-marigold' : 'bg-teal')} />
          {isRunning ? 'live' : 'at rest'}
        </p>
      </div>
    </div>
  );
}
