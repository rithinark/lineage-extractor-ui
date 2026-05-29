import React from 'react';
import { Handle, Position } from '@xyflow/react';
import { Network, Activity, Settings, Database, Columns, GitMerge, FileText } from 'lucide-react';
import { cn } from '../utils';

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
  orchestrator: 'bg-indigo-100 border-indigo-300 text-indigo-900',
  workflow: 'bg-emerald-100 border-emerald-300 text-emerald-900',
  execution_unit: 'bg-amber-100 border-amber-300 text-amber-900',
  process: 'bg-rose-100 border-rose-300 text-rose-900',
  dataset: 'bg-blue-100 border-blue-300 text-blue-900',
  column: 'bg-cyan-100 border-cyan-300 text-cyan-900',
  transformation: 'bg-fuchsia-100 border-fuchsia-300 text-fuchsia-900',
};

export const CustomNode = ({ data, type }: any) => {
  const Icon = iconMap[data.type] || Activity;
  const colors = colorMap[data.type] || colorMap['execution_unit'];

  return (
    <div 
      className={cn(
        "px-4 py-3 rounded-lg shadow-sm border w-[280px] transition-all cursor-pointer hover:shadow-md",
        data.selected ? "ring-2 ring-offset-2 ring-blue-500" : "",
        data.faded ? "opacity-40" : "opacity-100",
        colors
      )}
      onClick={() => data.onClick?.(data)}
    >
      <Handle type="target" position={Position.Left} className="w-2 h-2" />
      <div className="flex items-center space-x-3">
        <div className="p-2 bg-white/50 rounded-md">
          <Icon size={20} />
        </div>
        <div className="flex flex-col overflow-hidden">
          <span className="text-xs font-semibold uppercase tracking-wider opacity-70">
            {data.type.replace('_', ' ')}
          </span>
          <span className="font-medium text-sm truncate" title={data.name}>
            {data.name}
          </span>
          {data.subtitle && (
            <span className="text-xs opacity-75 truncate mt-0.5" title={data.subtitle}>
              {data.subtitle}
            </span>
          )}
        </div>
      </div>
      <Handle type="source" position={Position.Right} className="w-2 h-2" />
    </div>
  );
};
