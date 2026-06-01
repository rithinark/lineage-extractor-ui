/// <reference types="vite/client" />
import React, { useState, useEffect, useMemo } from 'react';
import { 
  Server, ChevronRight, Pin,
  Activity, PanelLeftClose, PanelLeftOpen,
  CheckCircle, AlertCircle, Info, Loader2, Clock, Play, X
} from 'lucide-react';
import { cn } from '../utils';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:8000';

export function formatToStandardGraphData(rawData: any) {
  if (!rawData) return null;
  
  if (rawData.workflows && typeof rawData.workflows === 'object' && !Array.isArray(rawData.workflows) && Object.keys(rawData.workflows).length > 0) {
    return rawData;
  }

  const orchestrators: Record<string, any> = {};
  if (rawData.orchestrator) orchestrators[rawData.orchestrator.id] = rawData.orchestrator;
  else if (rawData.orchestrators) {
    if (Array.isArray(rawData.orchestrators)) rawData.orchestrators.forEach((o: any) => { orchestrators[o.id] = o; });
    else Object.assign(orchestrators, rawData.orchestrators);
  }

  const workflows: Record<string, any> = {};
  if (rawData.workflow) workflows[rawData.workflow.id] = rawData.workflow;
  else if (rawData.workflows) {
    if (Array.isArray(rawData.workflows)) rawData.workflows.forEach((w: any) => { workflows[w.id] = w; });
    else Object.assign(workflows, rawData.workflows);
  }

  const execution_units: Record<string, any> = {};
  if (rawData.execution_units) {
    if (Array.isArray(rawData.execution_units)) rawData.execution_units.forEach((eu: any) => { execution_units[eu.id] = eu; });
    else Object.assign(execution_units, rawData.execution_units);
  }

  const processes: Record<string, any> = {};
  if (rawData.processes) {
    if (Array.isArray(rawData.processes)) rawData.processes.forEach((p: any) => { processes[p.id] = p; });
    else Object.assign(processes, rawData.processes);
  }

  const datasets: Record<string, any> = {};
  if (rawData.datasets) {
    if (Array.isArray(rawData.datasets)) rawData.datasets.forEach((d: any) => { datasets[d.id] = d; });
    else Object.assign(datasets, rawData.datasets);
  }

  const columns: Record<string, any> = {};
  if (rawData.columns) {
    if (Array.isArray(rawData.columns)) rawData.columns.forEach((c: any) => { columns[c.id] = c; });
    else Object.assign(columns, rawData.columns);
  }

  return {
    orchestrators,
    workflows,
    execution_units,
    processes,
    datasets,
    columns,
    process_groups: rawData.process_groups || [],
    transformations: rawData.transformations || [],
    relationships: rawData.relationships || []
  };
}

