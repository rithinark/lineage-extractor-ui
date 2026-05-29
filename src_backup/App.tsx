/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useCallback, useMemo } from 'react';
import { 
  ReactFlow, 
  Controls, 
  Background, 
  Panel,
  useNodesState,
  useEdgesState,
  ReactFlowProvider,
  MarkerType,
  useReactFlow
} from '@xyflow/react';
import { Undo2, Redo2, Maximize2, GitBranch, ArrowLeft, Upload, X } from 'lucide-react';
import { CustomNode } from './components/CustomNode';
import { getLayoutedElements } from './utils';
import { buildGraph, ViewState, ViewLevel } from './graphBuilder';
import initialDataJson from './data.json';

const nodeTypes = {
  custom: CustomNode,
};

function FlowApp() {
  const [graphData, setGraphData] = useState<any>(initialDataJson);
  const [history, setHistory] = useState<ViewState[]>([{ level: 'EXECUTION_LEVEL' }]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [selectedNodeData, setSelectedNodeData] = useState<any>(null);

  const [nodes, setNodes, onNodesChange] = useNodesState([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState([]);

  const currentView = history[currentIndex];

  const { fitView } = useReactFlow();

  const updateGraph = useCallback((viewState: ViewState, currentGraphData: any) => {
    if (!currentGraphData || !currentGraphData.orchestrators) return;
    const { nodes: initialNodes, edges: initialEdges } = buildGraph(viewState, currentGraphData, handleNodeClick);
    console.log("INITIAL EDGES", initialEdges);
    console.log("INITIAL NODES", initialNodes);
    
    // Add markers and dynamic styling to edges
    const styledEdges = initialEdges.map(e => {
      if (e.label === 'DEPENDS_ON') {
        return {
          ...e,
          markerStart: {
            type: MarkerType.ArrowClosed,
            width: 15,
            height: 15,
            color: '#94a3b8',
          },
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
      };
    });

    const { nodes: layoutedNodes, edges: layoutedEdges } = getLayoutedElements(initialNodes, styledEdges);
    setNodes(layoutedNodes);
    setEdges(layoutedEdges);

    // Call fitView smoothly after updating nodes
    setTimeout(() => {
      window.requestAnimationFrame(() => {
        fitView({ padding: 0.2, duration: 800 });
      });
    }, 50);
  }, [setNodes, setEdges, fitView]);

  // Intial graph load and subsequent view changes
  React.useEffect(() => {
    updateGraph(currentView, graphData);
  }, [currentView, graphData, updateGraph]);

  const pushView = (newState: ViewState) => {
    const newHistory = history.slice(0, currentIndex + 1);
    newHistory.push(newState);
    setHistory(newHistory);
    setCurrentIndex(newHistory.length - 1);
  };

  const undo = () => {
    if (currentIndex > 0) setCurrentIndex(currentIndex - 1);
  };

  const redo = () => {
    if (currentIndex < history.length - 1) setCurrentIndex(currentIndex + 1);
  };

  const reset = () => {
    setHistory([{ level: 'EXECUTION_LEVEL' }]);
    setCurrentIndex(0);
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
        setHistory([{ level: 'EXECUTION_LEVEL' }]);
        setCurrentIndex(0);
        setSelectedNodeData(null);
      } catch (error) {
        alert("Invalid JSON file");
      }
    };
    reader.readAsText(file);
    event.target.value = ''; // Reset input to allow re-uploading the same file
  };

  const handleNodeClick = (data: any) => {
    setSelectedNodeData(data);
    const rawType = data.type;
    const id = data.id;

    if (rawType === 'workflow') {
      pushView({ level: 'WORKFLOW_LEVEL', focusId: id });
    } else if (rawType === 'execution_unit') {
      pushView({ level: 'EXECUTION_UNIT_LEVEL', focusId: id });
    } else if (rawType === 'process') {
      pushView({ level: 'PROCESS_LEVEL', focusId: id });
    } else if (rawType === 'dataset') {
      pushView({ level: 'DATASET_LEVEL', focusId: id });
    } else if (rawType === 'column') {
      pushView({ level: 'COLUMN_LINEAGE', focusId: id, focusMode: false });
    } else if (rawType === 'transformation') {
      // Pushing EXPANDED_TRANSFORMATION for the column we're looking at, or focus on this process?
      // Since it's an action, we might want to just look at the process.
      const processId = data.raw.process_id;
      if (processId) {
        pushView({ level: 'PROCESS_LEVEL', focusId: processId });
      }
    }
  };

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

  return (
    <div className="h-screen w-full flex flex-col pt-12 pb-4 px-4">
      <header className="absolute top-0 left-0 w-full h-14 bg-white border-b border-slate-200 flex items-center justify-between px-6 z-10">
        <div className="flex items-center space-x-3 text-slate-800">
          <div className="p-1.5 bg-blue-100 text-blue-600 rounded-md">
            <GitBranch size={20} />
          </div>
          <h1 className="font-semibold tracking-tight text-lg">Lineage Explorer</h1>
        </div>
        
        <div className="flex items-center space-x-2">
          <label className="flex items-center space-x-2 px-3 py-1.5 text-sm font-medium text-slate-600 hover:text-slate-900 border border-slate-200 hover:bg-slate-50 cursor-pointer rounded-md transition-colors">
            <Upload size={16} />
            <span className="hidden sm:inline">Upload JSON</span>
            <input type="file" accept=".json" className="hidden" onChange={handleFileUpload} />
          </label>
          <div className="w-px h-6 bg-slate-200 mx-2" />
          <button 
            onClick={reset}
            className="flex items-center space-x-2 px-3 py-1.5 text-sm font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-md transition-colors"
          >
            <ArrowLeft size={16} />
            <span className="hidden sm:inline">Root</span>
          </button>
          <div className="w-px h-6 bg-slate-200 mx-2" />
          <button 
            onClick={undo} 
            disabled={currentIndex === 0}
            className="p-1.5 text-slate-500 hover:text-slate-900 disabled:opacity-30 transition-colors"
          >
            <Undo2 size={18} />
          </button>
          <button 
            onClick={redo} 
            disabled={currentIndex === history.length - 1}
            className="p-1.5 text-slate-500 hover:text-slate-900 disabled:opacity-30 transition-colors"
          >
            <Redo2 size={18} />
          </button>
        </div>
      </header>

      <div className="flex-1 flex gap-4 mt-2 h-full overflow-hidden">
        <div className="flex-1 bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden relative">
          <ReactFlow
            nodes={nodes}
            edges={edges}
            onNodesChange={onNodesChange}
            onEdgesChange={onEdgesChange}
            nodeTypes={nodeTypes}
            fitView
            attributionPosition="bottom-left"
            minZoom={0.1}
          >
            <Background color="#cbd5e1" gap={20} />
            <Controls />
            
            <Panel position="top-right" className="bg-white/90 backdrop-blur-sm p-3 rounded-lg border border-slate-200 shadow-sm min-w-[200px]">
              <div className="flex flex-col space-y-2">
                <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1 text-center">
                  Current View
                </span>
                <div className="text-sm font-medium text-slate-900 text-center bg-slate-100 py-1.5 rounded-md px-2">
                  {currentView.level.replace(/_/g, ' ')}
                </div>
                
                {(currentView.level === 'COLUMN_LINEAGE' || currentView.level === 'EXPANDED_TRANSFORMATION') && (
                  <div className="pt-2 border-t border-slate-200 mt-2 flex flex-col space-y-2">
                    <button 
                      onClick={toggleExpanded}
                      className="flex items-center justify-center space-x-2 text-xs font-medium px-3 py-1.5 bg-blue-50 text-blue-700 hover:bg-blue-100 rounded-md transition-colors"
                    >
                      <Maximize2 size={14} />
                      <span>
                        {currentView.level === 'COLUMN_LINEAGE' ? 'Expand Process' : 'Collapse Process'}
                      </span>
                    </button>
                    <button 
                      onClick={toggleFocusMode}
                      className="flex items-center justify-center space-x-2 text-xs font-medium px-3 py-1.5 bg-fuchsia-50 text-fuchsia-700 hover:bg-fuchsia-100 rounded-md transition-colors"
                    >
                      <span>
                        {currentView.focusMode ? 'Show All Lineage' : 'Focus Selected'}
                      </span>
                    </button>
                  </div>
                )}
                
                <div className="pt-2 border-t border-slate-200 mt-2 flex flex-col">
                  <button 
                    onClick={() => fitView({ padding: 0.2, duration: 800 })}
                    className="flex items-center justify-center space-x-2 text-xs font-medium px-3 py-1.5 bg-slate-100 text-slate-700 hover:bg-slate-200 rounded-md transition-colors"
                  >
                    <span>Refit View</span>
                  </button>
                </div>
              </div>
            </Panel>
          </ReactFlow>
        </div>

        {selectedNodeData && (
          <div className="w-80 flex flex-col bg-white rounded-xl border border-slate-200 shadow-sm overflow-y-auto">
            <div className="sticky top-0 bg-slate-50 px-4 py-3 border-b border-slate-200 flex items-center justify-between z-10">
              <h2 className="font-semibold text-slate-800">Node Details</h2>
              <button 
                onClick={() => setSelectedNodeData(null)}
                className="p-1 hover:bg-slate-200 rounded text-slate-500 hover:text-slate-800 transition-colors"
              >
                <X size={18} />
              </button>
            </div>
            <div className="p-4 flex flex-col space-y-4">
              <div>
                <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Name</span>
                <div className="text-sm font-medium text-slate-900 mt-0.5 break-words">
                  {selectedNodeData.name || selectedNodeData.id}
                </div>
              </div>
              
              <div>
                <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Type</span>
                <div className="inline-block mt-1 px-2 py-0.5 bg-slate-100 text-slate-700 text-xs font-medium rounded">
                  {selectedNodeData.type}
                </div>
              </div>

              {selectedNodeData.raw && Object.entries(selectedNodeData.raw).map(([key, value]) => {
                if (key === 'id' || key === 'name' || key === 'type') return null; // already showed or not needed to display raw
                let displayValue = value;
                if (typeof value === 'object' && value !== null) {
                  displayValue = JSON.stringify(value, null, 2);
                }
                
                return (
                  <div key={key}>
                    <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">{key.replace(/_/g, ' ')}</span>
                    {typeof value === 'object' && value !== null ? (
                      <pre className="text-xs bg-slate-50 p-2 rounded border border-slate-200 mt-1 overflow-x-auto whitespace-pre-wrap text-slate-700 font-mono">
                        {displayValue as string}
                      </pre>
                    ) : (
                      <div className="text-sm text-slate-700 mt-0.5 break-words">
                        {String(displayValue)}
                      </div>
                    )}
                  </div>
                );
              })}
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

