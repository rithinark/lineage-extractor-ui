import { Node, Edge } from '@xyflow/react';

export type ViewLevel = 
  | 'EXECUTION_LEVEL' 
  | 'WORKFLOW_LEVEL' 
  | 'EXECUTION_UNIT_LEVEL'
  | 'PROCESS_LEVEL' 
  | 'DATASET_LEVEL' 
  | 'COLUMN_LINEAGE' 
  | 'EXPANDED_TRANSFORMATION'
  | 'GLOBAL_LINEAGE'
  | 'HIERARCHICAL_LINEAGE';

export interface ViewState {
  level: ViewLevel;
  focusId?: string;
  focusMode?: boolean;
  lineageDirection?: 'all' | 'upstream' | 'downstream';
  doubleClickFocusId?: string | null;
}

export function getTransformationInputColumnIds(t: any): string[] {
  if (t && t.input_column_ids && Array.isArray(t.input_column_ids)) {
    return t.input_column_ids;
  }
  if (t && t.input_column_id) {
    return [t.input_column_id];
  }
  return [];
}

export function getTransformationOutputColumnIds(t: any): string[] {
  if (t && t.output_column_ids && Array.isArray(t.output_column_ids)) {
    return t.output_column_ids;
  }
  if (t && t.output_column_id) {
    return [t.output_column_id];
  }
  return [];
}

