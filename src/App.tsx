/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useCallback, useMemo, useEffect } from 'react';
import { 
  ReactFlow, 
  Controls, 
  Background, 
  Panel,
  useNodesState,
  useEdgesState,
  ReactFlowProvider,
  MarkerType,
  useReactFlow,
  MiniMap
} from '@xyflow/react';
import { Undo2, Redo2, GitBranch, Upload, Search, Rows3, Columns3, X, Maximize2, ChevronRight, Wrench, Trash2, Plus, ChevronUp, ChevronDown, Download, CheckSquare, FileText, Compass, Eye, EyeOff, Sliders, MapPin, Command, Flame, Terminal, ArrowRight, ArrowLeft } from 'lucide-react';
import { CustomNode } from './components/CustomNode';
import { TreeExplorer } from './components/TreeExplorer';
import { getLayoutedElements, cn } from './utils';
import { buildGraph, ViewState, ViewLevel, getTransformationInputColumnIds, getTransformationOutputColumnIds } from './graphBuilder';
import initialDataJson from './data.json';

const nodeTypes = {
  custom: CustomNode,
};

const getInputColumnId = (raw: any): string | null => {
  if (!raw) return null;
  if (raw.input_column_ids && Array.isArray(raw.input_column_ids) && raw.input_column_ids.length > 0) {
    return raw.input_column_ids[0];
  }
  if (raw.input_column_id) {
    return raw.input_column_id;
  }
  return null;
};

const getOutputColumnId = (raw: any): string | null => {
  if (!raw) return null;
  if (raw.output_column_ids && Array.isArray(raw.output_column_ids) && raw.output_column_ids.length > 0) {
    return raw.output_column_ids[0];
  }
  if (raw.output_column_id) {
    return raw.output_column_id;
  }
  return null;
};



