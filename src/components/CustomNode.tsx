import React from 'react';
import { Handle, Position } from '@xyflow/react';
import { Network, Activity, Settings, Database, Columns, GitMerge, FileText, Pin, ChevronDown, ChevronRight } from 'lucide-react';
import { cn } from '../utils';
import { motion } from 'motion/react';

const iconMap: Record<string, React.ElementType> = {
  orchestrator: Network,
  workflow: Activity,
  execution_unit: Settings,
  process: GitMerge,
  dataset: Database,
  column: Columns,
  transformation: FileText,
};

const colorMap: Record<string, string> = {
  orchestrator: 'bg-indigo-50 border-indigo-200 text-indigo-950',
  workflow: 'bg-emerald-50 border-emerald-200 text-emerald-950',
  execution_unit: 'bg-amber-50 border-amber-200 text-amber-950',
  process: 'bg-rose-50 border-rose-200 text-rose-950',
  dataset: 'bg-blue-50 border-blue-200 text-blue-950',
  column: 'bg-cyan-50 border-cyan-200 text-cyan-950',
  transformation: 'bg-fuchsia-50 border-fuchsia-200 text-fuchsia-950',
};

export const CustomNode = ({ data, targetPosition = Position.Left, sourcePosition = Position.Right }: any) => {
  const Icon = iconMap[data.type] || Activity;
  const colors = colorMap[data.type] || colorMap['execution_unit'];

  let interactionClasses = "opacity-100";
  const state = data.interactiveState;

  if (state === 'dimmed') {
    interactionClasses = "opacity-25 grayscale saturate-50 scale-98";
  } else if (state === 'hovered') {
    interactionClasses = "opacity-100 ring-2 ring-indigo-500 ring-offset-2 scale-[1.03] shadow-md z-50";
  } else if (state === 'upstream') {
    interactionClasses = "opacity-100 ring-2 ring-amber-500 ring-offset-2 shadow-amber-100 shadow-md";
  } else if (state === 'downstream') {
    interactionClasses = "opacity-100 ring-2 ring-blue-500 ring-offset-2 shadow-blue-100 shadow-md";
  } else if (state === 'anchored_path') {
    interactionClasses = "opacity-100 ring-3 ring-amber-400 ring-offset-2 shadow-lg shadow-amber-100 animate-pulse bg-gradient-to-tr from-amber-50/50 to-white/90";
  } else if (state === 'anchor_node') {
    interactionClasses = "opacity-100 ring-3 ring-indigo-600 border-indigo-400 ring-offset-2 shadow-xl shadow-indigo-100 scale-102 bg-gradient-to-tr from-indigo-50/50 to-white/90";
  }

  const isPinned = data.isPinned || false;

  return (
    <div 
      className={cn(
        "px-4 py-3 rounded-lg shadow-xs w-[280px] transition-[border-color,background-color,box-shadow,ring] duration-300 cursor-pointer relative group border",
        data.selected ? "ring-2 ring-slate-400 ring-offset-2" : "",
        data.hiddenBySearch ? "opacity-20 grayscale scale-95 pointer-events-none" : data.faded ? "opacity-40" : interactionClasses,
        colors
      )}
      onClick={() => data.onClick?.(data)}
    >
      <Handle type="target" position={targetPosition} className="w-2.5 h-2.5 !bg-slate-400" />
      
      {/* Floating Action Buttons */}
      <div className="absolute top-2.5 right-2 px-1 py-0.5 space-x-1.5 opacity-0 group-hover:opacity-100 transition-opacity bg-neutral-900/95 backdrop-blur-xs rounded-md shadow-lg z-50 flex items-center select-none" onClick={(e) => e.stopPropagation()}>
        <button
          onClick={() => data.onTogglePin?.(data.id)}
          className={cn(
            "p-1 hover:bg-white/10 rounded transition-colors focus:outline-none",
            isPinned ? "text-amber-400" : "text-slate-300"
          )}
          title={isPinned ? "Unpin Anchor" : "Pin Anchor for Lineage Tracing"}
        >
          <Pin size={11} className={isPinned ? "fill-amber-400" : ""} />
        </button>
      </div>

      {isPinned && (
        <div className="absolute -top-1.5 -left-1.5 p-1 bg-amber-400 text-amber-950 rounded-full shadow-md z-30 border border-white">
          <Pin size={10} className="fill-amber-950" />
        </div>
      )}

      <div className="flex items-center space-x-3">
        <div className="p-2 bg-white/50 rounded-md shrink-0">
          <Icon size={20} />
        </div>
        <div className="flex flex-col min-w-0 flex-1 overflow-hidden">
          <div className="flex items-center space-x-1.5 flex-wrap">
            <span className="text-[9px] font-bold uppercase tracking-wider opacity-60">
              {data.type?.replace('_', ' ')}
            </span>
          </div>
          {data.parentContext && (
            <span className="text-[9px] font-bold px-1.5 py-0.5 mt-0.5 mb-1 rounded bg-black/5 text-slate-800/80 w-fit select-none self-start leading-none uppercase truncate max-w-full">
              {data.parentContext}
            </span>
          )}
          <span className="font-semibold text-sm truncate" title={data.name}>
            {data.name}
          </span>
          {data.subtitle && (
            <span className="text-xs opacity-70 truncate mt-0.5 font-mono text-[10px]" title={data.subtitle}>
              {data.subtitle}
            </span>
          )}
        </div>
      </div>
      <Handle type="source" position={sourcePosition} className="w-2.5 h-2.5 !bg-slate-400" />
      
      {data.hasChildren && (
        <div className="absolute -bottom-3 left-0 right-0 flex justify-center select-none z-30" onClick={(e) => e.stopPropagation()}>
          <button
            onClick={(e) => {
              e.stopPropagation();
              data.onToggleCollapse?.(data.id);
            }}
            className={cn(
              "px-2.5 py-0.5 rounded-full text-[9px] font-extrabold uppercase tracking-wider shadow-md border hover:scale-105 active:scale-95 transition-all flex items-center space-x-1 cursor-pointer select-none",
              data.isCollapsed
                ? "bg-amber-500 border-amber-600 text-white hover:bg-amber-600"
                : "bg-white border-slate-200 text-slate-500 hover:text-slate-800 hover:bg-slate-50"
            )}
            title={data.isCollapsed ? "Expand details in lineage hierarchy" : "Collapse details in lineage hierarchy"}
          >
            {data.isCollapsed ? (
              <>
                <ChevronRight size={10} className="stroke-[3]" />
                <span>Expand ({data.childCount})</span>
              </>
            ) : (
              <>
                <ChevronDown size={10} className="stroke-[3]" />
                <span>Collapse</span>
              </>
            )}
          </button>
        </div>
      )}
    </div>
  );
};