export function buildGraph(viewState: ViewState, graphData: any, onNodeClick: (data: any) => void, searchTypeFilters?: string[], collapsedNodeIds: string[] = []) {
  const nodes: Node[] = [];
  const edges: Edge[] = [];

  const getParentContext = (type: string, item: any) => {
    if (!item) return undefined;
    if (type === 'column' && item.dataset_id) {
      const ds = graphData.datasets[item.dataset_id];
      return ds ? `DS: ${ds.name || ds.id}` : undefined;
    }
    if (type === 'transformation' && item.process_id) {
      const proc = graphData.processes[item.process_id];
      return proc ? `Proc: ${proc.name || proc.id}` : undefined;
    }
    if (type === 'process' && item.execution_unit_id) {
      const eu = graphData.execution_units[item.execution_unit_id];
      return eu ? `Job: ${eu.name || eu.id}` : undefined;
    }
    if (type === 'execution_unit' && item.workflow_id) {
      const wf = graphData.workflows[item.workflow_id];
      return wf ? `Workflow: ${wf.name || wf.id}` : undefined;
    }
    if (type === 'workflow' && item.orchestrator_id) {
      const orch = graphData.orchestrators[item.orchestrator_id];
      return orch ? `System: ${orch.name || orch.id}` : undefined;
    }
    return undefined;
  };

  const isHierarchicalAncestorCollapsed = (id: string, type: string, item: any): boolean => {
    if (!item) return false;
    
    if (type === 'dataset') {
      const producingProcess = Object.values(graphData.processes || {}).find((p: any) =>
        p.output_dataset_ids?.includes(id)
      );
      if (producingProcess) {
        const pId = (producingProcess as any).id;
        if (collapsedNodeIds.includes(pId)) return true;
        return isHierarchicalAncestorCollapsed(pId, 'process', producingProcess);
      }

      const consumingProcess = Object.values(graphData.processes || {}).find((p: any) =>
        p.input_dataset_ids?.includes(id)
      );
      if (consumingProcess) {
        const pId = (consumingProcess as any).id;
        if (collapsedNodeIds.includes(pId)) return true;
        return isHierarchicalAncestorCollapsed(pId, 'process', consumingProcess);
      }

      if (viewState.level === 'HIERARCHICAL_LINEAGE') {
        return true;
      }
    }

    if (type === 'column' && item.dataset_id) {
      if (collapsedNodeIds.includes(item.dataset_id)) return true;
      const parentDs = graphData.datasets[item.dataset_id];
      if (parentDs && isHierarchicalAncestorCollapsed(item.dataset_id, 'dataset', parentDs)) return true;
    }
    
    if (type === 'transformation' && item.process_id) {
      if (collapsedNodeIds.includes(item.process_id)) return true;
      const parentProc = graphData.processes[item.process_id];
      if (parentProc && isHierarchicalAncestorCollapsed(item.process_id, 'process', parentProc)) return true;
    }
    
    if (type === 'process' && item.execution_unit_id) {
      if (collapsedNodeIds.includes(item.execution_unit_id)) return true;
      const parentEu = graphData.execution_units[item.execution_unit_id];
      if (parentEu && isHierarchicalAncestorCollapsed(item.execution_unit_id, 'execution_unit', parentEu)) return true;
    }
    
    if (type === 'execution_unit' && item.workflow_id) {
      if (collapsedNodeIds.includes(item.workflow_id)) return true;
      const parentWf = graphData.workflows[item.workflow_id];
      if (parentWf && isHierarchicalAncestorCollapsed(item.workflow_id, 'workflow', parentWf)) return true;
    }
    
    if (type === 'workflow' && item.orchestrator_id) {
      if (collapsedNodeIds.includes(item.orchestrator_id)) return true;
    }
    
    return false;
  };

  const getVisibleNodeId = (id: string): string => {
    if (nodes.some(n => n.id === id)) {
      return id;
    }
    
    let currentType = '';
    let currentItem = null;
    
    if (graphData.columns && graphData.columns[id]) {
      currentItem = graphData.columns[id];
      currentType = 'column';
    } else if (graphData.transformations && graphData.transformations[id]) {
      currentItem = graphData.transformations[id];
      currentType = 'transformation';
    } else if (graphData.processes && graphData.processes[id]) {
      currentItem = graphData.processes[id];
      currentType = 'process';
    } else if (graphData.execution_units && graphData.execution_units[id]) {
      currentItem = graphData.execution_units[id];
      currentType = 'execution_unit';
    } else if (graphData.workflows && graphData.workflows[id]) {
      currentItem = graphData.workflows[id];
      currentType = 'workflow';
    } else if (graphData.datasets && graphData.datasets[id]) {
      currentItem = graphData.datasets[id];
      currentType = 'dataset';
    } else if (graphData.orchestrators && graphData.orchestrators[id]) {
      currentItem = graphData.orchestrators[id];
      currentType = 'orchestrator';
    }
    
    if (!currentItem) return id;
    
    let parentId = '';
    if (currentType === 'column') {
      parentId = currentItem.dataset_id;
    } else if (currentType === 'transformation') {
      parentId = currentItem.process_id;
    } else if (currentType === 'process') {
      parentId = currentItem.execution_unit_id;
    } else if (currentType === 'execution_unit') {
      parentId = currentItem.workflow_id;
    } else if (currentType === 'workflow') {
      parentId = currentItem.orchestrator_id;
    }
    
    if (parentId) {
      return getVisibleNodeId(parentId);
    }
    
    return id;
  };

  const addNode = (id: string, type: string, item: any, subtitle?: string, faded = false) => {
    if (type === 'orchestrator') {
      return; // Ignore orchestrator nodes in graph view as per user requirements
    }
    if (isHierarchicalAncestorCollapsed(id, type, item)) {
      return;
    }

    const isCollapsedNow = collapsedNodeIds.includes(id);

    let hasChildren = false;
    let childCount = 0;
    
    if (type === 'dataset' && graphData.columns) {
      const cols = Object.values(graphData.columns).filter((c: any) => c.dataset_id === id);
      hasChildren = cols.length > 0;
      childCount = cols.length;
    } else if (type === 'process') {
      const outputDatasets = Object.values(graphData.datasets || {}).filter((ds: any) =>
        item.output_dataset_ids?.includes(ds.id)
      );
      hasChildren = outputDatasets.length > 0;
      childCount = outputDatasets.length;
    } else if (type === 'execution_unit' && graphData.processes) {
      const procs = Object.values(graphData.processes).filter((p: any) => p.execution_unit_id === id);
      hasChildren = procs.length > 0;
      childCount = procs.length;
    } else if (type === 'workflow' && graphData.execution_units) {
      const eus = Object.values(graphData.execution_units).filter((u: any) => u.workflow_id === id);
      hasChildren = eus.length > 0;
      childCount = eus.length;
    } else if (type === 'orchestrator' && graphData.workflows) {
      const wfs = Object.values(graphData.workflows).filter((w: any) => w.orchestrator_id === id);
      hasChildren = wfs.length > 0;
      childCount = wfs.length;
    }

    nodes.push({
      id,
      type: 'custom',
      position: { x: 0, y: 0 },
      data: { 
        id, 
        type, 
        name: item.name || item.id, 
        subtitle, 
        onClick: onNodeClick, 
        faded, 
        raw: item,
        parentContext: getParentContext(type, item),
        isCollapsed: isCollapsedNow,
        hasChildren,
        childCount
      },
    });
  };

  const addEdge = (source: string, target: string, label: string, animated = false) => {
    const resolvedSource = getVisibleNodeId(source);
    const resolvedTarget = getVisibleNodeId(target);

    if (resolvedSource === resolvedTarget) return;

    const sourceExists = nodes.some(n => n.id === resolvedSource);
    const targetExists = nodes.some(n => n.id === resolvedTarget);
    if (!sourceExists || !targetExists) return;

    // Prevent duplicate edges in the same direction between the same two nodes
    const existing = edges.find(e => e.source === resolvedSource && e.target === resolvedTarget);
    if (existing) {
      if (existing.label === 'USED_IN' && label === 'INPUT') {
        existing.label = 'INPUT';
      } else if (existing.label === 'HAS_TRANSFORMATION' && label === 'RUNS') {
        existing.label = 'RUNS';
        existing.animated = true;
      } else if (existing.label !== label) {
        if (!existing.label || !existing.label.includes(label)) {
          existing.label = `${existing.label} / ${label}`;
        }
      }
      return;
    }

    edges.push({
      id: `${label}-${resolvedSource}-${resolvedTarget}`,
      source: resolvedSource,
      target: resolvedTarget,
      type: 'default',
      animated,
      style: { strokeWidth: 2, stroke: '#94a3b8' },
      label,
      labelStyle: { fill: '#64748b', fontSize: 10, fontWeight: 500 },
      labelBgStyle: { fill: '#f8fafc', fillOpacity: 0.8 },
    });
  };

  const relationships = graphData.relationships || [];

  const addImplicitDependencies = () => {
    const writes = relationships.filter((r: any) => r.relation_type === 'WRITES');
    const reads = relationships.filter((r: any) => r.relation_type === 'READS');
    
    reads.forEach((rRel: any) => {
      const readerId = rRel.source_id;
      const datasetId = rRel.target_id;
      const ws = writes.filter((w: any) => w.target_id === datasetId);
      
      ws.forEach((wRel: any) => {
        const writerId = wRel.source_id;
        if (writerId !== readerId) {
          const readerNode = nodes.find(n => n.id === readerId);
          const writerNode = nodes.find(n => n.id === writerId);
          
          if (readerNode && writerNode) {
            const edgeId = `DEPENDS_ON-${writerId}-${readerId}`;
            // If there's no existing DEPENDS_ON edge natively (target is source, source is target due to graph layout direction)
            if (!edges.some(e => e.id === edgeId) && !edges.some(e => e.source === writerId && e.target === readerId && e.label === 'DEPENDS_ON')) {
               edges.push({
                  id: edgeId,
                  source: writerId,
                  target: readerId,
                  type: 'default',
                  animated: true, // implicit dependencies can be animated to distinguish
                  style: { strokeWidth: 2, stroke: '#64748b', strokeDasharray: '4 4' },
                  label: 'DEPENDS_ON (auto)',
                  labelStyle: { fill: '#64748b', fontSize: 10, fontWeight: 500 },
                  labelBgStyle: { fill: '#f8fafc', fillOpacity: 0.8 },
                });
            }
          }
        }
      });
    });
  };

  if (viewState.level === 'EXECUTION_LEVEL') {

    Object.values(graphData.orchestrators).forEach((o: any) => addNode(o.id, 'orchestrator', o, o.scheduler));
    Object.values(graphData.workflows).forEach((w: any) => addNode(w.id, 'workflow', w, w.trigger));
    Object.values(graphData.execution_units).forEach((u: any) => addNode(u.id, 'execution_unit', u, u.unit_type));

    relationships.forEach((rel: any) => {
      if (['HAS_WORKFLOW', 'HAS_EXECUTION_UNIT', 'DEPENDS_ON'].includes(rel.relation_type)) {
        // filter out only relations between Orch, WF, EU
        const sourceExists = nodes.find(n => n.id === rel.source_id);
        const targetExists = nodes.find(n => n.id === rel.target_id);
        if (sourceExists && targetExists) {
          if (rel.relation_type === 'DEPENDS_ON') {
            addEdge(rel.target_id, rel.source_id, rel.relation_type);
          } else {
            addEdge(rel.source_id, rel.target_id, rel.relation_type);
          }
        }
      }
    });
  } 
  else if (viewState.level === 'WORKFLOW_LEVEL') {
    const wfId = viewState.focusId;
    const wf = graphData.workflows[wfId!];
    if (wf) addNode(wf.id, 'workflow', wf, wf.trigger);

    // Get execution units for this workflow
    const executionUnits = Object.values(graphData.execution_units).filter((u: any) => u.workflow_id === wfId);
    executionUnits.forEach((u: any) => addNode(u.id, 'execution_unit', u, u.unit_type));

    // Get processes for these execution units
    const euIds = executionUnits.map((u: any) => u.id);
    const processes = Object.values(graphData.processes).filter((p: any) => euIds.includes(p.execution_unit_id));
    processes.forEach((p: any) => addNode(p.id, 'process', p, p.process_type));

    relationships.forEach((rel: any) => {
      const sourceExists = nodes.find(n => n.id === rel.source_id);
      const targetExists = nodes.find(n => n.id === rel.target_id);
      if (sourceExists && targetExists) {
        if (rel.relation_type === 'DEPENDS_ON' || rel.relation_type === 'READS') {
          addEdge(rel.target_id, rel.source_id, rel.relation_type);
        } else {
          addEdge(rel.source_id, rel.target_id, rel.relation_type);
        }
      }
    });
  }
  else if (viewState.level === 'EXECUTION_UNIT_LEVEL') {
    const euId = viewState.focusId;
    const eu = graphData.execution_units[euId!];
    if (eu) addNode(eu.id, 'execution_unit', eu, eu.unit_type);

    const processes = Object.values(graphData.processes).filter((p: any) => p.execution_unit_id === euId);
    processes.forEach((p: any) => addNode(p.id, 'process', p, p.process_type));
    
    // Add neighbor EUs as context
    const neighborEuIds = new Set<string>();
    relationships.forEach((rel: any) => {
      if (rel.relation_type === 'DEPENDS_ON' && rel.source_type === 'execution_unit' && rel.target_type === 'execution_unit') {
        if (rel.source_id === euId) neighborEuIds.add(rel.target_id);
        if (rel.target_id === euId) neighborEuIds.add(rel.source_id);
      }
    });
    
    neighborEuIds.forEach(id => {
      const neighborEu = graphData.execution_units[id];
      if (neighborEu) addNode(neighborEu.id, 'execution_unit', neighborEu, neighborEu.unit_type, true); // faded = true
    });
    
    // Add datasets read or written by these processes to show internal and external data dependencies
    const euDatasetIds = new Set<string>();
    relationships.forEach((rel: any) => {
      if (['READS', 'WRITES'].includes(rel.relation_type) && rel.target_type === 'dataset') {
        if (processes.find((p: any) => p.id === rel.source_id)) {
          euDatasetIds.add(rel.target_id);
        }
      }
    });

    Array.from(euDatasetIds).forEach((id: string) => {
      const ds = graphData.datasets[id];
      if (ds) addNode(ds.id, 'dataset', ds, ds.format);
    });

    relationships.forEach((rel: any) => {
      const sourceExists = nodes.find(n => n.id === rel.source_id);
      const targetExists = nodes.find(n => n.id === rel.target_id);
      if (sourceExists && targetExists) {
        if (rel.relation_type === 'DEPENDS_ON' || rel.relation_type === 'READS') {
          addEdge(rel.target_id, rel.source_id, rel.relation_type);
        } else {
          addEdge(rel.source_id, rel.target_id, rel.relation_type);
        }
      }
    });
  }
  else if (viewState.level === 'PROCESS_LEVEL') {
    const processId = viewState.focusId;
    const process = graphData.processes[processId!];
    if (process) addNode(process.id, 'process', process, process.process_type);

    // Get datasets read/written by this process
    const processRels = relationships.filter((r: any) => r.source_id === processId || r.target_id === processId);
    const datasetIds = processRels.filter((r: any) => ['READS', 'WRITES'].includes(r.relation_type) && r.target_type === 'dataset').map((r: any) => r.target_id);
    
    // Add neighbor processes as context
    const neighborProcessIds = new Set<string>();
    relationships.forEach((rel: any) => {
      if (rel.relation_type === 'DEPENDS_ON' && rel.source_type === 'process' && rel.target_type === 'process') {
        if (rel.source_id === processId) neighborProcessIds.add(rel.target_id);
        if (rel.target_id === processId) neighborProcessIds.add(rel.source_id);
      }
    });

    neighborProcessIds.forEach(id => {
      const neighborP = graphData.processes[id];
      if (neighborP) addNode(neighborP.id, 'process', neighborP, neighborP.process_type, true); // faded = true
    });
    
    // Add columns directly affected by transformations in this process
    const transformations = Object.values(graphData.transformations).filter((t: any) => t.process_id === processId);
    let colIds = new Set<string>();
    transformations.forEach((t: any) => {
      getTransformationInputColumnIds(t).forEach((c: string) => colIds.add(c));
      getTransformationOutputColumnIds(t).forEach((c: string) => colIds.add(c));
    });

    datasetIds.forEach((id: string) => {
      const ds = graphData.datasets[id];
      if (ds) addNode(ds.id, 'dataset', ds, ds.format);
    });

    Array.from(colIds).forEach((id: string) => {
      const col = graphData.columns[id];
      if (col) addNode(col.id, 'column', col, col.data_type);
    });

    // Add transformations
    transformations.forEach((t: any) => {
       addNode(t.id, 'transformation', t, t.transformation_type);
    });

    // Edges
    relationships.forEach((rel: any) => {
      const sourceExists = nodes.find(n => n.id === rel.source_id);
      const targetExists = nodes.find(n => n.id === rel.target_id);
      if (sourceExists && targetExists) {
        if (rel.relation_type === 'DEPENDS_ON' || rel.relation_type === 'READS') {
          addEdge(rel.target_id, rel.source_id, rel.relation_type);
        } else {
          addEdge(rel.source_id, rel.target_id, rel.relation_type);
        }
      }
    });

    // Custom edges for transformations
    transformations.forEach((t: any) => {
      getTransformationInputColumnIds(t).forEach((c: string) => {
        if (nodes.find(n => n.id === c)) addEdge(c, t.id, 'INPUT');
      });
      getTransformationOutputColumnIds(t).forEach((c: string) => {
        if (nodes.find(n => n.id === c)) addEdge(t.id, c, 'OUTPUT');
      });
    });
  }
  else if (viewState.level === 'DATASET_LEVEL') {
    const dsId = viewState.focusId;
    const ds = graphData.datasets[dsId!];
    if (ds) addNode(ds.id, 'dataset', ds, ds.format);

    const cols = Object.values(graphData.columns).filter((c: any) => c.dataset_id === dsId);
    cols.forEach((c: any) => {
      addNode(c.id, 'column', c, c.data_type);
      addEdge(dsId!, c.id, 'HAS_COLUMN');
    });
  }
  else if (viewState.level === 'COLUMN_LINEAGE' || viewState.level === 'EXPANDED_TRANSFORMATION') {
    const focusId = viewState.focusId!;
    // Trace lineage: given a column, find all upstream and downstream columns via transformations
    const colsToInclude = new Set<string>();
    const transToInclude = new Set<string>();
    const processToInclude = new Set<string>();

    const direction = viewState.lineageDirection || 'all';

    const dfs = (colId: string, currentDir: 'all' | 'upstream' | 'downstream') => {
      if (colsToInclude.has(colId)) return;
      colsToInclude.add(colId);

      Object.values(graphData.transformations).forEach((t: any) => {
        const inputColIds = getTransformationInputColumnIds(t);
        const outputColIds = getTransformationOutputColumnIds(t);
        const isInput = inputColIds.includes(colId);
        const isOutput = outputColIds.includes(colId);

        if (currentDir === 'upstream' || currentDir === 'all') {
          // Trace upstream: we look for transformations where this column is an output,
          // meaning they feed INTO this column. Then recurse on their input columns.
          if (isOutput) {
            transToInclude.add(t.id);
            if (viewState.level === 'EXPANDED_TRANSFORMATION') {
              processToInclude.add(t.process_id);
            }
            inputColIds.forEach((c: string) => dfs(c, 'upstream'));
          }
        }

        if (currentDir === 'downstream' || currentDir === 'all') {
          // Trace downstream: we look for transformations where this column is an input,
          // meaning this column feeds INTO them. Then recurse on their output columns.
          if (isInput) {
            transToInclude.add(t.id);
            if (viewState.level === 'EXPANDED_TRANSFORMATION') {
              processToInclude.add(t.process_id);
            }
            outputColIds.forEach((c: string) => dfs(c, 'downstream'));
          }
        }
      });
    };

    dfs(focusId, direction);

    // Build the nodes
    Array.from(colsToInclude).forEach((id: string) => {
      const col = graphData.columns[id];
      const isFaded = viewState.focusMode && focusId !== id;
      if (col) addNode(col.id, 'column', col, col.data_type, isFaded);
    });
    Array.from(transToInclude).forEach((id: string) => {
      const t = graphData.transformations[id];
      if (t) addNode(t.id, 'transformation', t, t.transformation_type);
    });
    Array.from(processToInclude).forEach((id: string) => {
      const p = graphData.processes[id];
      if (p) addNode(p.id, 'process', p, p.process_type);
    });

    // Build edges
    Array.from(transToInclude).forEach((id: string) => {
      const t = graphData.transformations[id];
      if (!t) return;
      const hasProcess = viewState.level === 'EXPANDED_TRANSFORMATION' && processToInclude.has(t.process_id);

      getTransformationInputColumnIds(t).forEach((c: string) => {
        if (colsToInclude.has(c)) {
          // Always trace direct Column -> Transformation
          addEdge(c, t.id, 'INPUT');
        }
      });

      if (hasProcess) {
        addEdge(t.process_id, t.id, 'RUNS', true);
      }

      getTransformationOutputColumnIds(t).forEach((c: string) => {
        if (colsToInclude.has(c)) {
          addEdge(t.id, c, 'WRITES');
        }
      });
    });
  }
  else if (viewState.level === 'GLOBAL_LINEAGE' || viewState.level === 'HIERARCHICAL_LINEAGE') {
    // Add all orchestrators, workflows, execution units, datasets, processes, columns, and transformations
    Object.values(graphData.orchestrators || {}).forEach((o: any) => addNode(o.id, 'orchestrator', o, o.scheduler));
    Object.values(graphData.workflows || {}).forEach((w: any) => addNode(w.id, 'workflow', w, w.trigger));
    Object.values(graphData.execution_units || {}).forEach((u: any) => addNode(u.id, 'execution_unit', u, u.unit_type));
    Object.values(graphData.processes || {}).forEach((p: any) => addNode(p.id, 'process', p, p.process_type));
    Object.values(graphData.datasets || {}).forEach((ds: any) => addNode(ds.id, 'dataset', ds, ds.format));
    Object.values(graphData.columns || {}).forEach((col: any) => addNode(col.id, 'column', col, col.data_type));
    Object.values(graphData.transformations || {}).forEach((t: any) => addNode(t.id, 'transformation', t, t.transformation_type));

    // Add native general relationships
    relationships.forEach((rel: any) => {
      const sourceExists = nodes.find(n => n.id === rel.source_id);
      const targetExists = nodes.find(n => n.id === rel.target_id);
      if (sourceExists && targetExists) {
        if (rel.relation_type === 'DEPENDS_ON' || rel.relation_type === 'READS') {
          addEdge(rel.target_id, rel.source_id, rel.relation_type);
        } else {
          addEdge(rel.source_id, rel.target_id, rel.relation_type);
        }
      }
    });

    // Add dataset schema HAS_COLUMN connections
    Object.values(graphData.columns || {}).forEach((col: any) => {
      if (nodes.some(n => n.id === col.dataset_id)) {
        addEdge(col.dataset_id, col.id, 'HAS_COLUMN');
      }
    });

    // Add transformation input/output column connections
    Object.values(graphData.transformations || {}).forEach((t: any) => {
      getTransformationInputColumnIds(t).forEach((c: string) => {
        if (nodes.some(n => n.id === c)) addEdge(c, t.id, 'INPUT');
      });
      getTransformationOutputColumnIds(t).forEach((c: string) => {
        if (nodes.some(n => n.id === c)) addEdge(t.id, c, 'WRITES');
      });
      if (nodes.some(n => n.id === t.process_id)) {
        addEdge(t.process_id, t.id, 'RUNS', true);
      }
    });
  }

  // Virtual relationships when Process is filtered out
  if (searchTypeFilters) {
    const isProcessFilteredOut = !searchTypeFilters.includes('process');
    const isEuFilteredOut = !searchTypeFilters.includes('execution_unit');
    const isWorkflowFilteredOut = !searchTypeFilters.includes('workflow');

    if (isProcessFilteredOut) {
      const addVirtualEdge = (source: string, target: string, label: string) => {
        // Prevent bidirectional or duplicate virtual edges between these same two nodes
        const existing = edges.find(e => 
          (e.source === source && e.target === target) || 
          (e.source === target && e.target === source)
        );

        if (existing) {
          if (existing.label && !existing.label.includes(label)) {
            if ((existing.label.startsWith('READS') && label.startsWith('WRITES')) || 
                (existing.label.startsWith('WRITES') && label.startsWith('READS'))) {
              existing.label = 'READS/WRITES (virtual)';
              existing.style = {
                strokeWidth: 3, 
                stroke: '#0d9488', 
                strokeDasharray: '4 4' 
              };
              existing.labelStyle = { fill: '#115e59', fontSize: 10, fontWeight: 700, fontStyle: 'italic' };
              existing.labelBgStyle = { fill: '#f0fdfa', fillOpacity: 0.95 };
            } else {
              existing.label = `${existing.label} & ${label}`;
            }
          }
          return;
        }

        const edgeId = `VIRTUAL-${label}-${source}-${target}`;
        edges.push({
          id: edgeId,
          source,
          target,
          type: 'default',
          animated: true,
          style: { 
            strokeWidth: 2.5, 
            stroke: '#6366f1', 
            strokeDasharray: '5 5' 
          },
          label,
          labelStyle: { fill: '#4f46e5', fontSize: 10, fontWeight: 600, fontStyle: 'italic' },
          labelBgStyle: { fill: '#e0e7ff', fillOpacity: 0.9 },
        });
      };

      relationships.forEach((rel: any) => {
        let processId = '';
        let datasetId = '';
        let isReads = false;
        let isWrites = false;

        if (rel.relation_type === 'READS' || rel.relation_type === 'WRITES') {
          if (rel.source_type === 'process' && rel.target_type === 'dataset') {
            processId = rel.source_id;
            datasetId = rel.target_id;
            isReads = rel.relation_type === 'READS';
            isWrites = rel.relation_type === 'WRITES';
          } else if (rel.source_type === 'dataset' && rel.target_type === 'process') {
            datasetId = rel.source_id;
            processId = rel.target_id;
            isReads = rel.relation_type === 'READS';
            isWrites = rel.relation_type === 'WRITES';
          }
        }

        if (processId && datasetId) {
          const procItem = graphData.processes?.[processId];
          const executionUnitId = procItem?.execution_unit_id;
          if (executionUnitId) {
            const euItem = graphData.execution_units?.[executionUnitId];
            const workflowId = euItem?.workflow_id;

            if (!isEuFilteredOut) {
              const dsExists = nodes.some(n => n.id === datasetId);
              const euExists = nodes.some(n => n.id === executionUnitId);
              if (dsExists && euExists) {
                if (isReads) {
                  addVirtualEdge(datasetId, executionUnitId, 'READS (virtual)');
                } else if (isWrites) {
                  addVirtualEdge(executionUnitId, datasetId, 'WRITES (virtual)');
                }
              }
            } else if (!isWorkflowFilteredOut && workflowId) {
              const dsExists = nodes.some(n => n.id === datasetId);
              const wfExists = nodes.some(n => n.id === workflowId);
              if (dsExists && wfExists) {
                if (isReads) {
                  addVirtualEdge(datasetId, workflowId, 'READS (virtual)');
                } else if (isWrites) {
                  addVirtualEdge(workflowId, datasetId, 'WRITES (virtual)');
                }
              }
            }
          }
        }
      });
    }
  }

  addImplicitDependencies();

  return { nodes, edges };
}
