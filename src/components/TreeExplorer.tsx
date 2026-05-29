import React, { useState, useMemo, useEffect } from 'react';
import { 
  ChevronRight, 
  ChevronDown, 
  Activity, 
  Database, 
  GitMerge, 
  FileText, 
  LayoutTemplate, 
  Layers,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  X,
  Pin,
  Trash2
} from 'lucide-react';

const iconMap: Record<string, any> = {
  orchestrator: LayoutTemplate,
  workflow: GitMerge,
  execution_unit: Layers,
  process: Activity,
  dataset: Database,
  column: FileText,
};

// Collapsible Group component for each class (type) in the Browse Tree
const ExplorerGroup = ({ 
  label, 
  count, 
  isEmpty, 
  isExpanded, 
  toggleExpanded, 
  children 
}: { 
  label: string; 
  count: number; 
  isEmpty: boolean; 
  isExpanded: boolean; 
  toggleExpanded: () => void; 
  children: React.ReactNode; 
}) => {
  return (
    <div className="border border-slate-200/60 rounded-xl overflow-hidden bg-slate-50/10 mb-2">
      <button
        onClick={toggleExpanded}
        className="w-full flex items-center justify-between py-2 px-3 bg-slate-50 hover:bg-slate-100/80 transition-colors text-left select-none cursor-pointer"
      >
        <div className="flex items-center space-x-2 min-w-0">
          <span className="text-slate-400 shrink-0">
            {isExpanded ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
          </span>
          <span className="text-[11px] font-bold text-slate-700 tracking-tight uppercase truncate">{label}</span>
          <span className="text-[10px] font-bold bg-slate-200/60 text-slate-600 px-1.5 py-0.5 rounded-full select-none">
            {count}
          </span>
        </div>
      </button>
      {isExpanded && (
        <div className="p-1 px-1.5 bg-white divide-y divide-slate-50 max-h-[280px] overflow-y-auto custom-scrollbar">
          {isEmpty ? (
            <div className="text-xs text-slate-400 italic py-3 px-3 text-center">
              No matching elements
            </div>
          ) : (
            <div className="space-y-0.5 py-1">
              {children}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

// A highly polished, single Tree Item that handles text truncation perfectly and shows a tooltip
const TreeItem = ({ 
  node, 
  type, 
  onClick, 
  activeId, 
  indent = 0 
}: { 
  node: any; 
  type: string; 
  onClick: (node: any, type: string) => void; 
  activeId: string | null; 
  indent?: number; 
  key?: any;
}) => {
  const Icon = iconMap[type] || Activity;
  const isActive = activeId === node.id;
  const displayName = node.name || node.id;

  return (
    <div 
      style={{ paddingLeft: `${indent * 12 + 6}px` }}
      className={`group flex items-center justify-between py-1.5 pr-2 rounded-lg cursor-pointer transition-all select-none w-full min-w-0 outline-none ${
        isActive 
          ? 'bg-indigo-50 text-indigo-750 font-bold border-l-4 border-indigo-600 pl-1' 
          : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
      }`}
      onClick={(e) => {
        e.stopPropagation();
        onClick(node, type);
      }}
      title={`${displayName} (${node.id})`}
    >
      <div className="flex items-center min-w-0 flex-1">
        <Icon 
          size={13} 
          className={`shrink-0 mr-2 ${
            isActive ? 'text-indigo-600' : 'text-slate-400 group-hover:text-slate-500'
          }`} 
        />
        <span className="text-[12px] truncate font-medium flex-1 min-w-0">
          {displayName}
        </span>
      </div>
      
      {/* Short ID indicator on hover */}
      <span className="hidden group-hover:inline-block text-[8px] font-mono text-slate-400 bg-slate-100 px-1 rounded ml-1 shrink-0">
        {node.id.substring(0, 5)}
      </span>
    </div>
  );
};

// Dataset item to render columns in a shallow, clean collapsible panel within Datasets section
const DatasetTreeItem = ({
  dataset,
  columns,
  onClick,
  activeId
}: {
  dataset: any;
  columns: any[];
  onClick: (node: any, type: string) => void;
  activeId: string | null;
  key?: any;
}) => {
  const [nestedExpanded, setNestedExpanded] = useState(false);
  const isActive = activeId === dataset.id;
  const displayName = dataset.name || dataset.id;

  // Auto expand when activeId matches dataset or one of its columns
  useEffect(() => {
    if (activeId && (activeId === dataset.id || columns.some(c => c.id === activeId))) {
      setNestedExpanded(true);
    }
  }, [activeId, dataset.id, columns]);

  return (
    <div className="flex flex-col w-full min-w-0">
      <div 
        className={`group flex items-center justify-between py-1.5 px-1.5 rounded-lg cursor-pointer transition-all select-none w-full min-w-0 ${
          isActive 
            ? 'bg-indigo-50 text-indigo-755 font-bold border-l-4 border-indigo-600 pl-1' 
            : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
        }`}
        onClick={() => onClick(dataset, 'dataset')}
        title={`${displayName} (${dataset.id})`}
      >
        <div className="flex items-center min-w-0 flex-1">
          {columns.length > 0 ? (
            <button
              onClick={(e) => {
                e.stopPropagation();
                setNestedExpanded(!nestedExpanded);
              }}
              className="p-0.5 mr-1 hover:bg-slate-200 rounded text-slate-400 hover:text-slate-600 shrink-0 cursor-pointer"
            >
              {nestedExpanded ? <ChevronDown size={11} /> : <ChevronRight size={11} />}
            </button>
          ) : (
            <div className="w-4 shrink-0" />
          )}
          <Database 
            size={13} 
            className={`shrink-0 mr-1.5 ${
              isActive ? 'text-indigo-600' : 'text-slate-400'
            }`} 
          />
          <span className="text-[12px] truncate font-medium flex-1 min-w-0">
            {displayName}
          </span>
        </div>
        
        {columns.length > 0 && (
          <span className="text-[9px] font-bold text-slate-450 bg-slate-100 px-1.5 py-0.5 rounded-md shrink-0">
            {columns.length}
          </span>
        )}
      </div>

      {nestedExpanded && columns.length > 0 && (
        <div className="ml-4 pl-2 border-l border-slate-100 flex flex-col space-y-0.5 py-0.5 w-full min-w-0 overflow-hidden pr-2">
          {columns.map(col => (
            <TreeItem 
              key={col.id}
              node={col}
              type="column"
              onClick={onClick}
              activeId={activeId}
              indent={0}
            />
          ))}
        </div>
      )}
    </div>
  );
};

export const TreeExplorer = ({ 
  graphData, 
  onNodeClick, 
  activeId,
  pinnedAnchorIds = [],
  onTogglePin
}: { 
  graphData: any; 
  onNodeClick: (data: any) => void; 
  activeId: string | null; 
  pinnedAnchorIds?: string[];
  onTogglePin?: (nodeId: string) => void;
}) => {
  if (!graphData) return null;

  // Sidebar drag width and collapsed states
  const [width, setWidth] = useState<number>(() => {
    const saved = localStorage.getItem('explorer-width');
    return saved ? parseInt(saved, 10) : 280;
  });
  const [isCollapsed, setIsCollapsed] = useState<boolean>(() => {
    const saved = localStorage.getItem('explorer-collapsed');
    return saved === 'true';
  });
  const [isResizing, setIsResizing] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeTab, setActiveTab] = useState<'browse' | 'pinned'>('browse');

  // Accordion expanded tracking state
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({
    orchestrators: true,
    workflows: true,
    execution_units: false,
    processes: false,
    datasets: true,
  });

  const toggleGroup = (key: string) => {
    setExpandedGroups(prev => ({
      ...prev,
      [key]: !prev[key]
    }));
  };

  // Sync width and collapsed states with local storage
  useEffect(() => {
    localStorage.setItem('explorer-width', width.toString());
  }, [width]);

  useEffect(() => {
    localStorage.setItem('explorer-collapsed', isCollapsed.toString());
  }, [isCollapsed]);

  const handleItemClick = (node: any, type: string) => {
    onNodeClick({ id: node.id, type, name: node.name || node.id, raw: node });
  };

  // Resize handler using pointer events
  const handleMouseDown = (e: React.MouseEvent) => {
    e.preventDefault();
    setIsResizing(true);
    
    const startX = e.clientX;
    const startWidth = width;

    const handleMouseMove = (moveEvent: MouseEvent) => {
      const deltaX = moveEvent.clientX - startX;
      // Boundaries to prevent too narrow or too wide layouts
      const newWidth = Math.max(220, Math.min(480, startWidth + deltaX));
      setWidth(newWidth);
    };

    const handleMouseUp = () => {
      setIsResizing(false);
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
    };

    document.addEventListener('mousemove', handleMouseMove);
    document.addEventListener('mouseup', handleMouseUp);
  };

  // Filtered queries to implement high-speed instantaneous searching
  const filteredOrchestrators = useMemo(() => {
    const list = Object.values(graphData.orchestrators || {});
    if (!searchQuery) return list;
    const q = searchQuery.toLowerCase();
    return list.filter((item: any) => (item.name || item.id || '').toLowerCase().includes(q));
  }, [graphData, searchQuery]);

  const filteredWorkflows = useMemo(() => {
    const list = Object.values(graphData.workflows || {});
    if (!searchQuery) return list;
    const q = searchQuery.toLowerCase();
    return list.filter((item: any) => (item.name || item.id || '').toLowerCase().includes(q));
  }, [graphData, searchQuery]);

  const filteredEUs = useMemo(() => {
    const list = Object.values(graphData.execution_units || {});
    if (!searchQuery) return list;
    const q = searchQuery.toLowerCase();
    return list.filter((item: any) => (item.name || item.id || '').toLowerCase().includes(q));
  }, [graphData, searchQuery]);

  const filteredProcesses = useMemo(() => {
    const list = Object.values(graphData.processes || {});
    if (!searchQuery) return list;
    const q = searchQuery.toLowerCase();
    return list.filter((item: any) => (item.name || item.id || '').toLowerCase().includes(q));
  }, [graphData, searchQuery]);

  const filteredDatasetsWithColumns = useMemo(() => {
    const datasetsList = Object.values(graphData.datasets || {});
    const columnsList = Object.values(graphData.columns || {});

    if (!searchQuery) {
      return datasetsList.map((ds: any) => ({
        dataset: ds,
        columns: columnsList.filter((c: any) => c.dataset_id === ds.id)
      }));
    }

    const q = searchQuery.toLowerCase();
    
    return datasetsList.map((ds: any) => {
      const matchDS = (ds.name || ds.id || '').toLowerCase().includes(q);
      const cols = columnsList.filter((c: any) => c.dataset_id === ds.id);
      const matchedCols = cols.filter((c: any) => (c.name || c.id || '').toLowerCase().includes(q));

      if (matchDS || matchedCols.length > 0) {
        return {
          dataset: ds,
          columns: matchedCols
        };
      }
      return null;
    }).filter(Boolean) as any[];
  }, [graphData, searchQuery]);

  const isSearching = searchQuery.trim() !== '';

  const isGroupExpanded = (key: string) => {
    if (isSearching) return true; // Always expand to show searched matches
    return !!expandedGroups[key];
  };

  // Match pinned node details instantly
  const getPinnedNodesDetails = useMemo(() => {
    const detailsList: { id: string; type: string; name: string; raw: any }[] = [];
    if (!pinnedAnchorIds || pinnedAnchorIds.length === 0) return detailsList;
    
    const typesConfig = [
      { key: 'orchestrators', type: 'orchestrator' },
      { key: 'workflows', type: 'workflow' },
      { key: 'execution_units', type: 'execution_unit' },
      { key: 'processes', type: 'process' },
      { key: 'datasets', type: 'dataset' },
      { key: 'columns', type: 'column' }
    ];

    pinnedAnchorIds.forEach((id: string) => {
      for (const { key, type } of typesConfig) {
        if (graphData[key] && graphData[key][id]) {
          const raw = graphData[key][id];
          detailsList.push({
            id,
            type,
            name: raw.name || id,
            raw
          });
          break;
        }
      }
    });

    return detailsList;
  }, [graphData, pinnedAnchorIds]);

  // Collapsed Ribbon View
  if (isCollapsed) {
    return (
      <div 
        style={{ width: '52px' }}
        className="h-full flex flex-col bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden flex-shrink-0 items-center py-4 space-y-5 select-none transition-all duration-200 ease-out"
      >
        <button
          onClick={() => setIsCollapsed(false)}
          className="p-1.5 text-slate-500 hover:text-indigo-600 hover:bg-slate-100 rounded-md transition-all border border-transparent hover:border-slate-200 shadow-sm cursor-pointer"
          title="Expand Explorer Panel"
        >
          <PanelLeftOpen size={16} />
        </button>
        
        <div className="w-6 h-px bg-slate-200" />
        
        <div className="flex-1 flex flex-col items-center justify-center space-y-6">
          <span className="text-[10px] tracking-[0.25em] font-black text-slate-400 select-none uppercase rotate-90 origin-center whitespace-nowrap">
            Node Explorer
          </span>
          {pinnedAnchorIds.length > 0 && (
            <div className="relative cursor-pointer hover:scale-105 active:scale-95 transition-transform" onClick={() => setIsCollapsed(false)}>
              <Pin size={14} className="text-indigo-500 fill-indigo-100" />
              <span className="absolute -top-1.5 -right-1.5 bg-indigo-600 border border-white text-white text-[8px] font-black px-1.5 rounded-full select-none scale-75">
                {pinnedAnchorIds.length}
              </span>
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div 
      style={{ width: `${width}px` }}
      className={`flex flex-col bg-white rounded-xl border border-slate-200 shadow-sm h-full flex-shrink-0 relative overflow-hidden ${
        isResizing ? 'select-none pointer-events-none' : 'transition-all duration-200 ease-out'
      }`}
    >
      {/* Absolute resize handle */}
      <div
        onMouseDown={handleMouseDown}
        onDoubleClick={() => setWidth(280)}
        className={`absolute top-0 right-0 w-1.5 h-full cursor-col-resize hover:bg-indigo-500/50 hover:w-2 active:bg-indigo-600 transition-all z-20 group ${
          isResizing ? 'bg-indigo-500 w-2' : ''
        }`}
        title="Drag to resize, double click to reset"
      >
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-0.5 h-8 bg-slate-400 opacity-0 group-hover:opacity-100 rounded" />
      </div>

      {/* Styled Explorer Header */}
      <div className="flex-shrink-0 px-4 py-3 border-b border-slate-150 bg-slate-50/80 flex items-center justify-between">
        <div>
          <h2 className="font-bold text-slate-800 text-xs uppercase tracking-wider">Node Explorer</h2>
          <p className="text-[10px] font-semibold text-slate-500 mt-0.5">Physical & Logical Lineage</p>
        </div>
        <button
          onClick={() => setIsCollapsed(true)}
          className="p-1.5 hover:bg-slate-200/60 rounded text-slate-400 hover:text-slate-800 transition-colors cursor-pointer"
          title="Collapse Panel"
        >
          <PanelLeftClose size={15} />
        </button>
      </div>

      {/* Modern Tabs control */}
      <div className="flex bg-slate-50/60 border-b border-slate-150 p-1 shrink-0 gap-1">
        <button
          onClick={() => setActiveTab('browse')}
          className={`flex-1 py-1 text-[11px] font-bold rounded-lg transition-all cursor-pointer flex items-center justify-center space-x-1.5 ${
            activeTab === 'browse' 
              ? 'bg-white text-slate-800 shadow-xs border border-slate-200/50' 
              : 'text-slate-500 hover:text-slate-800 hover:bg-slate-100/50'
          }`}
        >
          <span>Browse Tree</span>
        </button>
        <button
          onClick={() => setActiveTab('pinned')}
          className={`flex-1 py-1 text-[11px] font-bold rounded-lg transition-all cursor-pointer flex items-center justify-center space-x-1.5 ${
            activeTab === 'pinned' 
              ? 'bg-white text-slate-800 shadow-xs border border-slate-200/50' 
              : 'text-slate-500 hover:text-slate-800 hover:bg-slate-100/50'
          }`}
        >
          <Pin size={10} className={pinnedAnchorIds.length > 0 ? "text-indigo-500 fill-indigo-200" : ""} />
          <span>Pinned Tracker</span>
          {pinnedAnchorIds.length > 0 && (
            <span className="bg-indigo-600 text-white text-[9px] font-extrabold px-1.5 py-0.2 rounded-full leading-none shrink-0 scale-90 animate-pulse">
              {pinnedAnchorIds.length}
            </span>
          )}
        </button>
      </div>

      {activeTab === 'browse' ? (
        <>
          {/* Embedded Search Filter Box */}
          <div className="p-3 border-b border-slate-200/60 bg-slate-50/40 flex-shrink-0">
            <div className="relative flex items-center">
              <Search size={13} className="absolute left-2.5 text-slate-400 select-none pointer-events-none shrink-0" />
              <input 
                type="text"
                placeholder="Search lineage indexes..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full text-xs bg-white border border-slate-200 hover:border-slate-300 rounded-lg pl-8 pr-7 py-1.5 outline-none focus:ring-1 focus:ring-indigo-500 focus:border-indigo-500 transition-all font-semibold placeholder-slate-400 text-slate-800"
              />
              {searchQuery && (
                <button 
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2 text-slate-400 hover:text-slate-600 p-0.5 rounded-full hover:bg-slate-100 transition-colors cursor-pointer"
                >
                  <X size={11} />
                </button>
              )}
            </div>
          </div>

          {/* Scrollable Groups Block */}
          <div className="flex-1 overflow-y-auto p-3 custom-scrollbar">
            {/* 1. Orchestrators Group */}
            <ExplorerGroup 
              label="Orchestrators" 
              count={filteredOrchestrators.length}
              isEmpty={filteredOrchestrators.length === 0}
              isExpanded={isGroupExpanded('orchestrators')}
              toggleExpanded={() => toggleGroup('orchestrators')}
            >
              {filteredOrchestrators.map(node => (
                <TreeItem 
                  key={node.id} 
                  node={node} 
                  type="orchestrator" 
                  onClick={handleItemClick} 
                  activeId={activeId} 
                />
              ))}
            </ExplorerGroup>

            {/* 2. Workflows Group */}
            <ExplorerGroup 
              label="Workflows" 
              count={filteredWorkflows.length}
              isEmpty={filteredWorkflows.length === 0}
              isExpanded={isGroupExpanded('workflows')}
              toggleExpanded={() => toggleGroup('workflows')}
            >
              {filteredWorkflows.map(node => (
                <TreeItem 
                  key={node.id} 
                  node={node} 
                  type="workflow" 
                  onClick={handleItemClick} 
                  activeId={activeId} 
                />
              ))}
            </ExplorerGroup>

            {/* 3. Execution Units (Jobs) Group */}
            <ExplorerGroup 
              label="Execution Units" 
              count={filteredEUs.length}
              isEmpty={filteredEUs.length === 0}
              isExpanded={isGroupExpanded('execution_units')}
              toggleExpanded={() => toggleGroup('execution_units')}
            >
              {filteredEUs.map(node => (
                <TreeItem 
                  key={node.id} 
                  node={node} 
                  type="execution_unit" 
                  onClick={handleItemClick} 
                  activeId={activeId} 
                />
              ))}
            </ExplorerGroup>

            {/* 4. Processes Group */}
            <ExplorerGroup 
              label="Processes" 
              count={filteredProcesses.length}
              isEmpty={filteredProcesses.length === 0}
              isExpanded={isGroupExpanded('processes')}
              toggleExpanded={() => toggleGroup('processes')}
            >
              {filteredProcesses.map(node => (
                <TreeItem 
                  key={node.id} 
                  node={node} 
                  type="process" 
                  onClick={handleItemClick} 
                  activeId={activeId} 
                />
              ))}
            </ExplorerGroup>

            {/* 5. Datasets & Columns Group */}
            <ExplorerGroup 
              label="Datasets & Columns" 
              count={filteredDatasetsWithColumns.length}
              isEmpty={filteredDatasetsWithColumns.length === 0}
              isExpanded={isGroupExpanded('datasets')}
              toggleExpanded={() => toggleGroup('datasets')}
            >
              {filteredDatasetsWithColumns.map(({ dataset, columns }) => (
                <DatasetTreeItem 
                  key={dataset.id}
                  dataset={dataset}
                  columns={columns}
                  onClick={handleItemClick}
                  activeId={activeId}
                />
              ))}
            </ExplorerGroup>
          </div>
        </>
      ) : (
        /* Pinned list view */
        getPinnedNodesDetails.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center py-16 px-5 text-center select-none animate-fade-in">
            <div className="p-3.5 bg-slate-50 border border-slate-150 rounded-full text-slate-350 mb-4 shrink-0 shadow-3xs">
              <Pin size={22} className="rotate-45" />
            </div>
            <span className="text-xs font-extrabold text-slate-700 tracking-tight">No Pinned Anchors</span>
            <p className="text-[10.5px] text-slate-400 mt-1.5 max-w-[190px] leading-relaxed font-semibold">
              Pin nodes from the lineage graph or details card to track anchor nodes.
            </p>
          </div>
        ) : (
          <div className="flex-1 flex flex-col min-h-0">
            <div className="flex items-center justify-between text-[9.5px] font-bold text-slate-400 uppercase tracking-wider px-4 py-2 border-b border-slate-100 select-none bg-slate-50/30">
              <span>Tracked Anchors ({getPinnedNodesDetails.length})</span>
              <button 
                onClick={() => {
                  if (onTogglePin) {
                    pinnedAnchorIds.forEach(id => onTogglePin(id));
                  }
                }}
                className="text-[9.5px] text-indigo-600 hover:text-indigo-850 font-bold cursor-pointer hover:underline uppercase font-sans"
              >
                Clear All
              </button>
            </div>
            
            <div className="flex-1 overflow-y-auto p-3 space-y-1.5 custom-scrollbar bg-slate-50/10">
              {getPinnedNodesDetails.map(item => {
                const Icon = iconMap[item.type] || Activity;
                return (
                  <div 
                    key={item.id}
                    onClick={() => handleItemClick(item.raw, item.type)}
                    className={`group flex items-center justify-between p-2 rounded-xl cursor-pointer transition-all border outline-none select-none ${
                      activeId === item.id 
                        ? 'bg-indigo-50/75 border-indigo-200 text-indigo-805 shadow-3xs' 
                        : 'bg-white border-slate-150 hover:bg-slate-50/90 text-slate-650 hover:text-slate-800 hover:border-slate-300 shadow-3xs'
                    }`}
                  >
                    <div className="flex items-center min-w-0 flex-1">
                      <div className={`p-1.5 rounded-lg mr-2 shrink-0 ${
                        activeId === item.id ? 'bg-indigo-100 text-indigo-600' : 'bg-slate-100 text-slate-400'
                      }`}>
                        <Icon size={12} />
                      </div>
                      <div className="flex flex-col min-w-0 pr-1">
                        <span className={`text-xs truncate font-bold leading-tight ${activeId === item.id ? 'text-indigo-950 font-black' : 'text-slate-800'}`}>
                          {item.name}
                        </span>
                        <span className="text-[9px] font-mono font-bold text-slate-450 truncate mt-0.5 uppercase tracking-wider">
                          {item.type}
                        </span>
                      </div>
                    </div>
                    
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        if (onTogglePin) onTogglePin(item.id);
                      }}
                      className="p-1 px-[5px] text-slate-350 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer shrink-0"
                      title="Unpin Element"
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )
      )}
    </div>
  );
};