export const TreeExplorer = ({ 
  graphData, 
  onNodeClick, 
  activeId,
  pinnedAnchorIds = [],
  onTogglePin,
  onLoadLineage,
  pushView
}: { 
  graphData: any; 
  onNodeClick: (data: any) => void; 
  activeId: string | null; 
  pinnedAnchorIds?: string[];
  onTogglePin?: (nodeId: string) => void;
  onLoadLineage?: (lineageData: any) => void;
  pushView?: (view: any) => void;
}) => {
  if (!graphData) return null;

  const [width, setWidth] = useState<number>(() => {
    const saved = localStorage.getItem('explorer-width');
    return saved ? parseInt(saved, 10) : 310;
  });
  const [isCollapsed, setIsCollapsed] = useState<boolean>(() => {
    const saved = localStorage.getItem('explorer-collapsed');
    return saved === 'true';
  });
  const [isResizing, setIsResizing] = useState(false);
  const [activeTab, setActiveTab] = useState<'browse' | 'pinned'>('browse');
  const [dirPath, setDirPath] = useState('./sandbox_dir');
  const [discoveryStatus, setDiscoveryStatus] = useState<'idle' | 'running' | 'completed' | 'error'>('idle');
  
  const [orchestrators, setOrchestrators] = useState<any[]>([]);
  const [workflowsByOrch, setWorkflowsByOrch] = useState<Record<string, any[]>>({});
  const [expandedOrchs, setExpandedOrchs] = useState<Record<string, boolean>>({});
  const [extractionStatus, setExtractionStatus] = useState<Record<string, 'idle' | 'running' | 'completed' | 'error'>>({});

  // Dynamic session and job tracking states
  const [sessionId, setSessionId] = useState<string>('default');
  const [activeJob, setActiveJob] = useState<{
    jobId: string;
    type: 'discovery' | 'extraction';
    status: 'running' | 'completed' | 'failed' | 'idle';
    phase: 'discovery' | 'deep_extraction' | 'idle';
    timeElapsed: number;
    timeRemaining: number;
    initialEstimate: number;
    workflowId?: string;
  } | null>(null);

  const [isInterrupting, setIsInterrupting] = useState(false);

  // Secure Toast Notification State
  const [notification, setNotification] = useState<{
    message: string;
    type: 'success' | 'error' | 'warning' | 'info';
  } | null>(null);

  const showToast = (message: string, type: 'success' | 'error' | 'warning' | 'info' = 'info') => {
    setNotification({ message, type });
  };

  useEffect(() => {
    if (notification) {
      const timer = setTimeout(() => setNotification(null), 4000);
      return () => clearTimeout(timer);
    }
  }, [notification]);

  // Smooth Tick Timer Effect
  useEffect(() => {
    if (!activeJob || activeJob.status !== 'running') return;
    
    const tick = setInterval(() => {
      setActiveJob(prev => {
        if (!prev || prev.status !== 'running') return prev;
        const newElapsed = prev.timeElapsed + 1;
        const newRemaining = Math.max(0, prev.timeRemaining - 1);
        return {
          ...prev,
          timeElapsed: newElapsed,
          timeRemaining: newRemaining
        };
      });
    }, 1000);

    return () => clearInterval(tick);
  }, [activeJob?.status, activeJob?.jobId]);

  useEffect(() => {
    localStorage.setItem('explorer-width', width.toString());
  }, [width]);

  useEffect(() => {
    // 1. Preload any existing orchestrators
    loadHierarchy();
    
    // 2. Check if a discovery or extraction job is currently active
    const checkActiveJob = async () => {
      try {
        const res = await fetch(`${API_BASE_URL}/api/sessions/default/status`);
        if (res.ok) {
          const statData = await res.json();
          if (statData.status === 'running') {
            setSessionId(statData.session_id || 'default');
            setActiveJob({
              jobId: statData.session_id || 'default',
              type: statData.phase === 'deep_extraction' ? 'extraction' : 'discovery',
              status: 'running',
              phase: statData.phase,
              timeElapsed: statData.time_elapsed_seconds || 0,
              timeRemaining: statData.estimated_remaining_seconds || 15,
              initialEstimate: (statData.time_elapsed_seconds || 0) + (statData.estimated_remaining_seconds || 15),
              workflowId: statData.workflow_id
            });
            
            // Re-establish polling loop
            const session_id = statData.session_id || 'default';
            const isDiscovery = statData.phase !== 'deep_extraction';
            if (isDiscovery) {
              setDiscoveryStatus('running');
            } else if (statData.workflow_id) {
              setExtractionStatus(prev => ({ ...prev, [statData.workflow_id]: 'running' }));
            }
            
            const poll = setInterval(async () => {
              try {
                const statRes = await fetch(`${API_BASE_URL}/api/sessions/${session_id}/status`);
                if (!statRes.ok) {
                  clearInterval(poll);
                  if (isDiscovery) setDiscoveryStatus('error');
                  else if (statData.workflow_id) setExtractionStatus(prev => ({ ...prev, [statData.workflow_id]: 'error' }));
                  setActiveJob(prev => prev ? { ...prev, status: 'failed' } : null);
                  return;
                }
                const currentStat = await statRes.json();
                
                setActiveJob(prev => {
                  if (!prev) return null;
                  return {
                    ...prev,
                    status: currentStat.status,
                    phase: currentStat.phase,
                    timeElapsed: currentStat.time_elapsed_seconds !== undefined ? currentStat.time_elapsed_seconds : prev.timeElapsed,
                    timeRemaining: currentStat.estimated_remaining_seconds !== undefined ? currentStat.estimated_remaining_seconds : prev.timeRemaining
                  };
                });

                if (currentStat.status === 'completed' || (!isDiscovery && currentStat.phase === 'idle')) {
                  clearInterval(poll);
                  setActiveJob(null);
                  if (isDiscovery) {
                    setDiscoveryStatus('completed');
                    loadHierarchy();
                  } else if (statData.workflow_id) {
                    setExtractionStatus(prev => ({ ...prev, [statData.workflow_id]: 'completed' }));
                    // preload the lineage as well
                    const linRes = await fetch(`${API_BASE_URL}/api/orchestrators/${statData.orchestrator_id}/workflows/${statData.workflow_id}/lineage`);
                    if (linRes.ok) {
                      const lineage = await linRes.json();
                      if (onLoadLineage) {
                        onLoadLineage(formatToStandardGraphData(lineage));
                      }
                      if (pushView) {
                        pushView({ level: 'WORKFLOW_LEVEL', focusId: statData.workflow_id });
                      }
                    }
                  }
                } else if (currentStat.status === 'failed') {
                  clearInterval(poll);
                  if (isDiscovery) setDiscoveryStatus('error');
                  else if (statData.workflow_id) setExtractionStatus(prev => ({ ...prev, [statData.workflow_id]: 'error' }));
                  setActiveJob(prev => prev ? { ...prev, status: 'failed' } : null);
                }
              } catch (pollErr) {
                clearInterval(poll);
                if (isDiscovery) setDiscoveryStatus('error');
                else if (statData.workflow_id) setExtractionStatus(prev => ({ ...prev, [statData.workflow_id]: 'error' }));
                setActiveJob(prev => prev ? { ...prev, status: 'failed' } : null);
              }
            }, 5000);
          }
        }
      } catch (err) {
        console.error('Failed to check active session status on startup', err);
      }
    };

    checkActiveJob();
  }, []);

  useEffect(() => {
    localStorage.setItem('explorer-collapsed', isCollapsed.toString());
  }, [isCollapsed]);

  const handleMouseDown = (e: React.MouseEvent) => {
    e.preventDefault();
    setIsResizing(true);
    const startX = e.clientX;
    const startWidth = width;

    const handleMouseMove = (moveEvent: MouseEvent) => {
      const deltaX = moveEvent.clientX - startX;
      setWidth(Math.max(260, Math.min(520, startWidth + deltaX)));
    };

    const handleMouseUp = () => {
      setIsResizing(false);
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
    };

    document.addEventListener('mousemove', handleMouseMove);
    document.addEventListener('mouseup', handleMouseUp);
  };

  const loadHierarchy = async () => {
    try {
      const oRes = await fetch(`${API_BASE_URL}/api/orchestrators`);
      const oData = await oRes.json();
      if (oData.items) {
        setOrchestrators(oData.items);
        const wfMap: Record<string, any[]> = {};
        for (const orch of oData.items) {
          const wRes = await fetch(`${API_BASE_URL}/api/orchestrators/${orch.id}/workflows`);
          const wData = await wRes.json();
          wfMap[orch.id] = wData.items || [];
        }
        setWorkflowsByOrch(wfMap);
      }
    } catch (err) {
      console.error('Failed to load hierarchy', err);
      showToast('Failed to load orchestrator hierarchy', 'error');
    }
  };

  const handleDiscover = async () => {
    setDiscoveryStatus('running');
    setActiveJob(null);
    try {
      const res = await fetch(`${API_BASE_URL}/api/sessions/async`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ directory_path: dirPath })
      });
      if (!res.ok) throw new Error('Discovery request rejected by server');
      const data = await res.json();
      const session_id = data.session_id;
      const initialEstimate = data.estimated_duration_seconds || 15;

      setSessionId(session_id);
      setActiveJob({
        jobId: session_id,
        type: 'discovery',
        status: 'running',
        phase: 'discovery',
        timeElapsed: 0,
        timeRemaining: initialEstimate,
        initialEstimate: initialEstimate
      });
      showToast('Workspace discovery started...', 'info');
      
      const poll = setInterval(async () => {
        try {
          const statRes = await fetch(`${API_BASE_URL}/api/sessions/${session_id}/status`);
          if (!statRes.ok) {
            clearInterval(poll);
            setDiscoveryStatus('error');
            setActiveJob(prev => prev ? { ...prev, status: 'failed' } : null);
            showToast('Failed to retrieve discovery status', 'error');
            return;
          }
          const statData = await statRes.json();
          
          setActiveJob(prev => {
            if (!prev) return null;
            return {
              ...prev,
              status: statData.status,
              phase: statData.phase,
              timeElapsed: statData.time_elapsed_seconds !== undefined ? statData.time_elapsed_seconds : prev.timeElapsed,
              timeRemaining: statData.estimated_remaining_seconds !== undefined ? statData.estimated_remaining_seconds : prev.timeRemaining
            };
          });

          if (statData.status === 'completed') {
            clearInterval(poll);
            setDiscoveryStatus('completed');
            setActiveJob(null);
            loadHierarchy();
            showToast('Workspace discovery completed successfully!', 'success');
          } else if (statData.status === 'failed') {
            clearInterval(poll);
            setDiscoveryStatus('error');
            setActiveJob(prev => prev ? { ...prev, status: 'failed' } : null);
            showToast('Discovery graph execution failed.', 'error');
          }
        } catch (pollErr) {
          clearInterval(poll);
          setDiscoveryStatus('error');
          setActiveJob(prev => prev ? { ...prev, status: 'failed' } : null);
          showToast('Lost connection while polling discovery status.', 'error');
        }
      }, 5000);
    } catch (err: any) {
      console.error(err);
      setDiscoveryStatus('error');
      setActiveJob({
        jobId: 'unknown',
        type: 'discovery',
        status: 'failed',
        phase: 'idle',
        timeElapsed: 0,
        timeRemaining: 0,
        initialEstimate: 0
      });
      showToast(err.message || 'Discovery failed to start', 'error');
    }
  };

  const handleInterrupt = async () => {
    if (!activeJob) return;
    setIsInterrupting(true);
    showToast('Attempting to interrupt job and roll back...', 'info');
    try {
      const res = await fetch(`${API_BASE_URL}/api/sessions/${activeJob.jobId}/interrupt`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' }
      });
      if (res.ok) {
        showToast('Job successfully interrupted and rolled back.', 'success');
        setActiveJob(prev => prev ? { ...prev, status: 'failed' } : null);
        if (activeJob.type === 'discovery') {
          setDiscoveryStatus('error');
        } else if (activeJob.workflowId) {
          setExtractionStatus(prev => ({ ...prev, [activeJob.workflowId!]: 'error' }));
        }
      } else {
        throw new Error('Interrupt request rejected by server');
      }
    } catch (err: any) {
      console.error(err);
      showToast(err.message || 'Failed to interrupt job', 'error');
    } finally {
      setIsInterrupting(false);
    }
  };

  const handleExtract = async (orchId: string, wfId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setExtractionStatus(prev => ({ ...prev, [wfId]: 'running' }));
    try {
      const res = await fetch(`${API_BASE_URL}/api/orchestrators/${orchId}/workflows/${wfId}/extraction/async`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ session_id: sessionId })
      });
      if (!res.ok) throw new Error('Extraction request rejected by server');
      
      const data = await res.json();
      const extSessionId = data.session_id;
      const initialEstimate = data.estimated_duration_seconds || 30;

      setActiveJob({
        jobId: extSessionId,
        type: 'extraction',
        status: 'running',
        phase: 'deep_extraction',
        timeElapsed: 0,
        timeRemaining: initialEstimate,
        initialEstimate: initialEstimate,
        workflowId: wfId
      });
      showToast(`Deep extraction initiated for ${wfId}...`, 'info');
      
      const poll = setInterval(async () => {
        try {
          const statRes = await fetch(`${API_BASE_URL}/api/sessions/${extSessionId}/status`);
          if (!statRes.ok) {
            clearInterval(poll);
            setExtractionStatus(prev => ({ ...prev, [wfId]: 'error' }));
            setActiveJob(prev => prev ? { ...prev, status: 'failed' } : null);
            showToast('Failed to retrieve extraction status', 'error');
            return;
          }
          const statData = await statRes.json();
          
          setActiveJob(prev => {
            if (!prev) return null;
            return {
              ...prev,
              status: statData.status,
              phase: statData.phase,
              timeElapsed: statData.time_elapsed_seconds !== undefined ? statData.time_elapsed_seconds : prev.timeElapsed,
              timeRemaining: statData.estimated_remaining_seconds !== undefined ? statData.estimated_remaining_seconds : prev.timeRemaining
            };
          });

          if (statData.status === 'completed' || statData.phase === 'idle') {
            const linRes = await fetch(`${API_BASE_URL}/api/orchestrators/${orchId}/workflows/${wfId}/lineage`);
            if (linRes.ok) {
              clearInterval(poll);
              setExtractionStatus(prev => ({ ...prev, [wfId]: 'completed' }));
              setActiveJob(null);
              showToast(`Lineage extraction completed for ${wfId}!`, 'success');
              
              const lineage = await linRes.json();
              if (onLoadLineage) {
                onLoadLineage(formatToStandardGraphData(lineage));
              }
              if (pushView) {
                pushView({ level: 'WORKFLOW_LEVEL', focusId: wfId });
              }
            } else if (statData.status === 'failed') {
              clearInterval(poll);
              setExtractionStatus(prev => ({ ...prev, [wfId]: 'error' }));
              setActiveJob(prev => prev ? { ...prev, status: 'failed' } : null);
              showToast('Extraction failed to build final lineage.', 'error');
            }
          } else if (statData.status === 'failed') {
            clearInterval(poll);
            setExtractionStatus(prev => ({ ...prev, [wfId]: 'error' }));
            setActiveJob(prev => prev ? { ...prev, status: 'failed' } : null);
            showToast('Extraction task execution failed on backend.', 'error');
          }
        } catch (pollErr) {
          clearInterval(poll);
          setExtractionStatus(prev => ({ ...prev, [wfId]: 'error' }));
          setActiveJob(prev => prev ? { ...prev, status: 'failed' } : null);
          showToast('Lost connection while polling extraction status.', 'error');
        }
      }, 5000);
    } catch (err: any) {
      console.error(err);
      setExtractionStatus(prev => ({ ...prev, [wfId]: 'error' }));
      setActiveJob({
        jobId: 'unknown',
        type: 'extraction',
        status: 'failed',
        phase: 'idle',
        timeElapsed: 0,
        timeRemaining: 0,
        initialEstimate: 0,
        workflowId: wfId
      });
      showToast(err.message || 'Extraction failed to start', 'error');
    }
  };

  const renderWorkflow = async (orchId: string, wfId: string) => {
    try {
      const res = await fetch(`${API_BASE_URL}/api/orchestrators/${orchId}/workflows/${wfId}/lineage`);
      if (res.ok) {
        const lineage = await res.json();
        if (onLoadLineage) {
          onLoadLineage(formatToStandardGraphData(lineage));
        }
        if (pushView) {
          pushView({ level: 'WORKFLOW_LEVEL', focusId: wfId });
        }
      } else {
        showToast("Workflow not extracted yet. Please run extraction first.", "warning");
      }
    } catch (err) {
      console.error(err);
      showToast("Failed to load lineage graph data.", "error");
    }
  };

  const formatTime = (seconds: number) => {
    if (isNaN(seconds) || seconds < 0) return '0s';
    const m = Math.floor(seconds / 60);
    const s = Math.round(seconds % 60);
    if (m > 0) {
      return `${m}m ${s}s`;
    }
    return `${s}s`;
  };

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
          detailsList.push({ id, type, name: raw.name || id, raw });
          break;
        }
      }
    });

    return detailsList;
  }, [graphData, pinnedAnchorIds]);

  if (isCollapsed) {
    return (
      <div 
        style={{ width: '52px' }}
        className="h-full flex flex-col bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden flex-shrink-0 items-center py-4 space-y-5 select-none transition-all duration-200 ease-out"
      >
        <button
          onClick={() => setIsCollapsed(false)}
          className="p-1.5 text-slate-500 hover:text-indigo-600 hover:bg-slate-100 rounded-md transition-all cursor-pointer"
        >
          <PanelLeftOpen size={16} />
        </button>
        <div className="w-6 h-px bg-slate-200" />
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
      <div
        onMouseDown={handleMouseDown}
        onDoubleClick={() => setWidth(310)}
        className="absolute top-0 right-0 w-1.5 h-full cursor-col-resize hover:bg-indigo-500/50 hover:w-2 active:bg-indigo-600 transition-all z-20"
      />

      <div className="flex-shrink-0 px-4 py-3 bg-gradient-to-r from-slate-50 to-slate-100/55 border-b border-slate-150 flex items-center justify-between">
        <div>
          <h2 className="font-extrabold text-slate-800 text-xs uppercase tracking-wider flex items-center gap-1.5">
            <Server size={13} className="text-indigo-600" />
            <span>Explorer</span>
          </h2>
        </div>
        <button
          onClick={() => setIsCollapsed(true)}
          className="p-1.5 text-slate-405 hover:text-slate-805 cursor-pointer"
        >
          <PanelLeftClose size={15} />
        </button>
      </div>

      {notification && (
        <div className={cn(
          "mx-3 mt-3 p-3 rounded-lg border flex items-center justify-between text-[11px] font-bold shadow-2xs animate-fade-in transition-all z-35",
          notification.type === 'success' && "bg-emerald-50 border-emerald-200 text-emerald-800",
          notification.type === 'error' && "bg-rose-50 border-rose-200 text-rose-800",
          notification.type === 'warning' && "bg-amber-50 border-amber-200 text-amber-800",
          notification.type === 'info' && "bg-indigo-50 border-indigo-200 text-indigo-800"
        )}>
          <div className="flex items-center space-x-2">
            {notification.type === 'success' && <CheckCircle className="w-3.5 h-3.5 shrink-0 text-emerald-600" />}
            {notification.type === 'error' && <AlertCircle className="w-3.5 h-3.5 shrink-0 text-rose-600" />}
            {notification.type === 'warning' && <AlertCircle className="w-3.5 h-3.5 shrink-0 text-amber-600" />}
            {notification.type === 'info' && <Info className="w-3.5 h-3.5 shrink-0 text-indigo-600" />}
            <span className="leading-tight">{notification.message}</span>
          </div>
          <button 
            onClick={() => setNotification(null)}
            className="p-1 text-slate-400 hover:text-slate-650 cursor-pointer rounded-full hover:bg-black/5"
          >
            <X size={12} />
          </button>
        </div>
      )}

      <div className="flex bg-slate-50 border-b border-slate-150 p-1 shrink-0 gap-1.5">
        <button
          onClick={() => setActiveTab('browse')}
          className={`flex-1 py-1.5 text-[10.5px] font-bold rounded-lg cursor-pointer flex items-center justify-center space-x-1 ${
            activeTab === 'browse' ? 'bg-white shadow-3xs border border-slate-200/60' : 'text-slate-500 hover:bg-slate-100'
          }`}
        >
          <span>📂 Browse</span>
        </button>
        <button
          onClick={() => setActiveTab('pinned')}
          className={`flex-1 py-1.5 text-[10.5px] font-bold rounded-lg cursor-pointer flex items-center justify-center space-x-1 ${
            activeTab === 'pinned' ? 'bg-white shadow-3xs border border-slate-200/60' : 'text-slate-500 hover:bg-slate-100'
          }`}
        >
          <span>📌 Pinned</span>
          {pinnedAnchorIds.length > 0 && <span className="bg-indigo-600 text-white text-[8.5px] font-black px-1.5 rounded-full">{pinnedAnchorIds.length}</span>}
        </button>
      </div>

      <div className="flex-1 overflow-y-auto custom-scrollbar p-3">
        {activeTab === 'browse' && (
          <div className="space-y-4">
            {/* Active Job State Progress Panel */}
            {activeJob && activeJob.status === 'running' && (
              <div className="bg-gradient-to-br from-indigo-50/90 to-violet-50/90 border border-indigo-150 rounded-xl p-4.5 space-y-4 shadow-2xs relative overflow-hidden backdrop-blur-xs select-none">
                <div className="absolute -right-6 -top-6 w-20 h-20 rounded-full bg-indigo-400/20 blur-xl pointer-events-none" />
                
                <div className="flex items-start justify-between">
                  <div className="space-y-0.5">
                    <span className="text-[9px] font-black text-indigo-600 bg-indigo-100/80 px-2 py-0.5 rounded-full uppercase tracking-wider">
                      {activeJob.type === 'discovery' ? 'Phase 1: Discovery' : 'Phase 2: Deep Extraction'}
                    </span>
                    <h4 className="text-xs font-bold text-slate-800 flex items-center gap-1.5 mt-1.5">
                      <Loader2 className="w-3.5 h-3.5 text-indigo-600 animate-spin shrink-0" />
                      <span>{activeJob.type === 'discovery' ? 'Scanning ETL Workspace' : 'Extracting Lineage'}</span>
                    </h4>
                  </div>
                  <span className="text-[10px] font-bold text-indigo-600 font-mono bg-white border border-indigo-100 rounded-md px-1.5 py-0.5 shadow-3xs">
                    {(() => {
                      const elapsed = activeJob.timeElapsed;
                      const remaining = activeJob.timeRemaining;
                      const total = elapsed + remaining;
                      return total > 0 ? Math.min(100, Math.round((elapsed / total) * 100)) : 0;
                    })()}%
                  </span>
                </div>

                {/* Progress bar */}
                <div className="space-y-2">
                  <div className="w-full bg-slate-200/70 h-2 rounded-full overflow-hidden border border-slate-300/40">
                    <div 
                      className="bg-gradient-to-r from-indigo-500 to-violet-600 h-full rounded-full transition-all duration-300 ease-out"
                      style={{ 
                        width: `${(() => {
                          const elapsed = activeJob.timeElapsed;
                          const remaining = activeJob.timeRemaining;
                          const total = elapsed + remaining;
                          return total > 0 ? Math.min(100, Math.round((elapsed / total) * 100)) : 0;
                        })()}%` 
                      }}
                    />
                  </div>
                  <div className="flex justify-between text-[9.5px] text-slate-500 font-bold font-mono">
                    <div className="flex items-center gap-1">
                      <Clock size={10} className="text-slate-400" />
                      <span>Elapsed: {formatTime(activeJob.timeElapsed)}</span>
                    </div>
                    <div>
                      <span>Est: {formatTime(activeJob.timeRemaining)} left</span>
                    </div>
                  </div>
                </div>

                {/* Checklist steps */}
                <div className="border-t border-indigo-100/60 pt-3.5 space-y-2">
                  <span className="text-[8.5px] font-extrabold text-slate-400 uppercase tracking-widest block">Progress Checklist</span>
                  <div className="space-y-1.5">
                    <div className="flex items-center text-[10.5px] font-semibold text-emerald-700 gap-2">
                      <CheckCircle className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                      <span>Job submitted successfully</span>
                    </div>
                    {activeJob.type === 'discovery' ? (
                      <>
                        <div className="flex items-center text-[10.5px] font-semibold text-indigo-750 gap-2">
                          <Loader2 className="w-3.5 h-3.5 animate-spin text-indigo-500 shrink-0" />
                          <span>Analyzing scripts & DAGs</span>
                        </div>
                        <div className="flex items-center text-[10.5px] font-semibold text-slate-400 gap-2">
                          <div className="w-3.5 h-3.5 border border-slate-350 rounded-full shrink-0 flex items-center justify-center text-[8px] font-bold">3</div>
                          <span>Generating topology skeleton</span>
                        </div>
                      </>
                    ) : (
                      <>
                        <div className="flex items-center text-[10.5px] font-semibold text-indigo-750 gap-2">
                          <Loader2 className="w-3.5 h-3.5 animate-spin text-indigo-500 shrink-0" />
                          <span className="truncate">Parsing SQL & columns ({activeJob.workflowId})</span>
                        </div>
                        <div className="flex items-center text-[10.5px] font-semibold text-slate-400 gap-2">
                          <div className="w-3.5 h-3.5 border border-slate-355 rounded-full shrink-0 flex items-center justify-center text-[8px] font-bold">3</div>
                          <span>Mapping column lineage paths</span>
                        </div>
                      </>
                    )}
                  </div>
                </div>

                {/* Interrupt Button */}
                <div className="border-t border-indigo-100/60 pt-3 flex justify-end">
                  <button
                    onClick={handleInterrupt}
                    disabled={isInterrupting}
                    className="w-full py-2 bg-rose-50 border border-rose-200 hover:bg-rose-100 text-rose-700 font-extrabold text-[10.5px] uppercase tracking-wider rounded-lg cursor-pointer flex justify-center items-center gap-1.5 disabled:opacity-50 transition-colors shadow-2xs"
                  >
                    {isInterrupting ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>Interrupting...</span>
                      </>
                    ) : (
                      <>
                        <X className="w-3.5 h-3.5" />
                        <span>Interrupt Running Job</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            )}

            {/* Gorgeous Job Failure Panel */}
            {activeJob && activeJob.status === 'failed' && (
              <div className="bg-rose-50 border border-rose-200 rounded-xl p-4.5 space-y-3.5 shadow-2xs select-none animate-fade-in">
                <div className="flex items-start gap-3">
                  <div className="p-1.5 bg-rose-100 rounded-lg text-rose-600 shrink-0">
                    <AlertCircle size={16} />
                  </div>
                  <div className="space-y-1">
                    <h4 className="text-xs font-bold text-rose-800">
                      {activeJob.type === 'discovery' ? 'Discovery Failed' : 'Extraction Failed'}
                    </h4>
                    <p className="text-[10px] text-rose-600 font-medium leading-relaxed">
                      The execution terminated unexpectedly. Please check your workspace path and backend logs, then try again.
                    </p>
                  </div>
                </div>
                <div className="flex gap-2 pt-1">
                  <button
                    onClick={() => setActiveJob(null)}
                    className="flex-1 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-[10px] rounded-lg cursor-pointer transition-colors text-center border border-slate-200 uppercase tracking-wider"
                  >
                    Dismiss
                  </button>
                  {activeJob.type === 'discovery' && (
                    <button
                      onClick={handleDiscover}
                      className="flex-1 py-1.5 bg-rose-600 hover:bg-rose-700 text-white font-bold text-[10px] rounded-lg cursor-pointer transition-colors text-center uppercase tracking-wider shadow-2xs"
                    >
                      Retry
                    </button>
                  )}
                </div>
              </div>
            )}

            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-3">
              <label className="text-[10px] font-bold text-slate-500 uppercase">Input Path</label>
              <input 
                type="text" 
                value={dirPath}
                onChange={(e) => setDirPath(e.target.value)}
                className="w-full text-xs border border-slate-200 rounded-lg px-2.5 py-1.5 outline-none font-mono text-slate-600 bg-white"
                placeholder="./sandbox_dir"
              />
              <button
                onClick={handleDiscover}
                disabled={discoveryStatus === 'running' || (activeJob && activeJob.status === 'running')}
                className="w-full py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs rounded-lg cursor-pointer flex justify-center disabled:opacity-50"
              >
                {discoveryStatus === 'running' ? 'Discovering...' : 'Discover'}
              </button>
            </div>
            
            <div className="space-y-2">
              <h3 className="text-[11px] font-extrabold text-slate-400 uppercase tracking-widest pl-1 mb-2">Orchestrators</h3>
              {orchestrators.length === 0 && <p className="text-[11px] text-slate-400 pl-1 font-medium">No orchestrators discovered yet.</p>}
              {orchestrators.map(o => (
                <div key={o.id} className="border border-slate-200 rounded-lg bg-white overflow-hidden shadow-xs">
                  <button 
                    onClick={() => setExpandedOrchs(prev => ({ ...prev, [o.id]: !prev[o.id] }))}
                    className="w-full flex items-center px-3 py-2.5 bg-slate-50 hover:bg-slate-100 transition-colors cursor-pointer text-left"
                  >
                    <ChevronRight size={14} className={cn("text-slate-400 transition-transform", expandedOrchs[o.id] ? "rotate-90" : "")}/>
                    <span className="ml-1.5 text-xs font-bold text-slate-700 truncate">{o.name || o.id}</span>
                  </button>
                  {expandedOrchs[o.id] && (
                    <div className="py-1.5 space-y-0.5 bg-white border-t border-slate-100">
                      {workflowsByOrch[o.id]?.length === 0 && <p className="text-[10px] text-slate-400 ml-7 py-1">No workflows found.</p>}
                      {workflowsByOrch[o.id]?.map((wf: any) => (
                        <div key={wf.id} className="flex items-center justify-between ml-3 mr-2 group pl-1.5">
                          <button 
                            onDoubleClick={() => {
                              onNodeClick({ id: wf.id, type: 'workflow', name: wf.name || wf.id, raw: wf });
                            }}
                            onClick={() => renderWorkflow(o.id, wf.id)}
                            className="flex items-center py-2 px-2 hover:bg-indigo-50/50 text-slate-600 hover:text-indigo-700 rounded-md transition-colors text-left text-xs truncate flex-1 cursor-pointer font-medium"
                          >
                            <Activity size={12} className="text-indigo-400 mr-2 shrink-0 border-none"/>
                            <span className="truncate" title="Double click for details">{wf.name || wf.id}</span>
                          </button>
                          
                          <button 
                            onClick={(e) => handleExtract(o.id, wf.id, e)}
                            disabled={extractionStatus[wf.id] === 'running' || extractionStatus[wf.id] === 'completed' || (activeJob && activeJob.status === 'running')}
                            className="ml-2 text-[9px] px-2 py-1 bg-white hover:bg-indigo-50 text-slate-600 hover:text-indigo-700 rounded transition-colors disabled:opacity-50 cursor-pointer border border-slate-200 uppercase font-black tracking-wider shadow-2xs"
                          >
                            {extractionStatus[wf.id] === 'running' ? 'Extracting...' : extractionStatus[wf.id] === 'completed' ? 'Extracted' : 'Extract'}
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {activeTab === 'pinned' && (
          <div className="space-y-4">
            {getPinnedNodesDetails.length === 0 ? (
              <div className="text-center p-6 space-y-3">
                <div className="w-10 h-10 rounded-full bg-slate-100 mx-auto flex items-center justify-center">
                  <Pin size={16} className="text-slate-300" />
                </div>
                <p className="text-[11px] text-slate-400 font-medium">No items pinned yet</p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {getPinnedNodesDetails.map(node => (
                  <div key={node.id} className="p-3 bg-white border border-slate-200 rounded-lg shadow-2xs group">
                    <div className="flex items-start justify-between">
                      <div className="flex items-center gap-2">
                        <span className="text-[9px] font-black text-indigo-500 bg-indigo-50 px-2 py-0.5 rounded-full uppercase tracking-wider">{node.type.replace('_', ' ')}</span>
                      </div>
                      <button onClick={() => onTogglePin?.(node.id)} className="text-indigo-500 cursor-pointer hover:bg-indigo-50 p-1.5 rounded-md transition-colors opacity-0 group-hover:opacity-100 outline-none">
                        <Pin size={12} className="fill-indigo-300"/>
                      </button>
                    </div>
                    <p className="mt-2 text-xs font-bold text-slate-700 truncate" title={node.name}>{node.name}</p>
                    <button 
                      onClick={() => onNodeClick({ id: node.id, type: node.type, name: node.name, raw: node.raw })}
                      className="mt-2.5 text-[10px] px-3 py-1 bg-slate-50 hover:bg-indigo-50 text-slate-600 hover:text-indigo-700 font-bold border border-slate-200 hover:border-indigo-200 rounded-md transition-all cursor-pointer inline-flex items-center"
                    >
                      View Node Details
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