function FlowApp() {
  const { fitView, getNodes, getEdges, setCenter } = useReactFlow();
  const nodeIdToCenterAfterLayout = React.useRef<{ id: string } | null>(null);
  const [graphData, setGraphData] = useState<any>(initialDataJson);
  const [viewStateObj, setViewStateObj] = useState<{ history: ViewState[], currentIndex: number }>({
    history: [{ level: 'GLOBAL_LINEAGE' }],
    currentIndex: 0
  });
  const { history, currentIndex } = viewStateObj;
  const [selectedNodeData, setSelectedNodeData] = useState<any>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [interactiveMode, setInteractiveMode] = useState(true);
  const [layoutDirection, setLayoutDirection] = useState<'LR' | 'TB'>('LR');
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);
  const [searchTypeFilters, setSearchTypeFilters] = useState<string[]>(['orchestrator', 'workflow', 'execution_unit', 'process', 'dataset', 'column', 'transformation']);
  const [showTypeDropdown, setShowTypeDropdown] = useState<boolean>(false);
  const [showSearchSuggestions, setShowSearchSuggestions] = useState<boolean>(false);

  const [expandedRelationsNodeId, setExpandedRelationsNodeId] = useState<string | null>(null);
  const [copiedReport, setCopiedReport] = useState<boolean>(false);
  const [showMinimap, setShowMinimap] = useState<boolean>(false);
  const [showFlowControls, setShowFlowControls] = useState<boolean>(true);
  const [doubleClickFocusId, setDoubleClickFocusId] = useState<string | null>(null);

  // Command Palette & Lineage Navigation States
  const [isPaletteOpen, setIsPaletteOpen] = useState(false);
  const [paletteQuery, setPaletteQuery] = useState('');
  const [paletteCategory, setPaletteCategory] = useState<'all' | 'dataset' | 'column' | 'pipeline'>('all');
  const [paletteSelectedIdx, setPaletteSelectedIdx] = useState(0);

  // Advanced Lineage Tracing & Skipping States
  const [pinnedAnchorIds, setPinnedAnchorIds] = useState<string[]>([]);

  const pinnedAnchorIdsRef = React.useRef<string[]>(pinnedAnchorIds);
  useEffect(() => {
    pinnedAnchorIdsRef.current = pinnedAnchorIds;
  }, [pinnedAnchorIds]);

  const handleTogglePin = useCallback((nodeId: string) => {
    setPinnedAnchorIds(prev => 
      prev.includes(nodeId) ? prev.filter(id => id !== nodeId) : [...prev, nodeId]
    );
  }, []);

  // Hierarchical node collapse/expand state
  const [collapsedNodeIds, setCollapsedNodeIds] = useState<string[]>([]);
  const collapsedNodeIdsRef = React.useRef<string[]>(collapsedNodeIds);
  useEffect(() => {
    collapsedNodeIdsRef.current = collapsedNodeIds;
  }, [collapsedNodeIds]);

  const handleToggleCollapse = useCallback((nodeId: string) => {
    nodeIdToCenterAfterLayout.current = { id: nodeId };
    setCollapsedNodeIds(prev => 
      prev.includes(nodeId) ? prev.filter(id => id !== nodeId) : [...prev, nodeId]
    );
  }, []);

  const getAllCollapsibleIds = useCallback(() => {
    if (!graphData) return [];
    const ids: string[] = [];
    if (graphData.orchestrators) {
      Object.keys(graphData.orchestrators).forEach(id => ids.push(id));
    }
    if (graphData.workflows) {
      Object.keys(graphData.workflows).forEach(id => ids.push(id));
    }
    if (graphData.execution_units) {
      Object.keys(graphData.execution_units).forEach(id => ids.push(id));
    }
    if (graphData.processes) {
      Object.keys(graphData.processes).forEach(id => ids.push(id));
    }
    if (graphData.datasets) {
      Object.keys(graphData.datasets).forEach(id => ids.push(id));
    }
    return ids;
  }, [graphData]);

  // Keyboard shortcut to open Cmd+K Command Palette
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault();
        setIsPaletteOpen(prev => !prev);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const handleSelectPaletteItem = useCallback((nodeId: string, level: string, focusId: string, type: string) => {
    setIsPaletteOpen(false);
    setPaletteQuery('');
    
    setTimeout(() => {
      const currentNodes = getNodes();
      const targetNode = currentNodes.find(n => n.id === nodeId);
      if (targetNode) {
        setSelectedNodeData(targetNode.data);
        fitView({ nodes: [targetNode], duration: 1000, padding: 0.3, maxZoom: 1 });
      }
    }, 150);
  }, [getNodes, fitView]);

  const [rightPanelTab, setRightPanelTab] = useState<'details' | 'settings'>('settings');
  const [isRightPanelOpen, setIsRightPanelOpen] = useState(true);
  const [isSettingsModalOpen, setIsSettingsModalOpen] = useState(false);

  // Auto-switch to Details when a node is selected
  useEffect(() => {
    if (selectedNodeData) {
      setRightPanelTab('details');
      setIsRightPanelOpen(true);
    }
  }, [selectedNodeData]);

  const [nodes, setNodes, onNodesChange] = useNodesState([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState([]);

  // Sync isPinned state to React Flow nodes without layouting or zooming
  useEffect(() => {
    setNodes(nds => nds.map(n => {
      if (n.type === 'custom') {
        const isPinnedNow = pinnedAnchorIds.includes(n.id);
        if (n.data.isPinned !== isPinnedNow) {
          return {
            ...n,
            data: {
              ...n.data,
              isPinned: isPinnedNow
            }
          };
        }
      }
      return n;
    }));
  }, [pinnedAnchorIds, setNodes]);

  const onNodeMouseEnter = useCallback((_: any, node: any) => {
    if (interactiveMode) setHoveredNodeId(node.id);
  }, [interactiveMode]);

  const onNodeMouseLeave = useCallback(() => {
    if (interactiveMode) setHoveredNodeId(null);
  }, [interactiveMode]);

  const currentView = history[currentIndex];

  const getBreadcrumbs = () => {
    const list: Array<{ name: string; view: ViewState }> = [{ name: 'Entire System Lineage', view: { level: 'GLOBAL_LINEAGE' } }];

    if (!graphData || currentView.level === 'GLOBAL_LINEAGE') {
      return list;
    }

    if (currentView.level === 'WORKFLOW_LEVEL' && currentView.focusId) {
      const wf = graphData.workflows[currentView.focusId];
      if (wf) {
        list.push({
          name: wf.name || wf.id,
          view: { level: 'WORKFLOW_LEVEL' as ViewLevel, focusId: currentView.focusId }
        });
      }
    } else if (currentView.level === 'EXECUTION_UNIT_LEVEL' && currentView.focusId) {
      const eu = graphData.execution_units[currentView.focusId];
      if (eu) {
        const wf = graphData.workflows[eu.workflow_id];
        if (wf) {
          list.push({
            name: wf.name || wf.id,
            view: { level: 'WORKFLOW_LEVEL' as ViewLevel, focusId: eu.workflow_id }
          });
        }
        list.push({
          name: eu.name || eu.id,
          view: { level: 'EXECUTION_UNIT_LEVEL' as ViewLevel, focusId: currentView.focusId }
        });
      }
    } else if (currentView.level === 'PROCESS_LEVEL' && currentView.focusId) {
      const p = graphData.processes[currentView.focusId];
      if (p) {
        const eu = graphData.execution_units[p.execution_unit_id];
        if (eu) {
          const wf = graphData.workflows[eu.workflow_id];
          if (wf) {
            list.push({
              name: wf.name || wf.id,
              view: { level: 'WORKFLOW_LEVEL' as ViewLevel, focusId: eu.workflow_id }
            });
          }
          list.push({
            name: eu.name || eu.id,
            view: { level: 'EXECUTION_UNIT_LEVEL' as ViewLevel, focusId: p.execution_unit_id }
          });
        }
        list.push({
          name: p.name || p.id,
          view: { level: 'PROCESS_LEVEL' as ViewLevel, focusId: currentView.focusId }
        });
      }
    } else if (currentView.level === 'DATASET_LEVEL' && currentView.focusId) {
      const ds = graphData.datasets[currentView.focusId];
      if (ds) {
        list.push({
          name: ds.name || ds.id,
          view: { level: 'DATASET_LEVEL' as ViewLevel, focusId: currentView.focusId }
        });
      }
    } else if ((currentView.level === 'COLUMN_LINEAGE' || currentView.level === 'EXPANDED_TRANSFORMATION') && currentView.focusId) {
      const col = graphData.columns[currentView.focusId];
      if (col) {
        const ds = graphData.datasets[col.dataset_id];
        if (ds) {
          list.push({
            name: ds.name || ds.id,
            view: { level: 'DATASET_LEVEL' as ViewLevel, focusId: col.dataset_id }
          });
        }
        list.push({
          name: `${col.name} (Lineage)`,
          view: { level: currentView.level, focusId: currentView.focusId, focusMode: currentView.focusMode, lineageDirection: currentView.lineageDirection }
        });
      }
    } else if (currentView.level === 'GLOBAL_LINEAGE') {
      list.push({
        name: 'Entire System Lineage',
        view: { level: 'GLOBAL_LINEAGE' }
      });
    } else if (currentView.level === 'HIERARCHICAL_LINEAGE') {
      list.push({
        name: 'Interactive Hierarchy',
        view: { level: 'HIERARCHICAL_LINEAGE' }
      });
    }

    return list;
  };


  const handleNodeClickRef = React.useRef<any>(null);

  const updateGraph = useCallback((viewState: ViewState, currentGraphData: any, direction: 'LR' | 'TB') => {
    if (!currentGraphData || !currentGraphData.orchestrators) return;
    const clickHandler = (data: any) => handleNodeClickRef.current?.(data);
    const { nodes: initialNodes, edges: initialEdges } = buildGraph(viewState, currentGraphData, clickHandler, searchTypeFilters, collapsedNodeIds);
    
    // Process edges to have correct arrow configurations
    const styledEdges = initialEdges.map(e => {
      if (e.id.startsWith('VIRTUAL-')) {
        const isReadWrite = e.label === 'READS/WRITES (virtual)';
        if (isReadWrite) {
          return {
            ...e,
            markerStart: {
              type: MarkerType.ArrowClosed,
              width: 15,
              height: 15,
              color: '#0d9488',
              orient: 'auto-start-reverse',
            },
            markerEnd: {
              type: MarkerType.ArrowClosed,
              width: 15,
              height: 15,
              color: '#0d9488',
            },
            data: { ...e.data, originalAnimated: e.animated },
          };
        }
        return {
          ...e,
          markerEnd: {
            type: MarkerType.ArrowClosed,
            width: 15,
            height: 15,
            color: '#4f46e5',
          },
          data: { ...e.data, originalAnimated: e.animated },
        };
      }
      if (e.data?.originalType === 'DEPENDS_ON' || e.label === 'DEPENDS_ON') {
        return {
          ...e,
          markerStart: {
            type: MarkerType.ArrowClosed,
            width: 15,
            height: 15,
            color: '#94a3b8',
            orient: 'auto-start-reverse',
          },
          data: { ...e.data, originalAnimated: e.animated },
        };
      }
      return {
        ...e,
        markerEnd: {
          type: MarkerType.ArrowClosed,
          width: 15,
          height: 15,
          color: '#94a3b8',
        },
        data: { ...e.data, originalAnimated: e.animated },
      };
    });

    // Map pin settings and collapse settings to each node
    const mappedNodes = initialNodes.map(n => {
      if (n.type === 'custom') {
        return {
          ...n,
          data: {
            ...n.data,
            isPinned: pinnedAnchorIdsRef.current.includes(n.id),
            onTogglePin: (id: string) => handleTogglePin(id),
            onToggleCollapse: (id: string) => handleToggleCollapse(id),
          }
        };
      }
      return n;
    });

    const { nodes: layoutedNodes, edges: layoutedEdges } = getLayoutedElements(mappedNodes, styledEdges, direction);
    setNodes(layoutedNodes);
    setEdges(layoutedEdges);

    setTimeout(() => {
      window.requestAnimationFrame(() => {
        const targetNodeInfo = nodeIdToCenterAfterLayout.current;
        if (targetNodeInfo) {
          const targetNode = layoutedNodes.find(n => n.id === targetNodeInfo.id);
          if (targetNode) {
            setCenter(targetNode.position.x + 140, targetNode.position.y + 60, { zoom: 1.15, duration: 800 });
            nodeIdToCenterAfterLayout.current = null;
            return;
          }
        }
        fitView({ nodes: layoutedNodes, padding: 0.2, duration: 800, maxZoom: 1 });
      });
    }, 50);
  }, [setNodes, setEdges, fitView, setCenter, handleTogglePin, searchTypeFilters, collapsedNodeIds, handleToggleCollapse]);

  // Dynamically realign only currently visible nodes and edges inside the viewport
  const realignLayout = useCallback(() => {
    const currentNodes = getNodes();
    const currentEdges = getEdges();

    // Filter to get only visible (unhidden) nodes and edges
    const visibleNodes = currentNodes.filter(n => !n.hidden);
    const visibleEdges = currentEdges.filter(e => !e.hidden);

    if (visibleNodes.length === 0) return;

    // Shallow copy of visible nodes with reset coordinates for dagre calculation
    const nodesToLayout = visibleNodes.map(n => ({
      ...n,
      position: { x: 0, y: 0 }
    }));

    // Perform dagre layout on the visible nodes and edges
    const { nodes: layoutedNodes } = getLayoutedElements(nodesToLayout, visibleEdges, layoutDirection);

    // Build position map
    const positionMap = new Map<string, { x: number; y: number }>();
    layoutedNodes.forEach(n => {
      positionMap.set(n.id, n.position);
    });

    // Update positions of the visible nodes in the React Flow nodes state
    setNodes(nds => nds.map(n => {
      const newPos = positionMap.get(n.id);
      if (newPos) {
        return {
          ...n,
          position: newPos
        };
      }
      return n;
    }));

    // Focus camera on the new layouted bounds or target node
    setTimeout(() => {
      window.requestAnimationFrame(() => {
        const targetNodeInfo = nodeIdToCenterAfterLayout.current;
        if (targetNodeInfo) {
          const targetNode = layoutedNodes.find(n => n.id === targetNodeInfo.id);
          if (targetNode) {
            setCenter(targetNode.position.x + 140, targetNode.position.y + 60, { zoom: 1.15, duration: 800 });
            nodeIdToCenterAfterLayout.current = null;
            return;
          }
        }
        fitView({ nodes: layoutedNodes, padding: 0.2, duration: 800, maxZoom: 1 });
      });
    }, 100);
  }, [getNodes, getEdges, layoutDirection, setNodes, fitView, setCenter, searchTypeFilters, collapsedNodeIds, handleTogglePin, handleToggleCollapse]);

  // Initial graph load and subsequent view/filter changes
  React.useEffect(() => {
    updateGraph(currentView, graphData, layoutDirection);
  }, [currentView, graphData, layoutDirection, searchTypeFilters, collapsedNodeIds, updateGraph]);

  // Clear search query on view level changes only
  React.useEffect(() => {
    setSearchQuery('');
  }, [currentView]);

  const pushView = (newState: ViewState) => {
    setViewStateObj(prev => {
      const newHistory = prev.history.slice(0, prev.currentIndex + 1);
      
      // Prevent Pushing identical view
      const current = newHistory[newHistory.length - 1];
      if (
        current && 
        current.level === newState.level && 
        current.focusId === newState.focusId &&
        current.focusMode === newState.focusMode &&
        current.lineageDirection === newState.lineageDirection &&
        current.doubleClickFocusId === newState.doubleClickFocusId
      ) {
        return prev;
      }
      
      newHistory.push(newState);
      return {
        history: newHistory,
        currentIndex: newHistory.length - 1
      };
    });
  };

  const undo = () => {
    setViewStateObj(prev => ({
      ...prev,
      currentIndex: prev.currentIndex > 0 ? prev.currentIndex - 1 : prev.currentIndex
    }));
  };

  const redo = () => {
    setViewStateObj(prev => ({
      ...prev,
      currentIndex: prev.currentIndex < prev.history.length - 1 ? prev.currentIndex + 1 : prev.currentIndex
    }));
  };

  const reset = () => {
    setViewStateObj({
      history: [{ level: 'GLOBAL_LINEAGE' }],
      currentIndex: 0
    });
    setSelectedNodeData(null);
  };

  const handleFileUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const json = JSON.parse(e.target?.result as string);
        setGraphData(json);
        setViewStateObj({
          history: [{ level: 'GLOBAL_LINEAGE' }],
          currentIndex: 0
        });
        setSelectedNodeData(null);
      } catch (error) {
        alert("Invalid JSON file");
      }
    };
    reader.readAsText(file);
    event.target.value = ''; // Reset input to allow re-uploading the same file
  };



  const getDrillDownButtonText = (type: string) => {
    switch (type) {
      case 'workflow': return "Explore Workflow";
      case 'execution_unit': return "Explore Execution Unit";
      case 'process': return "Explore Process Details";
      case 'dataset': return "Explore Dataset Schema";
      case 'column': return "Trace Column Lineage";
      case 'transformation': return "Explore Parent Process";
      default: return "Drill Down View";
    }
  };

  const getDrillDownTarget = (data: any) => {
    const rawType = data.type;
    const id = data.id;

    if (rawType === 'workflow') {
      return { level: 'WORKFLOW_LEVEL' as ViewLevel, focusId: id };
    } else if (rawType === 'execution_unit') {
      return { level: 'EXECUTION_UNIT_LEVEL' as ViewLevel, focusId: id };
    } else if (rawType === 'process') {
      return { level: 'PROCESS_LEVEL' as ViewLevel, focusId: id };
    } else if (rawType === 'dataset') {
      return { level: 'DATASET_LEVEL' as ViewLevel, focusId: id };
    } else if (rawType === 'column') {
      return { level: 'COLUMN_LINEAGE' as ViewLevel, focusId: id, focusMode: false };
    } else if (rawType === 'transformation') {
      const processId = data.raw?.process_id;
      if (processId) {
        return { level: 'PROCESS_LEVEL' as ViewLevel, focusId: processId };
      }
    }
    return null;
  };

  const allSystemNodes = useMemo(() => {
    if (!graphData) return [];
    const list: Array<{ id: string; name: string; type: string; parentContext?: string; raw: any }> = [];

    const getParentContextLocal = (type: string, item: any) => {
      if (!item) return undefined;
      if (type === 'column' && item.dataset_id) {
        const ds = graphData.datasets?.[item.dataset_id];
        return ds ? `DS: ${ds.name || ds.id}` : undefined;
      }
      if (type === 'transformation' && item.process_id) {
        const proc = graphData.processes?.[item.process_id];
        return proc ? `Proc: ${proc.name || proc.id}` : undefined;
      }
      if (type === 'process' && item.execution_unit_id) {
        const eu = graphData.execution_units?.[item.execution_unit_id];
        return eu ? `Job: ${eu.name || eu.id}` : undefined;
      }
      if (type === 'execution_unit' && item.workflow_id) {
        const wf = graphData.workflows?.[item.workflow_id];
        return wf ? `Workflow: ${wf.name || wf.id}` : undefined;
      }
      if (type === 'workflow' && item.orchestrator_id) {
        const orch = graphData.orchestrators?.[item.orchestrator_id];
        return orch ? `System: ${orch.name || orch.id}` : undefined;
      }
      return undefined;
    };

    if (graphData.orchestrators) {
      Object.values(graphData.orchestrators).forEach((item: any) => {
        list.push({ id: item.id, name: item.name || item.id, type: 'orchestrator', raw: item });
      });
    }
    if (graphData.workflows) {
      Object.values(graphData.workflows).forEach((item: any) => {
        list.push({ id: item.id, name: item.name || item.id, type: 'workflow', raw: item, parentContext: getParentContextLocal('workflow', item) });
      });
    }
    if (graphData.execution_units) {
      Object.values(graphData.execution_units).forEach((item: any) => {
        list.push({ id: item.id, name: item.name || item.id, type: 'execution_unit', raw: item, parentContext: getParentContextLocal('execution_unit', item) });
      });
    }
    if (graphData.processes) {
      Object.values(graphData.processes).forEach((item: any) => {
        list.push({ id: item.id, name: item.name || item.id, type: 'process', raw: item, parentContext: getParentContextLocal('process', item) });
      });
    }
    if (graphData.datasets) {
      Object.values(graphData.datasets).forEach((item: any) => {
        list.push({ id: item.id, name: item.name || item.id, type: 'dataset', raw: item });
      });
    }
    if (graphData.columns) {
      Object.values(graphData.columns).forEach((item: any) => {
        list.push({ id: item.id, name: item.name || item.id, type: 'column', raw: item, parentContext: getParentContextLocal('column', item) });
      });
    }
    if (graphData.transformations) {
      Object.values(graphData.transformations).forEach((item: any) => {
        list.push({ id: item.id, name: item.name || item.id, type: 'transformation', raw: item, parentContext: getParentContextLocal('transformation', item) });
      });
    }

    return list;
  }, [graphData]);

  const filteredSuggestions = useMemo(() => {
    if (!searchQuery.trim()) return [];
    const query = searchQuery.toLowerCase();
    return allSystemNodes.filter(node => {
      if (searchTypeFilters.length > 0 && !searchTypeFilters.includes(node.type)) {
        return false;
      }
      return node.id.toLowerCase().includes(query) || node.name.toLowerCase().includes(query);
    }).slice(0, 15);
  }, [allSystemNodes, searchQuery, searchTypeFilters]);

  const selectAndCenterNode = useCallback((nodeId: string, nodeType: string, rawItem: any) => {
    const existingNode = nodes.find(n => n.id === nodeId);
    if (existingNode) {
      // Clear any pending layout centering requests to prevent animation conflicts
      nodeIdToCenterAfterLayout.current = null;

      setSelectedNodeData({ 
        id: nodeId, 
        type: nodeType, 
        name: existingNode.data?.name || nodeId, 
        raw: rawItem || existingNode.data?.raw 
      });
      setCenter(existingNode.position.x + 140, existingNode.position.y + 60, { zoom: 1.15, duration: 800 });
    } else {
      // Stage centering ref only for the new view level layout
      nodeIdToCenterAfterLayout.current = { id: nodeId };

      const targetView = getDrillDownTarget({ id: nodeId, type: nodeType, raw: rawItem });
      if (targetView) {
        pushView(targetView);
        setTimeout(() => {
          setSelectedNodeData({ 
            id: nodeId, 
            type: nodeType, 
            name: rawItem?.name || nodeId, 
            raw: rawItem || (allSystemNodes.find(n => n.id === nodeId)?.raw)
          });
        }, 150);

        // Reset search type filters only on drilldown, keeping array reference stable
        const defaultFilters = ['orchestrator', 'workflow', 'execution_unit', 'process', 'dataset', 'column', 'transformation'];
        setSearchTypeFilters(prev => {
          if (prev.length === defaultFilters.length && prev.every(t => defaultFilters.includes(t))) {
            return prev;
          }
          return defaultFilters;
        });
      }
    }
    setSearchQuery('');
    setShowSearchSuggestions(false);
  }, [nodes, setCenter, pushView, allSystemNodes]);

  const handleNodeClick = useCallback((data: any) => {
    selectAndCenterNode(data.id, data.type, data.raw);
  }, [selectAndCenterNode]);

  // Dynamic computations for Lineage Q&A Insights
  const columnAffectingProcs = useMemo(() => {
    if (!selectedNodeData || selectedNodeData.type !== 'column' || !graphData) return [];
    const colId = selectedNodeData.id;
    const list = new Set<string>();
    Object.values(graphData.transformations || {}).forEach((t: any) => {
      const outputIds = getTransformationOutputColumnIds(t) || [];
      if (outputIds.includes(colId)) {
        list.add(t.process_id);
      }
    });
    return Array.from(list).map(id => graphData.processes?.[id]).filter(Boolean);
  }, [selectedNodeData, graphData]);

  const processReadWriteDS = useMemo(() => {
    if (!selectedNodeData || selectedNodeData.type !== 'process' || !graphData) return null;
    const proc = selectedNodeData.raw;
    const inputs = (proc?.input_dataset_ids || []).map((id: string) => graphData.datasets?.[id]).filter(Boolean);
    const outputs = (proc?.output_dataset_ids || []).map((id: string) => graphData.datasets?.[id]).filter(Boolean);
    return { inputs, outputs };
  }, [selectedNodeData, graphData]);

  const processAffectedCols = useMemo(() => {
    if (!selectedNodeData || selectedNodeData.type !== 'process' || !graphData) return [];
    const procId = selectedNodeData.id;
    const list = new Set<string>();
    Object.values(graphData.transformations || {}).forEach((t: any) => {
      if (t.process_id === procId) {
        (getTransformationOutputColumnIds(t) || []).forEach((cId: string) => list.add(cId));
      }
    });
    return Array.from(list).map(id => graphData.columns?.[id]).filter(Boolean);
  }, [selectedNodeData, graphData]);

  const workflowStatsAndLineage = useMemo(() => {
    if (!selectedNodeData || selectedNodeData.type !== 'workflow' || !graphData) return null;
    const wfId = selectedNodeData.id;
    const jobs = Object.values(graphData.execution_units || {}).filter((eu: any) => eu.workflow_id === wfId);
    const jobIds = jobs.map((eu: any) => eu.id);
    const procs = Object.values(graphData.processes || {}).filter((p: any) => jobIds.includes(p.execution_unit_id));
    
    const inputDS = new Set<string>();
    const outputDS = new Set<string>();
    const affectedCols = new Set<string>();

    procs.forEach((p: any) => {
      (p.input_dataset_ids || []).forEach((dId: string) => inputDS.add(dId));
      (p.output_dataset_ids || []).forEach((dId: string) => outputDS.add(dId));
      
      Object.values(graphData.transformations || {}).forEach((t: any) => {
        if (t.process_id === p.id) {
          (getTransformationOutputColumnIds(t) || []).forEach((cId: string) => {
            affectedCols.add(cId);
          });
        }
      });
    });

    return {
      inputs: Array.from(inputDS).map(id => graphData.datasets?.[id]).filter(Boolean),
      outputs: Array.from(outputDS).map(id => graphData.datasets?.[id]).filter(Boolean),
      affectedCols: Array.from(affectedCols).map(id => graphData.columns?.[id]).filter(Boolean),
    };
  }, [selectedNodeData, graphData]);

  const canDrillDown = (type: string, raw: any) => {
    if (['workflow', 'execution_unit', 'process', 'dataset', 'column'].includes(type)) return true;
    if (type === 'transformation' && raw?.process_id) return true;
    return false;
  };

  const getSelectedNodeChildrenCount = () => {
    if (!selectedNodeData || !graphData) return 0;
    const { id, type } = selectedNodeData;
    if (type === 'dataset' && graphData.datasets && graphData.columns) {
      return Object.values(graphData.columns).filter((c: any) => c.dataset_id === id).length;
    } else if (type === 'process' && graphData.processes && graphData.transformations) {
      return Object.values(graphData.transformations).filter((t: any) => t.process_id === id).length;
    } else if (type === 'execution_unit' && graphData.execution_units && graphData.processes) {
      return Object.values(graphData.processes).filter((p: any) => p.execution_unit_id === id).length;
    } else if (type === 'workflow' && graphData.workflows && graphData.execution_units) {
      return Object.values(graphData.execution_units).filter((u: any) => u.workflow_id === id).length;
    } else if (type === 'orchestrator' && graphData.orchestrators && graphData.workflows) {
      return Object.values(graphData.workflows).filter((w: any) => w.orchestrator_id === id).length;
    }
    return 0;
  };

  const handleDrillDown = (data: any) => {
    const target = getDrillDownTarget(data);
    if (target) {
      pushView(target);
    }
  };

  const handleNodeDoubleClick = useCallback((event: any, node: any) => {
    if (node && node.id) {
      const isAlreadyFocused = doubleClickFocusId === node.id;
      const nextFocusId = isAlreadyFocused ? null : node.id;

      if (nextFocusId) {
        setSelectedNodeData({
          id: node.id,
          type: node.data?.type || '',
          name: node.data?.name || node.id,
          raw: node.data?.raw || node
        });
      }

      pushView({
        ...currentView,
        doubleClickFocusId: nextFocusId
      });

      // Call fit view smoothly so the isolated set is centered nicely
      setTimeout(() => {
        try {
          const visibleNodes = getNodes().filter(n => !n.hidden);
          if (visibleNodes.length > 0) {
            fitView({ nodes: visibleNodes, padding: 0.3, duration: 800 });
          } else {
            fitView({ padding: 0.3, duration: 800 });
          }
        } catch (e) {
          console.error(e);
        }
      }, 100);
    }
  }, [doubleClickFocusId, currentView, pushView, setSelectedNodeData, fitView, getNodes]);

  handleNodeClickRef.current = handleNodeClick;

  const toggleExpanded = () => {
    if (currentView.level === 'COLUMN_LINEAGE') {
      pushView({ ...currentView, level: 'EXPANDED_TRANSFORMATION' });
    } else if (currentView.level === 'EXPANDED_TRANSFORMATION') {
      pushView({ ...currentView, level: 'COLUMN_LINEAGE' });
    }
  };

  const toggleFocusMode = () => {
    pushView({ ...currentView, focusMode: !currentView.focusMode });
  };

  useEffect(() => {
    setNodes((nds) => 
      nds.map((node) => {
        const query = searchQuery.toLowerCase();
        const matches = !searchQuery || 
          node.id?.toLowerCase().includes(query) || 
          node.data.name?.toLowerCase().includes(query);
        return {
          ...node,
          data: {
            ...node.data,
            hiddenBySearch: !matches,
          }
        };
      })
    );
  }, [searchQuery, setNodes]);

  const getNodeTypeFromGraph = useCallback((id: string) => {
    if (!graphData) return '';
    if (graphData.columns?.[id]) return 'column';
    if (graphData.datasets?.[id]) return 'dataset';
    if (graphData.transformations?.[id]) return 'transformation';
    if (graphData.processes?.[id]) return 'process';
    if (graphData.execution_units?.[id]) return 'execution_unit';
    if (graphData.workflows?.[id]) return 'workflow';
    if (graphData.orchestrators?.[id]) return 'orchestrator';
    return '';
  }, [graphData]);

  useEffect(() => {
    // Determine active highlight source
    // Priority: Hovered node > Single-clicked node > Double-clicked isolated node
    const activeHighlightId = hoveredNodeId || selectedNodeData?.id || doubleClickFocusId;

    setEdges(eds => {
      // 1. Calculate active highlight sets recursively using iterative BFS on the LIVE `eds` parameter!
      const activeUpstreamIds = new Set<string>();
      const activeDownstreamIds = new Set<string>();

      if (activeHighlightId) {
        activeUpstreamIds.add(activeHighlightId);
        activeDownstreamIds.add(activeHighlightId);

        // BFS Upstream
        const upQueue = [activeHighlightId];
        while (upQueue.length > 0) {
          const curr = upQueue.shift()!;
          eds.forEach(e => {
            if (e.target === curr && !activeUpstreamIds.has(e.source)) {
              activeUpstreamIds.add(e.source);
              upQueue.push(e.source);
            }
          });
        }

        // BFS Downstream
        const downQueue = [activeHighlightId];
        while (downQueue.length > 0) {
          const curr = downQueue.shift()!;
          eds.forEach(e => {
            if (e.source === curr && !activeDownstreamIds.has(e.target)) {
              activeDownstreamIds.add(e.target);
              downQueue.push(e.target);
            }
          });
        }
      }

      // 2. If doubleClickFocusId is set, calculate the isolation sets (base lineage of focus node)
      const isolatedVisibleIds = new Set<string>();
      if (doubleClickFocusId) {
        isolatedVisibleIds.add(doubleClickFocusId);
        
        // BFS Upstream from focus node
        const upQueue = [doubleClickFocusId];
        while (upQueue.length > 0) {
          const curr = upQueue.shift()!;
          eds.forEach(e => {
            if (e.target === curr && !isolatedVisibleIds.has(e.source)) {
              isolatedVisibleIds.add(e.source);
              upQueue.push(e.source);
            }
          });
        }

        // BFS Downstream from focus node
        const downQueue = [doubleClickFocusId];
        while (downQueue.length > 0) {
          const curr = downQueue.shift()!;
          eds.forEach(e => {
            if (e.source === curr && !isolatedVisibleIds.has(e.target)) {
              isolatedVisibleIds.add(e.target);
              downQueue.push(e.target);
            }
          });
        }
      }

      // 3. Keep node state updated synchronously inside setNodes!
      setNodes(nds => nds.map(n => {
        // If double click focus is active, any node outside of focus lineage goes hidden
        const isOutsideFolder = doubleClickFocusId && !isolatedVisibleIds.has(n.id);
        
        // Let's determine if the type matches the filter
        const isTypeHidden = !searchTypeFilters.includes(n.data?.type);

        if (isOutsideFolder || isTypeHidden) {
          return {
            ...n,
            hidden: true,
            data: { ...n.data, interactiveState: 'dimmed' }
          };
        }

        // Determine highlighted state
        let state = 'normal';
        if (activeHighlightId) {
          if (n.id === activeHighlightId) {
            state = 'hovered';
          } else {
            const typeMatches = searchTypeFilters.includes(n.data?.type);
            if (typeMatches) {
              if (activeUpstreamIds.has(n.id)) {
                state = 'upstream';
              } else if (activeDownstreamIds.has(n.id)) {
                state = 'downstream';
              } else {
                state = 'dimmed';
              }
            } else {
              state = 'dimmed';
            }
          }
        }

        return {
          ...n,
          hidden: false,
          data: { ...n.data, interactiveState: state }
        };
      }));

      // 4. Update edges colors, styling, animations and visibility
      return eds.map(e => {
        // Under double-click isolation, completely block edges that connect outside the visible isolation lineage
        const isOutsideEdge = doubleClickFocusId && (!isolatedVisibleIds.has(e.source) || !isolatedVisibleIds.has(e.target));
        
        const sourceNodeType = getNodeTypeFromGraph(e.source);
        const targetNodeType = getNodeTypeFromGraph(e.target);

        const isTypeFilteredEdge = !searchTypeFilters.includes(sourceNodeType) || !searchTypeFilters.includes(targetNodeType);

        if (isOutsideEdge || isTypeFilteredEdge) {
          return {
            ...e,
            hidden: true
          };
        }

        let animated = e.data?.originalAnimated || false;
        let stroke = '#cbd5e1';
        let width = 2;
        let opacity = 1;

        if (activeHighlightId) {
          const edgeInActiveUpstream = activeUpstreamIds.has(e.source) && activeUpstreamIds.has(e.target) && !activeDownstreamIds.has(e.source);
          const edgeInActiveDownstream = activeDownstreamIds.has(e.source) && activeDownstreamIds.has(e.target) && !activeUpstreamIds.has(e.target);

          const sourceTypeMatches = e.source === activeHighlightId || searchTypeFilters.includes(sourceNodeType);
          const targetTypeMatches = e.target === activeHighlightId || searchTypeFilters.includes(targetNodeType);
          const pathMatchesFilter = sourceTypeMatches && targetTypeMatches;

          if (edgeInActiveUpstream && pathMatchesFilter) {
            stroke = '#f59e0b'; // upstream yellow/amber
            width = 3.5;
            opacity = 1;
            animated = true;
          } else if (edgeInActiveDownstream && pathMatchesFilter) {
            stroke = '#3b82f6'; // downstream blue
            width = 3.5;
            opacity = 1;
            animated = true;
          } else if ((e.source === activeHighlightId || e.target === activeHighlightId) && pathMatchesFilter) {
            if (activeUpstreamIds.has(e.source)) {
              stroke = '#f59e0b';
              width = 3.5;
              opacity = 1;
              animated = true;
            } else if (activeDownstreamIds.has(e.target)) {
               stroke = '#3b82f6';
              width = 3.5;
              opacity = 1;
              animated = true;
            }
          } else {
            // Part of the active highlighted state is active, but this specific edge is not on highlights
            opacity = 0.15;
            width = 1.5;
            stroke = '#e2e8f0';
          }
        }

        return {
          ...e,
          hidden: false,
          animated,
          style: { ...e.style, stroke, strokeWidth: width, opacity }
        };
      });
    });
  }, [hoveredNodeId, selectedNodeData, searchTypeFilters, getNodeTypeFromGraph, doubleClickFocusId, setNodes, setEdges]);

  // Handle automatic canvas refit/realignment when filters change
  useEffect(() => {
    const timer = setTimeout(() => {
      window.requestAnimationFrame(() => {
        realignLayout();
      });
    }, 150);
    return () => clearTimeout(timer);
  }, [searchTypeFilters, realignLayout]);

  // Sync double click focus and selectedNodeData with currentView for Undo/Redo & navigation support
  useEffect(() => {
    const focusId = currentView?.doubleClickFocusId || null;
    setDoubleClickFocusId(focusId);

    // If we transitioned (due to undo/redo or level navigation) to a state that actually had an isolated focus,
    // ensure the corresponding selectedNodeData is restored so the highlights and info card are shown.
    if (focusId) {
      const match = allSystemNodes.find(n => n.id === focusId);
      if (match) {
        setSelectedNodeData({
          id: match.id,
          type: match.type,
          name: match.name,
          raw: match.raw
        });
      }
    } else {
      // If the view state has cleared doubleClickFocusId, we clear selections if we aren't focused on standard level-level elements
      if (!currentView?.focusId) {
        setSelectedNodeData(null);
      }
    }
  }, [currentView, allSystemNodes]);

  return (
    <div className="h-screen w-full flex flex-col bg-slate-50/70 overflow-hidden">      <header className="h-16 bg-white border-b border-slate-205 flex items-center justify-between px-6 z-10 shrink-0 shadow-2xs">
        <div className="flex items-center space-x-2 text-slate-800 min-w-0 flex-1 mr-4">
          <div className="p-1.5 bg-indigo-50 border border-indigo-100 text-indigo-600 rounded-lg shrink-0">
            <GitBranch size={18} />
          </div>
          <div className="flex items-center space-x-1.5 overflow-x-auto whitespace-nowrap min-w-0 flex-1 py-1 select-none scrollbar-none">
            <span className="font-extrabold tracking-tight text-slate-800 text-sm mr-1 hidden xl:inline-block shrink-0">Lineage Explorer</span>
            <span className="text-slate-300 hidden xl:inline-block shrink-0">/</span>
            {getBreadcrumbs().map((bc, idx, arr) => (
              <React.Fragment key={idx}>
                {idx > 0 && <ChevronRight size={12} className="text-slate-400 shrink-0" />}
                <button
                  onClick={() => pushView(bc.view)}
                  disabled={idx === arr.length - 1}
                  className={`px-2.5 py-1 rounded-md transition-all text-xs font-semibold shrink-0 cursor-pointer ${
                    idx === arr.length - 1
                      ? 'text-slate-800 bg-slate-100 font-bold border border-slate-200/40'
                      : 'text-indigo-600 hover:text-indigo-800 hover:bg-indigo-50/50'
                  }`}
                  title={bc.name}
                >
                  <span className="max-w-[90px] sm:max-w-[150px] md:max-w-[200px] truncate block">
                    {bc.name}
                  </span>
                </button>
              </React.Fragment>
            ))}
          </div>
        </div>
        
        <div className="flex items-center space-x-3">
          {/* Custom Checkbox-based Dropdown Search */}
          <div className="relative flex items-center space-x-1.5 shrink-0">
            {/* Unified search input and type filter block */}
            <div className="relative flex items-center border border-slate-200 hover:border-slate-300 focus-within:border-indigo-500 focus-within:ring-2 focus-within:ring-indigo-100 rounded-lg bg-slate-50 transition-all p-1 px-2.5 shrink-0">
              <Search className="text-slate-400 shrink-0" size={14} />
              <input 
                type="text" 
                placeholder="Search items..." 
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setShowSearchSuggestions(true);
                }}
                onFocus={() => setShowSearchSuggestions(true)}
                className="pl-2 pr-1 py-0.5 text-xs bg-transparent focus:outline-none w-32 md:w-44 text-slate-700 font-medium"
              />
              
              <div className="w-px h-4 bg-slate-200 mx-1.5" />

              {/* Type Filter trigger */}
              <button
                onClick={() => setShowTypeDropdown(!showTypeDropdown)}
                className="px-1.5 py-0.5 bg-white hover:bg-slate-100 text-slate-650 text-[10px] font-bold rounded border border-slate-205 flex items-center space-x-1 transition-colors cursor-pointer select-none"
                title="Select node types to filter search and path highlighting"
              >
                <Sliders size={11} className="text-slate-500" />
                <span className="max-w-[80px] truncate block font-extrabold text-[10px]">
                  {(() => {
                    const CONFIG = [
                      { id: 'orchestrator', label: 'Orchs' },
                      { id: 'workflow', label: 'Wfs' },
                      { id: 'execution_unit', label: 'Jobs' },
                      { id: 'process', label: 'Procs' },
                      { id: 'dataset', label: 'Dss' },
                      { id: 'column', label: 'Cols' },
                      { id: 'transformation', label: 'Trsf' }
                    ];
                    if (searchTypeFilters.length === 7) return 'All Types';
                    if (searchTypeFilters.length === 0) return 'No Types';
                    if (searchTypeFilters.length <= 2) {
                      return searchTypeFilters.map(t => {
                        const found = CONFIG.find(c => c.id === t);
                        return found ? found.label : t;
                      }).join(', ');
                    }
                    return `${searchTypeFilters.length} Types`;
                  })()}
                </span>
                <ChevronDown size={10} className={`text-slate-400 transition-transform duration-200 ${showTypeDropdown ? 'rotate-180' : ''}`} />
              </button>

              {showTypeDropdown && (
                <>
                  <div 
                    className="fixed inset-0 z-40" 
                    onClick={() => setShowTypeDropdown(false)} 
                  />
                  <div className="absolute right-0 top-full mt-2 w-56 bg-white border border-slate-205 shadow-xl rounded-lg p-2.5 z-50 flex flex-col space-y-1 select-none animate-zoom-in">
                    <div className="px-1.5 py-0.5 text-[9px] font-bold text-slate-400 uppercase tracking-wider border-b border-slate-100 flex items-center justify-between">
                      <span>Node Type Filters</span>
                      <div className="flex space-x-1.5">
                        <button
                          onClick={() => setSearchTypeFilters(['orchestrator', 'workflow', 'execution_unit', 'process', 'dataset', 'column', 'transformation'])}
                          className="text-[9px] text-indigo-600 hover:text-indigo-850 font-bold hover:underline cursor-pointer"
                        >
                          All
                        </button>
                        <span className="text-slate-200">|</span>
                        <button
                          onClick={() => setSearchTypeFilters([])}
                          className="text-[9px] text-indigo-600 hover:text-indigo-850 font-bold hover:underline cursor-pointer"
                        >
                          None
                        </button>
                      </div>
                    </div>

                    <div className="flex flex-col space-y-0.5 max-h-60 overflow-y-auto index-tabs text-[11px]">
                      {[
                        { id: 'orchestrator', label: 'Orchestrators', bg: 'bg-indigo-50 border-indigo-200 text-indigo-700' },
                        { id: 'workflow', label: 'Workflows', bg: 'bg-emerald-50 border-emerald-200 text-emerald-700' },
                        { id: 'execution_unit', label: 'Jobs/EUs', bg: 'bg-amber-50 border-amber-200 text-amber-700' },
                        { id: 'process', label: 'Processes', bg: 'bg-rose-50 border-rose-200 text-rose-700' },
                        { id: 'dataset', label: 'Datasets', bg: 'bg-blue-50 border-blue-200 text-blue-700' },
                        { id: 'column', label: 'Columns', bg: 'bg-cyan-50 border-cyan-200 text-cyan-700' },
                        { id: 'transformation', label: 'Transformations', bg: 'bg-purple-50 border-purple-200 text-purple-700' }
                      ].map(cfg => {
                        const isChecked = searchTypeFilters.includes(cfg.id);
                        return (
                          <label
                            key={cfg.id}
                            className={`flex items-center justify-between px-2 py-1.5 rounded-md hover:bg-slate-50 cursor-pointer text-xs font-semibold transition-all ${
                              isChecked ? 'text-slate-800' : 'text-slate-400'
                            }`}
                          >
                            <div className="flex items-center space-x-2">
                              <input
                                type="checkbox"
                                checked={isChecked}
                                onChange={() => {
                                  if (isChecked) {
                                    setSearchTypeFilters(prev => prev.filter(t => t !== cfg.id));
                                  } else {
                                    setSearchTypeFilters(prev => [...prev, cfg.id]);
                                  }
                                }}
                                className="w-3.5 h-3.5 text-indigo-600 border-slate-300 rounded focus:ring-indigo-500 cursor-pointer"
                              />
                              <span>{cfg.label}</span>
                            </div>
                            <span className={`text-[8px] px-1 py-0.2 rounded font-mono font-bold uppercase shrink-0 ${cfg.bg}`}>
                              {cfg.id.slice(0, 4)}
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                </>
              )}
            </div>

            {/* Suggestions Search Results overlay */}
            {showSearchSuggestions && searchQuery.trim() && (
              <>
                <div 
                  className="fixed inset-0 z-40" 
                  onClick={() => setShowSearchSuggestions(false)} 
                />
                <div className="absolute right-0 top-full mt-2 w-80 max-h-80 overflow-y-auto bg-white border border-slate-200 shadow-xl rounded-lg z-50 p-1 divide-y divide-slate-100 animate-zoom-in">
                  <div className="px-2.5 py-1.5 text-[9px] font-bold text-slate-400 uppercase tracking-wider bg-slate-50">
                    Suggestions ({filteredSuggestions.length})
                  </div>
                  {filteredSuggestions.length === 0 ? (
                    <div className="p-3 text-xs text-slate-400 text-center">
                      No matches found
                    </div>
                  ) : (
                    filteredSuggestions.map((node) => (
                      <button
                        key={`${node.type}-${node.id}`}
                        onClick={() => selectAndCenterNode(node.id, node.type, node.raw)}
                        className="w-full text-left px-2.5 py-2 hover:bg-slate-50 transition-colors flex flex-col space-y-0.5 rounded-md cursor-pointer"
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold text-slate-800 truncate max-w-[170px]">
                            {node.name}
                          </span>
                          <span className="text-[8px] uppercase px-1.5 py-0.2 rounded font-mono font-black scale-90 border select-none shrink-0 bg-slate-100 text-slate-500 border-slate-205">
                            {node.type.replace('_', ' ')}
                          </span>
                        </div>
                        {node.parentContext && (
                          <span className="text-[9.5px] text-slate-400 truncate font-mono">
                            {node.parentContext}
                          </span>
                        )}
                      </button>
                    ))
                  )}
                </div>
              </>
            )}
          </div>

          <div className="w-px h-5 bg-slate-250 mx-0.5" />

          {/* Cmd + K Palette shortcut trigger */}
          <button
            onClick={() => setIsPaletteOpen(true)}
            className="flex items-center space-x-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-lg transition-all border border-slate-208 hover:border-slate-350 bg-slate-50 hover:bg-slate-100 text-slate-700 cursor-pointer shadow-2xs shrink-0"
            title="Open Interactive Palette (⌘K)"
          >
            <Command size={13} className="text-slate-505" />
            <span>Palette</span>
            <kbd className="hidden sm:inline bg-white px-1.5 py-0.5 text-[9px] text-slate-400 border border-slate-200 rounded font-mono leading-none">⌘K</kbd>
          </button>

          {/* Reset All Anchors helper button */}
          {pinnedAnchorIds.length > 0 && (
            <button
              onClick={() => {
                setPinnedAnchorIds([]);
              }}
              className="px-2.5 py-1.5 bg-red-50 text-red-650 hover:bg-red-105 rounded-lg border border-red-150 text-xs font-bold shrink-0 cursor-pointer transition-all flex items-center space-x-1"
              title="Reset manual tracing highlights"
            >
              <span className="w-1.5 h-1.5 rounded-full bg-red-500 animate-pulse shrink-0" />
              <span>Reset State</span>
            </button>
          )}

          <div className="w-px h-5 bg-slate-250 mx-0.5" />

          {/* Import JSON tool */}
          <label className="flex items-center space-x-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-208 hover:border-slate-350 bg-white hover:bg-slate-10 text-slate-605 hover:text-slate-805 cursor-pointer shadow-2xs transition-colors shrink-0">
            <Upload size={13} className="text-slate-400" />
            <span className="hidden sm:inline">Import JSON</span>
            <input type="file" accept=".json" className="hidden" onChange={handleFileUpload} />
          </label>

          {/* Undo/Redo button group */}
          <div className="flex items-center space-x-0.5 border border-slate-208 bg-white rounded-lg p-0.5 shadow-2xs">
            <button 
              onClick={undo} 
              disabled={currentIndex === 0}
              className="p-1 px-2.5 text-slate-400 hover:text-slate-800 disabled:opacity-30 disabled:pointer-events-none hover:bg-slate-50 transition-colors cursor-pointer rounded-md"
              title="Undo Navigation"
            >
              <Undo2 size={13} />
            </button>
            <div className="w-px h-3 bg-slate-150" />
            <button 
              onClick={redo} 
              disabled={currentIndex === history.length - 1}
              className="p-1 px-2.5 text-slate-400 hover:text-slate-800 disabled:opacity-30 disabled:pointer-events-none hover:bg-slate-50 transition-colors cursor-pointer rounded-md"
              title="Redo Navigation"
            >
              <Redo2 size={13} />
            </button>
          </div>

          <div className="w-px h-5 bg-slate-250 mx-0.5" />

          {/* Settings Modal Button */}
          <button
            onClick={() => setIsSettingsModalOpen(true)}
            className="flex items-center space-x-1.5 px-3.5 py-1.5 text-xs font-extrabold rounded-lg border border-indigo-150 hover:border-indigo-300 bg-indigo-50/50 hover:bg-indigo-50 text-indigo-705 cursor-pointer shadow-2xs shrink-0 transition-all"
            title="Open Interactive Lineage Control Center"
          >
            <Sliders size={13} className="text-indigo-600 animate-pulse" />
            <span>Settings</span>
          </button>
        </div>
      </header>

      <div className="flex-1 flex gap-4 p-4 overflow-hidden relative">
        <TreeExplorer 
          graphData={graphData} 
          onNodeClick={handleNodeClick} 
          activeId={selectedNodeData?.id || null} 
          pinnedAnchorIds={pinnedAnchorIds}
          onTogglePin={handleTogglePin}
        />
        <div className="flex-1 bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden relative flex flex-col">
          <div className="flex-1 h-full w-full relative">
            <ReactFlow
              nodes={nodes}
              edges={edges}
              onNodesChange={onNodesChange}
              onEdgesChange={onEdgesChange}
              onNodeMouseEnter={onNodeMouseEnter}
              onNodeMouseLeave={onNodeMouseLeave}
              onNodeDoubleClick={handleNodeDoubleClick}
              onPaneClick={() => {
                setSelectedNodeData(null);
                pushView({
                  ...currentView,
                  doubleClickFocusId: null
                });
              }}
              nodeTypes={nodeTypes}
              fitView
              attributionPosition="bottom-left"
              minZoom={0.1}
            >
              <Background color="#cbd5e1" gap={20} />
              
              {doubleClickFocusId && (
                <Panel position="top-center" className="bg-slate-900/95 text-white backdrop-blur-md p-2.5 px-4 rounded-full border border-slate-700/80 shadow-xl flex items-center space-x-3 z-30 mt-3 select-none">
                  <span className="w-2.5 h-2.5 rounded-full bg-amber-500 animate-pulse shrink-0" />
                  <span className="text-xs font-bold font-sans tracking-wide truncate max-w-[200px] md:max-w-[400px]">
                    Isolated Path Node: <span className="underline decoration-amber-400 font-mono text-[11px] font-semibold">{nodes.find(n => n.id === doubleClickFocusId)?.data?.name || doubleClickFocusId}</span>
                  </span>
                  <button
                    onClick={() => {
                      setSelectedNodeData(null);
                      pushView({
                        ...currentView,
                        doubleClickFocusId: null
                      });
                    }}
                    className="p-1 px-2.5 bg-white/10 hover:bg-white/20 text-[10px] font-extrabold uppercase tracking-wider rounded-full transition-all cursor-pointer border border-white/10 shrink-0"
                    title="Clear focus and return to full graph view"
                  >
                    Reset View
                  </button>
                </Panel>
              )}

              {showFlowControls && <Controls />}
              {showMinimap && (
                <MiniMap 
                  nodeColor={(n) => {
                    if (n.type === 'custom') {
                      const type = n.data?.type as string;
                      switch (type) {
                        case 'orchestrator': return '#e0e7ff';
                        case 'workflow': return '#d1fae5';
                        case 'execution_unit': return '#fef3c7';
                        case 'process': return '#ffe4e6';
                        case 'dataset': return '#dbeafe';
                        case 'column': return '#cffafe';
                        case 'transformation': return '#fae8ff';
                        default: return '#f1f5f9';
                      }
                    }
                    return '#f1f5f9';
                  }}
                  maskColor="rgba(248, 250, 252, 0.7)"
                  className="border border-slate-200 rounded-lg overflow-hidden shadow-sm !bottom-4 !left-20"
                />
              )}

              {(currentView.level === 'COLUMN_LINEAGE' || currentView.level === 'EXPANDED_TRANSFORMATION') && currentView.focusId && (
                <Panel position="top-center" className="bg-white/95 backdrop-blur-sm p-2 rounded-xl border border-slate-200/90 shadow-lg flex flex-col md:flex-row items-center gap-3.5 z-20 mt-2 select-none">
                  <div className="flex items-center space-x-2 shrink-0">
                    <div className="p-1 px-1.5 text-[9px] font-bold bg-indigo-50 text-indigo-700 rounded border border-indigo-100 uppercase tracking-widest whitespace-nowrap">
                      Target Column
                    </div>
                    <span className="text-sm font-bold text-slate-800 tracking-tight">
                      {graphData?.columns?.[currentView.focusId]?.name || currentView.focusId}
                    </span>
                    {(() => {
                      const col = graphData?.columns?.[currentView.focusId];
                      if (col) {
                        const ds = graphData?.datasets?.[col.dataset_id];
                        if (ds) {
                          return (
                            <span className="text-xs text-slate-400 font-medium">
                              ({ds.name})
                            </span>
                          );
                        }
                      }
                      return null;
                    })()}
                  </div>

                  <div className="hidden md:block h-4 w-px bg-slate-200" />

                  <div className="flex items-center space-x-1.5 shrink-0 flex-wrap">
                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Direction:</span>
                    <button
                      onClick={() => {
                        pushView({ ...currentView, lineageDirection: 'all' });
                      }}
                      className={`px-3 py-1 rounded-full text-xs font-semibold cursor-pointer transition-all ${
                        (!currentView.lineageDirection || currentView.lineageDirection === 'all')
                          ? 'bg-emerald-600 text-white shadow-xs'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                      }`}
                    >
                      Both Directs
                    </button>
                    <button
                      onClick={() => {
                        pushView({ ...currentView, lineageDirection: 'upstream' });
                      }}
                      className={`px-3 py-1 rounded-full text-xs font-semibold cursor-pointer transition-all ${
                        currentView.lineageDirection === 'upstream'
                          ? 'bg-amber-500 text-white shadow-xs'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                      }`}
                    >
                      Upstream (Inputs)
                    </button>
                    <button
                      onClick={() => {
                        pushView({ ...currentView, lineageDirection: 'downstream' });
                      }}
                      className={`px-3 py-1 rounded-full text-xs font-semibold cursor-pointer transition-all ${
                        currentView.lineageDirection === 'downstream'
                          ? 'bg-blue-600 text-white shadow-xs'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                      }`}
                    >
                      Downstream (Impact)
                    </button>
                  </div>

                  <div className="hidden md:block h-4 w-px bg-slate-200" />

                  <div className="flex items-center space-x-1.5 shrink-0">
                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Lineage View:</span>
                    <button
                      onClick={toggleExpanded}
                      className={`px-3 py-1 rounded-full text-xs font-semibold cursor-pointer transition-all ${
                        currentView.level === 'EXPANDED_TRANSFORMATION'
                          ? 'bg-indigo-600 text-white shadow-xs'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                      }`}
                    >
                      {currentView.level === 'EXPANDED_TRANSFORMATION' ? 'With Process Node' : 'Logical Nodes Only'}
                    </button>
                  </div>
                </Panel>
              )}
              
              {interactiveMode && (
                <Panel position="bottom-right" className="bg-white/90 backdrop-blur-sm p-3 rounded-lg border border-slate-200 shadow-sm">
                  <div className="flex flex-col space-y-2">
                    <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1">
                      Path Highlight Legend
                    </span>
                    <div className="flex items-center space-x-2 text-xs text-slate-600">
                      <div className="w-3 h-3 rounded-full bg-amber-500 shadow-sm" />
                      <span>Upstream (Dependency)</span>
                    </div>
                    <div className="flex items-center space-x-2 text-xs text-slate-600">
                      <div className="w-3 h-3 rounded-full bg-blue-500 shadow-sm" />
                      <span>Downstream (Impact)</span>
                    </div>
                  </div>
                </Panel>
              )}
              

            </ReactFlow>

            {/* Float Terminal Column Rail Offscreen Navigation badging */}
            {selectedNodeData && (
              <>
                {/* Upstream/Left Indicators */}
                <div className="absolute left-3 top-1/2 -translate-y-1/2 flex flex-col space-y-2 z-25 max-w-[150px] pointer-events-none md:max-w-[200px]">
                  {nodes
                    .filter(n => n.data?.interactiveState === 'upstream')
                    .slice(0, 3)
                    .map((node, i) => (
                      <button
                        key={node.id}
                        onClick={() => fitView({ nodes: [node], duration: 800, maxZoom: 1 })}
                        className="pointer-events-auto bg-slate-900/90 text-white hover:bg-slate-800 text-[10px] font-medium p-1.5 px-2.5 rounded-lg border border-slate-700/60 flex items-center space-x-1.5 shadow-md cursor-pointer transition-all transform hover:-translate-x-0.5 select-none animate-fade-in"
                      >
                        <ArrowLeft size={10} className="text-amber-400 shrink-0" />
                        <span className="truncate max-w-[80px] font-mono leading-none">{node.data?.name || node.id}</span>
                      </button>
                    ))}
                </div>

                {/* Downstream/Right Indicators */}
                <div className="absolute right-3 top-1/2 -translate-y-1/2 flex flex-col space-y-2 z-25 max-w-[150px] pointer-events-none md:max-w-[200px]">
                  {nodes
                    .filter(n => n.data?.interactiveState === 'downstream')
                    .slice(0, 3)
                    .map((node, i) => (
                      <button
                        key={node.id}
                        onClick={() => fitView({ nodes: [node], duration: 800, maxZoom: 1 })}
                        className="pointer-events-auto bg-slate-900/90 text-white hover:bg-slate-800 text-[10px] font-medium p-1.5 px-2.5 rounded-lg border border-slate-700/60 flex items-center space-x-1.5 shadow-md cursor-pointer transition-all transform hover:translate-x-0.5 select-none animate-fade-in"
                      >
                        <span className="truncate max-w-[80px] font-mono leading-none">{node.data?.name || node.id}</span>
                        <ArrowRight size={10} className="text-blue-400 shrink-0" />
                      </button>
                    ))}
                </div>
              </>
            )}



            {/* Omnipresent keyboard-driven Command Palette Modal Dialog (Cmd + K) */}
            {isPaletteOpen && (
              <div 
                className="absolute inset-0 z-40 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4"
                onClick={() => setIsPaletteOpen(false)}
              >
                <div 
                  className="w-full max-w-xl bg-white rounded-2xl border border-slate-200/90 shadow-2xl flex flex-col overflow-hidden max-h-[460px] animate-scale-up"
                  onClick={e => e.stopPropagation()}
                >
                  {/* Header/Input */}
                  <div className="p-4 border-b border-slate-100 flex items-center space-x-3.5 bg-slate-50">
                    <Search size={18} className="text-slate-400 shrink-0" />
                    <input 
                      type="text"
                      autoFocus
                      placeholder="Fuzzy search columns, datasets, processes (e.g., user_hash, churn)..."
                      value={paletteQuery}
                      onChange={e => {
                        setPaletteQuery(e.target.value);
                        setPaletteSelectedIdx(0);
                      }}
                      className="flex-1 bg-transparent text-sm font-semibold text-slate-800 placeholder-slate-400 border-none outline-hidden focus:ring-0"
                    />
                    <button 
                      onClick={() => setIsPaletteOpen(false)}
                      className="p-1 text-slate-400 hover:text-slate-600 hover:bg-slate-200/50 rounded-full transition-colors shrink-0 cursor-pointer"
                    >
                      <X size={16} />
                    </button>
                  </div>

                  {/* Quick Filters */}
                  <div className="px-4 py-1.5 border-b border-slate-100 flex items-center gap-1 bg-slate-50/50">
                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wide mr-2">Filter type:</span>
                    {(['all', 'dataset', 'column', 'pipeline'] as const).map(cat => (
                      <button
                        key={cat}
                        onClick={() => {
                          setPaletteCategory(cat);
                          setPaletteSelectedIdx(0);
                        }}
                        className={`px-2.5 py-0.5 text-xs rounded-full cursor-pointer transition-all font-semibold ${
                          paletteCategory === cat 
                            ? 'bg-slate-900 text-white' 
                            : 'bg-slate-150 text-slate-600 hover:bg-slate-200'
                        }`}
                      >
                        {cat === 'all' ? 'All' : cat === 'pipeline' ? 'Processes' : cat.charAt(0).toUpperCase() + cat.slice(1) + 's'}
                      </button>
                    ))}
                  </div>

                  {/* Results list */}
                  <div className="flex-1 overflow-y-auto p-2 bg-white max-h-[300px]">
                    {(() => {
                      // Fetch searchable items
                      const items: Array<{ id: string; name: string; type: string; details: string; rawNode: any }> = [];
                      
                      // Match datasets
                      if (paletteCategory === 'all' || paletteCategory === 'dataset') {
                        Object.entries(graphData.datasets || {}).forEach(([id, ds]: [string, any]) => {
                          if (!paletteQuery || (ds.name || id).toLowerCase().includes(paletteQuery.toLowerCase()) || id.toLowerCase().includes(paletteQuery.toLowerCase())) {
                            items.push({
                              id,
                              name: ds.name || id,
                              type: 'dataset',
                              details: `Database physical stage. Storage size: ${ds.raw?.size_bytes ? (ds.raw.size_bytes/1024).toFixed(1) + ' KB' : 'Unknown'}`,
                              rawNode: ds
                            });
                          }
                        });
                      }

                      // Match columns
                      if (paletteCategory === 'all' || paletteCategory === 'column') {
                        Object.entries(graphData.columns || {}).forEach(([id, col]: [string, any]) => {
                          const parentDs = graphData.datasets?.[col.dataset_id]?.name || col.dataset_id;
                          if (!paletteQuery || col.name.toLowerCase().includes(paletteQuery.toLowerCase()) || id.toLowerCase().includes(paletteQuery.toLowerCase())) {
                            items.push({
                              id,
                              name: col.name,
                              type: 'column',
                              details: `Column property in database: ${parentDs} (${col.type})`,
                              rawNode: col
                            });
                          }
                        });
                      }

                      // Match processes
                      if (paletteCategory === 'all' || paletteCategory === 'pipeline') {
                        Object.entries(graphData.processes || {}).forEach(([id, p]: [string, any]) => {
                          if (!paletteQuery || (p.name || id).toLowerCase().includes(paletteQuery.toLowerCase()) || id.toLowerCase().includes(paletteQuery.toLowerCase())) {
                            items.push({
                              id,
                              name: p.name || id,
                              type: 'process',
                              details: `Orchestrated dbt python run. Status flags: ${p.status || 'Active'}`,
                              rawNode: p
                            });
                          }
                        });
                      }

                      if (items.length === 0) {
                        return (
                          <div className="p-8 text-center text-slate-400 text-sm">
                            No matching schema nodes found for &ldquo;<span className="font-mono text-slate-600 font-bold">{paletteQuery}</span>&rdquo;
                          </div>
                        );
                      }

                      return (
                        <div className="space-y-0.5">
                          {items.map((item, idx) => {
                            const isSelected = idx === paletteSelectedIdx;
                            return (
                              <div
                                key={item.id}
                                onClick={() => handleSelectPaletteItem(item.id, 'GLOBAL_LINEAGE', item.id, item.type)}
                                onMouseEnter={() => setPaletteSelectedIdx(idx)}
                                className={`p-2.5 rounded-lg border cursor-pointer flex items-center justify-between transition-all select-none ${
                                  isSelected 
                                    ? 'bg-slate-100 border-slate-200' 
                                    : 'bg-transparent border-transparent'
                                }`}
                              >
                                <div className="flex items-center space-x-3 truncate">
                                  <div className={`p-1.5 rounded-md shrink-0 uppercase tracking-widest text-[8px] font-extrabold border ${
                                    item.type === 'column' 
                                      ? 'bg-cyan-50 border-cyan-100 text-cyan-700' 
                                      : item.type === 'dataset' 
                                        ? 'bg-blue-50 border-blue-100 text-blue-700' 
                                        : 'bg-rose-50 border-rose-100 text-rose-700'
                                  }`}>
                                    {item.type}
                                  </div>
                                  <div className="flex flex-col truncate">
                                    <span className="text-xs font-bold text-slate-700 font-mono tracking-tight">{item.name}</span>
                                    <span className="text-[10px] text-slate-400 font-medium truncate">{item.details}</span>
                                  </div>
                                </div>
                                <ChevronRight size={14} className={isSelected ? 'text-slate-600' : 'text-slate-300'} />
                              </div>
                            );
                          })}
                        </div>
                      );
                    })()}
                  </div>

                  {/* Footer tips */}
                  <div className="p-3 bg-slate-50 border-t border-slate-100 text-[10px] text-slate-400 flex items-center justify-between select-none">
                    <span className="font-medium font-sans">Use Arrow keys to browse results, Enter to navigate, Escape/Click away to close</span>
                    <span className="font-mono bg-white p-1 pb-0.5 border border-slate-100 rounded leading-none">ESC</span>
                  </div>
                </div>
              </div>
            )}



          </div>


        </div>

        {selectedNodeData && (
          <div className="absolute lg:relative right-4 top-4 bottom-4 lg:right-auto lg:top-auto lg:bottom-auto w-[calc(100%-2rem)] sm:w-96 h-[calc(100%-2rem)] lg:h-full flex flex-col bg-white rounded-2xl border border-slate-200 shadow-xl lg:shadow-sm overflow-hidden shrink-0 animate-fade-in divide-y divide-slate-100 z-35">
            {/* Header section with distinct design branding */}
            <div className="bg-slate-50/80 backdrop-blur-md px-5 py-4 flex items-center justify-between sticky top-0 z-20 border-b border-slate-200/80">
              <div className="flex items-center space-x-2.5">
                <div className="w-2 h-2 rounded-full bg-indigo-500 animate-ping shrink-0" />
                <h2 className="font-bold text-slate-800 text-sm tracking-tight">System Node Details</h2>
              </div>
              <button 
                onClick={() => setSelectedNodeData(null)}
                className="p-1.5 hover:bg-slate-200/60 rounded-full text-slate-400 hover:text-slate-800 transition-all cursor-pointer"
                title="Close Panel"
              >
                <X size={15} />
              </button>
            </div>

            {/* Scrollable container with structured groups */}
            <div className="flex-1 overflow-y-auto p-5 space-y-5 custom-scrollbar bg-white/50">
              {/* Primary Node Identity header */}
              <div className="space-y-3 p-4 bg-slate-50/60 rounded-xl border border-slate-150 shadow-3xs">
                <div>
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Element ID</span>
                  <div className="flex items-center justify-between mt-1.5 p-1 px-2.5 bg-white border border-slate-200/60 text-xs font-mono text-slate-600 rounded-lg break-all font-semibold select-all">
                    <span>{selectedNodeData.id}</span>
                  </div>
                </div>

                <div>
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Common Name</span>
                  <div className="text-sm font-extrabold text-slate-800 mt-1 break-words font-sans tracking-tight">
                    {selectedNodeData.name || selectedNodeData.id}
                  </div>
                </div>
                
                <div>
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Registry Class</span>
                  <div className="inline-block mt-1.5 px-2.5 py-0.5 bg-indigo-50 border border-indigo-100 text-indigo-750 text-xs font-black rounded-full uppercase tracking-wider scale-95 origin-left">
                    {selectedNodeData.type}
                  </div>
                </div>
              </div>

              {/* Hierarchical Expand/Collapse Option */}
              {(() => {
                const childCount = getSelectedNodeChildrenCount();
                if (childCount === 0) return null;
                const isCollapsed = collapsedNodeIds.includes(selectedNodeData.id);
                return (
                  <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl flex flex-col space-y-3 animate-fade-in shadow-3xs">
                    <div className="text-[10.5px] text-slate-500 font-extrabold uppercase tracking-wider flex items-center select-none border-b border-slate-200/50 pb-2">
                      <ChevronDown size={13} className="mr-1.5 text-amber-500" />
                      Lineage Hierarchy Options
                    </div>
                    <div className="text-xs text-slate-600 leading-relaxed">
                      This node contains <span className="font-bold text-slate-800">{childCount}</span> child element{childCount === 1 ? '' : 's'} in its workflow, system, or dataset sub-hierarchy details.
                    </div>
                    <button
                      onClick={() => handleToggleCollapse(selectedNodeData.id)}
                      className={cn(
                        "w-full flex items-center justify-center space-x-2 py-2 px-3 text-xs font-bold rounded-lg shadow-2xs transition-all cursor-pointer border",
                        isCollapsed
                          ? "bg-amber-500 hover:bg-amber-600 text-white border-amber-600 hover:shadow-3xs"
                          : "bg-white hover:bg-slate-50 text-slate-700 border-slate-200 hover:shadow-3xs"
                      )}
                    >
                      {isCollapsed ? (
                        <>
                          <ChevronRight size={14} />
                          <span>Expand Sub-Hierarchy ({childCount})</span>
                        </>
                      ) : (
                        <>
                          <ChevronDown size={14} />
                          <span>Collapse Sub-Hierarchy</span>
                        </>
                      )}
                    </button>
                  </div>
                );
              })()}

              {/* Drill-down action panel */}
              {canDrillDown(selectedNodeData.type, selectedNodeData.raw) && (
                <div className="p-4 bg-gradient-to-b from-indigo-50/30 to-indigo-50/10 rounded-xl border border-indigo-150/40 flex flex-col space-y-3.5 animate-zoom-in shadow-3xs">
                  <div className="text-[10.5px] text-slate-500 font-extrabold uppercase tracking-wider flex items-center select-none border-b border-indigo-100/30 pb-2">
                    <GitBranch size={13} className="mr-1.5 text-indigo-500" />
                    Lineage Drill-downs
                  </div>

                  <div className="flex flex-col space-y-2">
                    {/* COLUMN TYPE */}
                    {selectedNodeData.type === 'column' && (
                      <>
                        <button
                          onClick={() => pushView({ level: 'COLUMN_LINEAGE', focusId: selectedNodeData.id, lineageDirection: 'all', focusMode: false })}
                          className="w-full flex items-center justify-center space-x-2 py-2 px-3 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded-lg shadow-2xs transition-all cursor-pointer hover:shadow-xs"
                        >
                          <span>Trace Full Lineage (End-To-End)</span>
                        </button>
                        
                        <button
                          onClick={() => pushView({ level: 'COLUMN_LINEAGE', focusId: selectedNodeData.id, lineageDirection: 'upstream', focusMode: false })}
                          className="w-full flex items-center justify-center space-x-2 py-2 px-3 bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold rounded-lg shadow-2xs transition-all cursor-pointer hover:shadow-xs"
                        >
                          <span>Trace Upstream (Inputs)</span>
                        </button>

                        <button
                          onClick={() => pushView({ level: 'COLUMN_LINEAGE', focusId: selectedNodeData.id, lineageDirection: 'downstream', focusMode: false })}
                          className="w-full flex items-center justify-center space-x-2 py-2 px-3 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-lg shadow-2xs transition-all cursor-pointer hover:shadow-xs"
                        >
                          <span>Trace Downstream (Targets)</span>
                        </button>
                        
                        <button
                          onClick={() => pushView({ level: 'EXPANDED_TRANSFORMATION', focusId: selectedNodeData.id, lineageDirection: 'all', focusMode: false })}
                          className="w-full flex items-center justify-center space-x-2 py-2 px-3 bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold rounded-lg shadow-2xs transition-all cursor-pointer hover:shadow-xs"
                        >
                          <span>Trace with Process Nodes</span>
                        </button>

                        {selectedNodeData.raw?.dataset_id && graphData?.datasets?.[selectedNodeData.raw.dataset_id] && (
                          <button
                            onClick={() => pushView({ level: 'DATASET_LEVEL', focusId: selectedNodeData.raw.dataset_id })}
                            className="w-full flex items-center justify-center space-x-2 py-2 px-3 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold rounded-lg border border-slate-200 transition-all cursor-pointer"
                          >
                            <span className="truncate">View Dataset: {graphData.datasets[selectedNodeData.raw.dataset_id].name || selectedNodeData.raw.dataset_id}</span>
                          </button>
                        )}
                      </>
                    )}

                    {/* DATASET TYPE */}
                    {selectedNodeData.type === 'dataset' && (
                      <>
                        <button
                          onClick={() => pushView({ level: 'DATASET_LEVEL', focusId: selectedNodeData.id })}
                          className="w-full flex items-center justify-center space-x-2 py-2 px-3 bg-blue-605 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-lg shadow-2xs transition-all cursor-pointer hover:shadow-xs"
                        >
                          <span>Explore Dataset Columns</span>
                        </button>

                        {(() => {
                          const rels = graphData.relationships || [];
                          const writesP = rels.filter((r: any) => r.relation_type === 'WRITES' && r.target_id === selectedNodeData.id && r.source_type === 'process');
                          return writesP.map((r: any) => {
                            const p = graphData.processes?.[r.source_id];
                            return p ? (
                              <button
                                key={r.source_id}
                                onClick={() => pushView({ level: 'PROCESS_LEVEL', focusId: p.id })}
                                className="w-full flex items-center justify-start space-x-2 py-2 px-3 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold rounded-lg border border-slate-200 transition-all cursor-pointer"
                              >
                                <span className="truncate text-slate-500 font-medium">Upstream Reader:</span>
                                <span className="truncate font-bold text-slate-800">{p.name}</span>
                              </button>
                            ) : null;
                          });
                        })()}

                        {(() => {
                          const rels = graphData.relationships || [];
                          const readsP = rels.filter((r: any) => r.relation_type === 'READS' && r.target_id === selectedNodeData.id && r.source_type === 'process');
                          return readsP.map((r: any) => {
                            const p = graphData.processes?.[r.source_id];
                            return p ? (
                              <button
                                key={r.source_id}
                                onClick={() => pushView({ level: 'PROCESS_LEVEL', focusId: p.id })}
                                className="w-full flex items-center justify-start space-x-2 py-2 px-3 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold rounded-lg border border-slate-200 transition-all cursor-pointer"
                              >
                                <span className="truncate text-slate-500 font-medium">Downstream Writer:</span>
                                <span className="truncate font-bold text-slate-800">{p.name}</span>
                              </button>
                            ) : null;
                          });
                        })()}
                      </>
                    )}

                    {/* PROCESS TYPE */}
                    {selectedNodeData.type === 'process' && (
                      <>
                        <button
                          onClick={() => pushView({ level: 'PROCESS_LEVEL', focusId: selectedNodeData.id })}
                          className="w-full flex items-center justify-center space-x-2 py-2 px-3 bg-emerald-605 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-lg shadow-2xs transition-all cursor-pointer hover:shadow-xs"
                        >
                          <span>Internal Transforms & Columns</span>
                        </button>

                        {(() => {
                          const rels = graphData.relationships || [];
                          const readsDS = rels.filter((r: any) => r.relation_type === 'READS' && r.source_id === selectedNodeData.id && r.target_type === 'dataset');
                          return readsDS.map((r: any) => {
                            const ds = graphData.datasets?.[r.target_id];
                            return ds ? (
                              <button
                                key={r.target_id}
                                onClick={() => pushView({ level: 'DATASET_LEVEL', focusId: ds.id })}
                                className="w-full flex items-center justify-start space-x-2 py-2 px-3 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold rounded-lg border border-slate-200 transition-all cursor-pointer"
                              >
                                <span className="truncate text-slate-500 font-medium">Reads:</span>
                                <span className="truncate font-bold text-slate-800">{ds.name}</span>
                              </button>
                            ) : null;
                          });
                        })()}

                        {(() => {
                          const rels = graphData.relationships || [];
                          const writesDS = rels.filter((r: any) => r.relation_type === 'WRITES' && r.source_id === selectedNodeData.id && r.target_type === 'dataset');
                          return writesDS.map((r: any) => {
                            const ds = graphData.datasets?.[r.target_id];
                            return ds ? (
                              <button
                                key={r.target_id}
                                onClick={() => pushView({ level: 'DATASET_LEVEL', focusId: ds.id })}
                                className="w-full flex items-center justify-start space-x-2 py-2 px-3 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold rounded-lg border border-slate-200 transition-all cursor-pointer"
                              >
                                <span className="truncate text-slate-500 font-medium">Writes:</span>
                                <span className="truncate font-bold text-slate-800">{ds.name}</span>
                              </button>
                            ) : null;
                          });
                        })()}

                        {selectedNodeData.raw?.execution_unit_id && graphData.execution_units?.[selectedNodeData.raw.execution_unit_id] && (
                          <button
                            onClick={() => pushView({ level: 'EXECUTION_UNIT_LEVEL', focusId: selectedNodeData.raw.execution_unit_id })}
                            className="w-full flex items-center justify-center space-x-2 py-2 px-3 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold rounded-lg border border-slate-200 transition-all cursor-pointer"
                          >
                            <span>View Parent Job (EU)</span>
                          </button>
                        )}
                      </>
                    )}

                    {/* TRANSFORMATION TYPE */}
                    {selectedNodeData.type === 'transformation' && (
                      <>
                        {selectedNodeData.raw?.process_id && graphData.processes?.[selectedNodeData.raw.process_id] && (
                          <button
                            onClick={() => pushView({ level: 'PROCESS_LEVEL', focusId: selectedNodeData.raw.process_id })}
                            className="w-full flex items-center justify-center space-x-2 py-2 px-3 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-lg shadow-2xs transition-all cursor-pointer"
                          >
                            <span>Explore Parent Process</span>
                          </button>
                        )}

                        {(() => {
                          const inColId = getInputColumnId(selectedNodeData.raw);
                          return inColId && graphData?.columns?.[inColId] ? (
                            <button
                              onClick={() => pushView({ level: 'COLUMN_LINEAGE', focusId: inColId, lineageDirection: 'all', focusMode: false })}
                              className="w-full flex items-center justify-center space-x-2 py-2 px-3 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-bold rounded-lg border border-indigo-200 transition-all cursor-pointer"
                            >
                              <span>Trace Upstream Column</span>
                            </button>
                          ) : null;
                        })()}

                        {(() => {
                          const outColId = getOutputColumnId(selectedNodeData.raw);
                          return outColId && graphData?.columns?.[outColId] ? (
                            <button
                              onClick={() => pushView({ level: 'COLUMN_LINEAGE', focusId: outColId, lineageDirection: 'all', focusMode: false })}
                              className="w-full flex items-center justify-center space-x-2 py-2 px-3 bg-amber-50 hover:bg-amber-100 text-amber-750 text-xs font-bold rounded-lg border border-amber-200 transition-all cursor-pointer"
                            >
                              <span>Trace Downstream Column</span>
                            </button>
                          ) : null;
                        })()}
                      </>
                    )}

                    {/* EXECUTION UNIT TYPE */}
                    {selectedNodeData.type === 'execution_unit' && (
                      <>
                        <button
                          onClick={() => pushView({ level: 'EXECUTION_UNIT_LEVEL', focusId: selectedNodeData.id })}
                          className="w-full flex items-center justify-center space-x-2 py-2 px-3 bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold rounded-lg shadow-2xs transition-all cursor-pointer hover:shadow-xs"
                        >
                          <span>Explore Execution Unit Processes</span>
                        </button>

                        {selectedNodeData.raw?.workflow_id && graphData.workflows?.[selectedNodeData.raw.workflow_id] && (
                          <button
                            onClick={() => pushView({ level: 'WORKFLOW_LEVEL', focusId: selectedNodeData.raw.workflow_id })}
                            className="w-full flex items-center justify-center space-x-2 py-2 px-3 bg-white hover:bg-slate-50 text-slate-705 text-xs font-bold rounded-lg border border-slate-200 transition-all cursor-pointer"
                          >
                            <span>View Parent Workflow</span>
                          </button>
                        )}
                      </>
                    )}

                    {/* WORKFLOW TYPE */}
                    {selectedNodeData.type === 'workflow' && (
                      <button
                        onClick={() => pushView({ level: 'WORKFLOW_LEVEL', focusId: selectedNodeData.id })}
                        className="w-full flex items-center justify-center space-x-2 py-2 px-3 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-lg shadow-2xs transition-all cursor-pointer hover:shadow-xs"
                      >
                        <span>Explore Workflow Jobs</span>
                      </button>
                    )}
                  </div>

                  <p className="text-[9.5px] text-slate-400 text-center select-none font-bold">
                    💡 Hint: Double-click nodes on key locations to drill down
                  </p>
                </div>
              )}

              {/* Advanced Key-Value Metadata Grid */}
              <div className="p-4 bg-slate-50/40 rounded-xl border border-slate-200/90 space-y-4">
                <div className="text-[10.5px] font-bold text-slate-400 uppercase tracking-wider border-b border-slate-100 pb-1.5">
                  Static Attributes & Tags
                </div>
                
                <div className="space-y-3.5">
                  {selectedNodeData.raw && Object.entries(selectedNodeData.raw).map(([key, value]) => {
                    if (key === 'id' || key === 'name' || key === 'type') return null; // already showed or not needed to display raw
                    let displayValue = value;
                    if (typeof value === 'object' && value !== null) {
                      displayValue = JSON.stringify(value, null, 2);
                    }
                    
                    return (
                      <div key={key} className="space-y-1 group">
                        <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider group-hover:text-slate-600 transition-colors">{key.replace(/_/g, ' ')}</span>
                        {typeof value === 'object' && value !== null ? (
                          <pre className="text-[10.5px] leading-relaxed bg-slate-900 border border-slate-800 text-slate-300 p-2.5 rounded-lg mt-1 overflow-x-auto whitespace-pre-wrap text-slate-200 font-mono select-all">
                            {displayValue as string}
                          </pre>
                        ) : (
                          <div className="text-xs text-slate-700 bg-white/70 border border-slate-200/30 p-2 rounded-lg break-words shadow-3xs font-semibold">
                            {String(displayValue)}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Dedicated Configuration Settings Page Overlay */}
        {isSettingsModalOpen && (
          <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-50 flex items-center justify-center p-4 animate-fade-in select-none">
            <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-2xl overflow-hidden flex flex-col max-h-[85vh] animate-zoom-in">
              
              {/* Header */}
              <div className="px-6 py-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                <div className="flex items-center space-x-2.5">
                  <div className="p-2 bg-indigo-100 text-indigo-700 rounded-xl">
                    <Sliders size={20} />
                  </div>
                  <div>
                    <h2 className="font-extrabold text-slate-800 text-base leading-none">Lineage Control Center</h2>
                    <span className="text-[11px] text-slate-400 font-medium block mt-1">Configure semantic abstractions, canvas settings, and pipeline parameters</span>
                  </div>
                </div>
                <button
                  onClick={() => setIsSettingsModalOpen(false)}
                  className="p-1.5 hover:bg-slate-200 rounded-lg text-slate-400 hover:text-slate-700 transition-colors cursor-pointer"
                >
                  <X size={18} />
                </button>
              </div>

              {/* Scrollable Settings Grid */}
              <div className="flex-1 overflow-y-auto p-6 space-y-6 scrollbar-thin">
                
                {/* 1. Lineage Presentation Perspective */}
                <div className="bg-slate-50 rounded-xl border border-slate-200 p-4 space-y-3">
                  <span className="text-xs font-bold text-slate-700 block">Workspace Perspective Mode</span>
                  <div className="flex bg-slate-200 p-0.5 rounded-lg border border-slate-250/20">
                    <button
                      onClick={() => {
                        setCollapsedNodeIds([]);
                        pushView({ level: 'GLOBAL_LINEAGE' });
                      }}
                      className={cn(
                        "flex-1 flex items-center justify-center space-x-1.5 py-2 text-xs font-bold rounded-md transition-all cursor-pointer whitespace-nowrap",
                        currentView.level === 'GLOBAL_LINEAGE'
                          ? "bg-white text-slate-800 shadow-sm border border-slate-200/30 font-extrabold"
                          : "text-slate-500 hover:text-slate-800"
                      )}
                    >
                      <Columns3 size={13} className="text-indigo-600" />
                      <span>Full System Detail</span>
                    </button>
                    <button
                      onClick={() => {
                        const rootCollapses = getAllCollapsibleIds();
                        setCollapsedNodeIds(rootCollapses);
                        pushView({ level: 'HIERARCHICAL_LINEAGE' });
                      }}
                      className={cn(
                        "flex-1 flex items-center justify-center space-x-1.5 py-2 text-xs font-bold rounded-md transition-all cursor-pointer whitespace-nowrap",
                        currentView.level === 'HIERARCHICAL_LINEAGE'
                          ? "bg-white text-slate-800 shadow-sm border border-slate-200/30 font-extrabold"
                          : "text-slate-500 hover:text-slate-800"
                      )}
                    >
                      <GitBranch size={13} className="text-emerald-600" />
                      <span>Interactive Hierarchy</span>
                    </button>
                  </div>
                  <p className="text-[10.5px] text-slate-400 leading-relaxed font-semibold">
                    {currentView.level === 'HIERARCHICAL_LINEAGE' ? (
                      <span>
                        Current Perspective: Interactive Hierarchy. Starting with <strong className="text-indigo-600">Orchestrator alone as root</strong>. Use the expand/collapse action buttons under individual cards on the main workspace canvas to unfold the workflow steps dynamically.
                      </span>
                    ) : (
                      <span>
                        Current Perspective: Full System Detail. Renders all workflows, systems, data storage nodes, and extraction layers fully unfolded in a single global map.
                      </span>
                    )}
                  </p>
                  
                  {currentView.level === 'HIERARCHICAL_LINEAGE' && (
                    <div className="flex items-center space-x-2.5 pt-2 border-t border-slate-200/60">
                      <button
                        onClick={() => {
                          setCollapsedNodeIds(getAllCollapsibleIds());
                        }}
                        className="flex-1 py-1.5 px-3 bg-slate-100 hover:bg-slate-250 hover:text-slate-900 border border-slate-300 text-slate-700 font-bold text-[10px] rounded-lg transition-all cursor-pointer"
                        title="Collapse all child nodes"
                      >
                        Collapse All Descendants
                      </button>
                      <button
                        onClick={() => {
                          setCollapsedNodeIds([]);
                        }}
                        className="flex-1 py-1.5 px-3 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-700 font-bold text-[10px] rounded-lg transition-all cursor-pointer"
                        title="Expand all nodes to show full details"
                      >
                        Expand All Details
                      </button>
                    </div>
                  )}
                </div>

                {/* Grid controls */}
                <div className="grid grid-cols-2 gap-4">
                  {/* Direction */}
                  <div className="bg-slate-50 rounded-xl border border-slate-200 p-4 space-y-3">
                    <span className="text-xs font-bold text-slate-700 block">Workspace Distribution</span>
                    <div className="flex bg-slate-200 p-0.5 rounded-lg">
                      <button
                        onClick={() => setLayoutDirection('LR')}
                        className={`flex-1 flex items-center justify-center space-x-1.5 py-2 text-xs font-extrabold rounded-md transition-all cursor-pointer ${
                          layoutDirection === 'LR' ? 'bg-white text-slate-800 shadow-sm' : 'text-slate-400 hover:text-slate-700'
                        }`}
                      >
                        <Columns3 size={14} />
                        <span>Horizontal LR</span>
                      </button>
                      <button
                        onClick={() => setLayoutDirection('TB')}
                        className={`flex-1 flex items-center justify-center space-x-1.5 py-2 text-xs font-extrabold rounded-md transition-all cursor-pointer ${
                          layoutDirection === 'TB' ? 'bg-white text-slate-800 shadow-sm' : 'text-slate-400 hover:text-slate-700'
                        }`}
                      >
                        <Rows3 size={14} />
                        <span>Vertical TB</span>
                      </button>
                    </div>
                    <p className="text-[10.5px] text-slate-400 leading-relaxed font-semibold">
                      Alter flow direction to horizontal or vertical structure depending on widescreen preferences.
                    </p>
                  </div>

                  {/* Realignment & Clears */}
                  <div className="bg-slate-50 rounded-xl border border-slate-200 p-4 space-y-3 flex flex-col justify-between">
                    <div>
                      <span className="text-xs font-bold text-slate-700 block">Spring Layout Adjuster</span>
                      <p className="text-[10.5px] text-slate-400 leading-relaxed mt-1 font-semibold">
                        Squeeze gap clusters and optimize canvas positions.
                      </p>
                    </div>
                    <button
                      onClick={() => {
                        realignLayout();
                        setIsSettingsModalOpen(false);
                      }}
                      className="w-full py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-bold shadow-xs transition-colors cursor-pointer"
                    >
                      Recalculate Workspace Positions
                    </button>
                  </div>
                </div>

                {/* Toggleable Canvas elements */}
                <div className="bg-slate-50 rounded-xl border border-slate-200 p-4 space-y-3.5">
                  <span className="text-xs font-bold text-slate-700 block border-b border-slate-200 pb-1.5">Interactive Features Config</span>
                  
                  <div className="grid grid-cols-2 gap-4">
                    <label className="flex items-center justify-between bg-white p-3 rounded-lg border border-slate-150 cursor-pointer hover:bg-slate-50 transition-colors">
                      <div className="space-y-0.5">
                        <span className="text-xs font-bold text-slate-800 block">Minimap Navigation Lens</span>
                        <span className="text-[10px] text-slate-400 block font-semibold">Floating layout navigation lens</span>
                      </div>
                      <input
                        type="checkbox"
                        checked={showMinimap}
                        onChange={() => setShowMinimap(!showMinimap)}
                        className="w-4 h-4 rounded text-indigo-600 border-slate-300 focus:ring-indigo-500 cursor-pointer"
                      />
                    </label>
 
                    <label className="flex items-center justify-between bg-white p-3 rounded-lg border border-slate-150 cursor-pointer hover:bg-slate-50 transition-colors">
                      <div className="space-y-0.5">
                        <span className="text-xs font-bold text-slate-800 block">Flow Control Panel</span>
                        <span className="text-[10px] text-slate-400 block font-semibold">Manual canvas zoom/fit helpers</span>
                      </div>
                      <input
                        type="checkbox"
                        checked={showFlowControls}
                        onChange={() => setShowFlowControls(!showFlowControls)}
                        className="w-4 h-4 rounded text-indigo-600 border-slate-300 focus:ring-indigo-500 cursor-pointer"
                      />
                    </label>

                    <label className="flex items-center justify-between bg-white p-3 rounded-lg border border-slate-150 cursor-pointer col-span-2">
                      <div className="space-y-0.5">
                        <span className="text-xs font-bold text-slate-700 block">Interactive Trace Paths</span>
                        <span className="text-[10px] text-slate-400 block font-semibold">Trace parent dependencies and child target impacts on node hover</span>
                      </div>
                      <input
                        type="checkbox"
                        checked={interactiveMode}
                        onChange={() => setInteractiveMode(!interactiveMode)}
                        className="w-4 h-4 rounded text-indigo-600 border-slate-300 focus:ring-indigo-500 cursor-pointer"
                      />
                    </label>
                  </div>
                </div>

                {/* Pipeline Stats Scorecard Summary */}
                <div className="border border-indigo-100 bg-indigo-50/30 p-4 rounded-xl flex items-center justify-between">
                  <div className="space-y-1">
                    <span className="text-xs font-bold text-slate-800 flex items-center">
                      <Terminal size={14} className="text-indigo-600 mr-1.5" />
                      Active Metadata Inventory
                    </span>
                    <span className="text-[10px] font-semibold text-slate-400 block">Parsed successfully from raw lineage source JSON</span>
                  </div>
                  <div className="flex space-x-4 text-center">
                    <div>
                      <span className="block text-base font-black text-slate-800 font-mono">{Object.keys(graphData?.datasets || {}).length}</span>
                      <span className="text-[8px] text-slate-400 font-extrabold uppercase tracking-widest">Datasets</span>
                    </div>
                    <div className="w-px h-6 bg-slate-200 self-center" />
                    <div>
                      <span className="block text-base font-black text-slate-800 font-mono">{Object.keys(graphData?.columns || {}).length}</span>
                      <span className="text-[8px] text-slate-400 font-extrabold uppercase tracking-widest">Columns</span>
                    </div>
                    <div className="w-px h-6 bg-slate-200 self-center" />
                    <div>
                      <span className="block text-base font-black text-slate-800 font-mono">{Object.keys(graphData?.processes || {}).length}</span>
                      <span className="text-[8px] text-slate-400 font-extrabold uppercase tracking-widest">Processes</span>
                    </div>
                  </div>
                </div>

              </div>

              {/* Close Footer bar */}
              <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex items-center justify-between select-none">
                <button
                  onClick={() => {
                    setPinnedAnchorIds([]);
                    setIsSettingsModalOpen(false);
                  }}
                  className="px-4 py-2 text-slate-500 hover:text-slate-850 font-bold text-xs rounded-lg hover:bg-slate-200/50 transition-all cursor-pointer"
                >
                  Restore Defaults & Clean States
                </button>
                <button
                  onClick={() => setIsSettingsModalOpen(false)}
                  className="px-5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-extrabold text-xs rounded-lg shadow-sm transition-all cursor-pointer"
                >
                  Apply & Return to Canvas
                </button>
              </div>

            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default function App() {
  return (
    <ReactFlowProvider>
      <FlowApp />
    </ReactFlowProvider>
  );
}

