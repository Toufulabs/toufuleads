import { useEffect, useMemo, useState } from 'react';
import { Star } from 'lucide-react';
import StagePill, { STAGE_CONFIG } from './StagePill';
import { useLocale } from '../i18n/LocaleContext';

const PIPELINE_STAGES = ['cold', 'warm', 'hot'];

function buildGroupedColumns(leads) {
    const groups = { cold: [], warm: [], hot: [] };
    leads.forEach((item) => {
        const key = groups[item.status] ? item.status : 'cold';
        groups[key].push(item);
    });
    return groups;
}

export default function PipelineBoard({
    pipelineLeads = [],
    onCardClick,
    onStageChange,
    onReorder,
}) {
    const { t } = useLocale();
    const [mobileStage, setMobileStage] = useState('cold');
    const [canDrag, setCanDrag] = useState(false);
    const [draggingId, setDraggingId] = useState(null);
    const [dropTarget, setDropTarget] = useState(null);

    useEffect(() => {
        if (typeof window === 'undefined' || !window.matchMedia) return undefined;
        const mq = window.matchMedia('(min-width: 1024px) and (hover: hover) and (pointer: fine)');
        const sync = () => setCanDrag(mq.matches);
        sync();
        mq.addEventListener('change', sync);
        return () => mq.removeEventListener('change', sync);
    }, []);

    const groupedPipeline = useMemo(
        () => buildGroupedColumns(pipelineLeads),
        [pipelineLeads],
    );

    const executeDrop = (draggedId, targetStage, targetLeadId = null, position = 'end') => {
        let sourceStage = null;
        let draggedLead = null;

        for (const stage of PIPELINE_STAGES) {
            const found = groupedPipeline[stage].find((item) => item.id === draggedId);
            if (found) {
                sourceStage = stage;
                draggedLead = found;
                break;
            }
        }

        if (!draggedLead || !sourceStage) return;
        if (targetLeadId === draggedId && sourceStage === targetStage) return;

        const previousTargetIds = groupedPipeline[targetStage].map((item) => item.id);
        const destinationList = groupedPipeline[targetStage].filter((item) => item.id !== draggedId);

        let insertIndex = destinationList.length;
        if (targetLeadId !== null) {
            const foundIndex = destinationList.findIndex((item) => item.id === targetLeadId);
            if (foundIndex !== -1) {
                insertIndex = position === 'before' ? foundIndex : foundIndex + 1;
            }
        }

        destinationList.splice(insertIndex, 0, { ...draggedLead, status: targetStage });
        const nextOrderedIds = destinationList.map((item) => item.id);

        if (
            sourceStage === targetStage &&
            previousTargetIds.length === nextOrderedIds.length &&
            previousTargetIds.every((id, idx) => id === nextOrderedIds[idx])
        ) {
            return;
        }

        if (onReorder) {
            onReorder(draggedId, targetStage, nextOrderedIds);
        } else if (sourceStage !== targetStage) {
            onStageChange(draggedId, targetStage);
        }
    };

    const updateDropTarget = (next) => {
        setDropTarget((prev) => {
            if (
                prev?.stageKey === next?.stageKey &&
                prev?.leadId === next?.leadId &&
                prev?.position === next?.position
            ) {
                return prev;
            }
            return next;
        });
    };

    return (
        <div className="mt-5">
            {/* Mobile / Tablet Stage Switcher (touch-friendly alternative to side-by-side DnD) */}
            <div className="mb-3 grid grid-cols-3 gap-1.5 rounded-full border border-black/[0.06] bg-white p-1 shadow-[0_6px_20px_rgba(0,0,0,0.03)] dark:border-white/[0.08] dark:bg-[#161719] lg:hidden">
                {PIPELINE_STAGES.map((stageKey) => {
                    const cfg = STAGE_CONFIG[stageKey];
                    const count = groupedPipeline[stageKey]?.length ?? 0;
                    const active = mobileStage === stageKey;
                    return (
                        <button
                            key={stageKey}
                            type="button"
                            onClick={() => setMobileStage(stageKey)}
                            className={`inline-flex items-center justify-center gap-1.5 rounded-full px-2.5 py-1.5 text-xs transition-all cursor-pointer ${
                                active
                                    ? 'bg-[#191919] font-medium text-white shadow-[0_2px_8px_rgba(0,0,0,0.12)] dark:bg-[#F4F4F2] dark:text-[#111214]'
                                    : 'text-[#6B6B66] hover:text-[#191919] dark:text-[#8E8E93] dark:hover:text-[#F4F4F2]'
                            }`}
                        >
                            <span
                                className={`h-1.5 w-1.5 rounded-full ${
                                    active ? 'bg-white dark:bg-[#111214]' : cfg.dotClass
                                }`}
                            />
                            <span>{cfg.label}</span>
                            <span
                                className={`font-mono text-[10.5px] ${
                                    active
                                        ? 'text-white/75 dark:text-[#111214]/70'
                                        : 'text-[#9A9A9A] dark:text-[#71717A]'
                                }`}
                            >
                                {count}
                            </span>
                        </button>
                    );
                })}
            </div>

            <section className="grid gap-5 lg:grid-cols-3">
                {PIPELINE_STAGES.map((stageKey) => {
                    const cfg = STAGE_CONFIG[stageKey];
                    const items = groupedPipeline[stageKey] || [];
                    const isColumnHighlighted =
                        canDrag && dropTarget?.stageKey === stageKey && draggingId !== null;
                    const isEndDrop =
                        canDrag &&
                        dropTarget?.stageKey === stageKey &&
                        dropTarget?.position === 'end' &&
                        draggingId !== null;
                    const isMobileVisible = mobileStage === stageKey;

                    return (
                        <div
                            key={stageKey}
                            onDragOver={
                                canDrag
                                    ? (e) => {
                                          e.preventDefault();
                                          e.dataTransfer.dropEffect = 'move';
                                          updateDropTarget({
                                              stageKey,
                                              leadId: null,
                                              position: 'end',
                                          });
                                      }
                                    : undefined
                            }
                            onDragLeave={
                                canDrag
                                    ? (e) => {
                                          if (!e.currentTarget.contains(e.relatedTarget)) {
                                              setDropTarget((prev) =>
                                                  prev?.stageKey === stageKey ? null : prev,
                                              );
                                          }
                                      }
                                    : undefined
                            }
                            onDrop={
                                canDrag
                                    ? (e) => {
                                          e.preventDefault();
                                          const rawId =
                                              e.dataTransfer.getData('text/plain') || draggingId;
                                          const leadId = Number(rawId);
                                          setDropTarget(null);
                                          setDraggingId(null);
                                          if (leadId) {
                                              executeDrop(leadId, stageKey, null, 'end');
                                          }
                                      }
                                    : undefined
                            }
                            className={`${
                                isMobileVisible ? 'flex' : 'hidden'
                            } lg:flex min-w-0 flex-col rounded-[24px] sm:rounded-[28px] border p-4 transition-all duration-200 min-h-[260px] lg:h-[calc(100vh-192px)] lg:min-h-[460px] ${
                                isColumnHighlighted
                                    ? 'border-black/20 bg-[#F8F8F7] shadow-[0_20px_54px_rgba(0,0,0,0.07)] ring-1 ring-black/[0.05] dark:border-white/25 dark:bg-[#1B1C20] dark:shadow-[0_20px_54px_rgba(0,0,0,0.5)] dark:ring-white/[0.06]'
                                    : 'border-black/[0.05] bg-white/90 shadow-[0_18px_50px_rgba(0,0,0,0.04)] dark:border-white/[0.08] dark:bg-[#161719]/95 dark:shadow-[0_18px_50px_rgba(0,0,0,0.35)]'
                            }`}
                        >
                            <div className="mb-2.5 flex shrink-0 items-center justify-between px-2">
                                <div className="flex items-center gap-2">
                                    <span className={`h-2 w-2 rounded-full ${cfg.dotClass}`} />
                                    <span className="font-serif text-lg text-[#191919] dark:text-[#F4F4F2]">
                                        {cfg.label}
                                    </span>
                                </div>
                                <span className="font-mono text-xs text-[#9A9A9A] dark:text-[#71717A]">{items.length}</span>
                            </div>

                            {items.length === 0 ? (
                                <div
                                    className={`flex flex-1 items-center justify-center rounded-2xl border border-dashed text-xs transition-colors ${
                                        isColumnHighlighted
                                            ? 'border-black/20 bg-white/70 text-[#5B5B5B] dark:border-white/20 dark:bg-white/[0.04] dark:text-[#A1A1AA]'
                                            : 'border-transparent text-[#A0A0A0] dark:text-[#71717A]'
                                    }`}
                                >
                                    {t.dashboard.emptyColumn}
                                </div>
                            ) : (
                                <div className="wabi-scroll flex-1 divide-y divide-black/[0.045] dark:divide-white/[0.06] overflow-x-hidden overflow-y-auto overscroll-contain pb-14">
                                    {items.map((lead) => {
                                        const isDragging = draggingId === lead.id;
                                        const showBeforeLine =
                                            canDrag &&
                                            draggingId !== lead.id &&
                                            dropTarget?.stageKey === stageKey &&
                                            dropTarget?.leadId === lead.id &&
                                            dropTarget?.position === 'before';
                                        const showAfterLine =
                                            canDrag &&
                                            draggingId !== lead.id &&
                                            dropTarget?.stageKey === stageKey &&
                                            dropTarget?.leadId === lead.id &&
                                            dropTarget?.position === 'after';

                                        return (
                                            <div
                                                key={lead.id}
                                                draggable={canDrag}
                                                onDragStart={
                                                    canDrag
                                                        ? (e) => {
                                                              e.dataTransfer.setData(
                                                                  'text/plain',
                                                                  String(lead.id),
                                                              );
                                                              e.dataTransfer.effectAllowed = 'move';
                                                              setDraggingId(lead.id);
                                                          }
                                                        : undefined
                                                }
                                                onDragEnd={
                                                    canDrag
                                                        ? () => {
                                                              setDraggingId(null);
                                                              setDropTarget(null);
                                                          }
                                                        : undefined
                                                }
                                                onDragOver={
                                                    canDrag
                                                        ? (e) => {
                                                              e.preventDefault();
                                                              e.stopPropagation();
                                                              e.dataTransfer.dropEffect = 'move';
                                                              const rect =
                                                                  e.currentTarget.getBoundingClientRect();
                                                              const pos =
                                                                  e.clientY <
                                                                  rect.top + rect.height / 2
                                                                      ? 'before'
                                                                      : 'after';
                                                              updateDropTarget({
                                                                  stageKey,
                                                                  leadId: lead.id,
                                                                  position: pos,
                                                              });
                                                          }
                                                        : undefined
                                                }
                                                onDrop={
                                                    canDrag
                                                        ? (e) => {
                                                              e.preventDefault();
                                                              e.stopPropagation();
                                                              const rawId =
                                                                  e.dataTransfer.getData(
                                                                      'text/plain',
                                                                  ) || draggingId;
                                                              const draggedId = Number(rawId);
                                                              const rect =
                                                                  e.currentTarget.getBoundingClientRect();
                                                              const pos =
                                                                  e.clientY <
                                                                  rect.top + rect.height / 2
                                                                      ? 'before'
                                                                      : 'after';
                                                              setDropTarget(null);
                                                              setDraggingId(null);
                                                              if (draggedId) {
                                                                  executeDrop(
                                                                      draggedId,
                                                                      stageKey,
                                                                      lead.id,
                                                                      pos,
                                                                  );
                                                              }
                                                          }
                                                        : undefined
                                                }
                                                onClick={() => onCardClick(lead.id)}
                                                className={`group relative rounded-2xl px-2 py-2.5 transition-colors cursor-pointer lg:cursor-grab lg:active:cursor-grabbing ${
                                                    isDragging
                                                        ? 'opacity-35 scale-[0.985] bg-zinc-100 dark:bg-white/[0.08]'
                                                        : 'hover:bg-zinc-50/85 dark:hover:bg-white/[0.04]'
                                                }`}
                                            >
                                                {showBeforeLine && (
                                                    <div
                                                        aria-hidden="true"
                                                        className="pointer-events-none absolute top-0 left-2 right-2 z-20 flex -translate-y-1/2 items-center"
                                                    >
                                                        <span className="h-1.5 w-1.5 rounded-full bg-[#191919] dark:bg-[#F4F4F2]" />
                                                        <span className="h-[2px] flex-1 rounded-full bg-[#191919] dark:bg-[#F4F4F2]" />
                                                    </div>
                                                )}

                                                <div className="flex min-w-0 items-start justify-between gap-2.5">
                                                    <span className="min-w-0 flex-1 truncate text-[13.5px] font-medium text-[#191919] dark:text-[#F4F4F2]">
                                                        {lead.name}
                                                    </span>
                                                    {lead.rating !== null &&
                                                        lead.rating !== undefined && (
                                                            <span className="inline-flex shrink-0 items-center gap-1 pt-0.5 text-[11px] text-[#7D7D7D] dark:text-[#A1A1AA]">
                                                                <Star className="h-2.5 w-2.5 fill-amber-400 text-amber-400" />
                                                                {Number(lead.rating).toFixed(1)}
                                                            </span>
                                                        )}
                                                </div>

                                                <div className="mt-1 flex min-h-[26px] min-w-0 items-center justify-between gap-2 text-[11px]">
                                                    {lead.phone_wa ? (
                                                        <span className="min-w-0 truncate font-mono text-emerald-700 dark:text-emerald-400">
                                                            {lead.phone_wa}
                                                        </span>
                                                    ) : (
                                                        <span className="min-w-0 truncate text-[#9A9A9A] dark:text-[#71717A]">
                                                            {lead.category ||
                                                                lead.campaign?.name ||
                                                                '—'}
                                                        </span>
                                                    )}

                                                    <div
                                                        className="flex shrink-0 items-center"
                                                        onClick={(e) => e.stopPropagation()}
                                                    >
                                                        <StagePill
                                                            revealOnGroupHover
                                                            value={lead.status}
                                                            onChange={(status) =>
                                                                onStageChange(lead.id, status)
                                                            }
                                                        />
                                                    </div>
                                                </div>

                                                {showAfterLine && (
                                                    <div
                                                        aria-hidden="true"
                                                        className="pointer-events-none absolute bottom-0 left-2 right-2 z-20 flex translate-y-1/2 items-center"
                                                    >
                                                        <span className="h-1.5 w-1.5 rounded-full bg-[#191919] dark:bg-[#F4F4F2]" />
                                                        <span className="h-[2px] flex-1 rounded-full bg-[#191919] dark:bg-[#F4F4F2]" />
                                                    </div>
                                                )}
                                            </div>
                                        );
                                    })}

                                    {isEndDrop && (
                                        <div
                                            aria-hidden="true"
                                            className="pointer-events-none mx-2 mt-1 flex items-center"
                                        >
                                            <span className="h-1.5 w-1.5 rounded-full bg-[#191919] dark:bg-[#F4F4F2]" />
                                            <span className="h-[2px] flex-1 rounded-full bg-[#191919] dark:bg-[#F4F4F2]" />
                                        </div>
                                    )}
                                </div>
                            )}
                        </div>
                    );
                })}
            </section>
        </div>
    );
}
