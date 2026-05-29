import dataJson from './data.json';
import { Node, Edge } from '@xyflow/react';

export type ViewLevel = 
  | 'EXECUTION_LEVEL' 
  | 'WORKFLOW_LEVEL' 
  | 'EXECUTION_UNIT_LEVEL'
  | 'PROCESS_LEVEL' 
  | 'DATASET_LEVEL' 
  | 'COLUMN_LINEAGE' 
  | 'EXPANDED_TRANSFORMATION';

export interface ViewState {
  level: ViewLevel;
  focusId?: string;
  focusMode?: boolean;
}

export function buildGraph(viewState: ViewState, graphData: any, onNodeClick: (data: any) => void) {
  const nodes: Node[] = [];
  const edges: Edge[] = [];

  const addNode = (id: string, type: string, item: any, subtitle?: string, faded = false) => {
    nodes.push({
      id,
      type: 'custom',
      position: { x: 0, y: 0 },
      data: { id, type, name: item.name || item.id, subtitle, onClick: onNodeClick, faded, raw: item },
    });
  };

  const addEdge = (source: string, target: string, label: string, animated = false) => {
    edges.push({
      id: `${label}-${source}-${target}`,
      source,
      target,
      type: 'default',
      animated,
      style: { strokeWidth: 2, stroke: '#94a3b8' },
      label,
      labelStyle: { fill: '#64748b', fontSize: 10, fontWeight: 500 },
      labelBgStyle: { fill: '#f8fafc', fillOpacity: 0.8 },
    });
  };

  const relationships = graphData.relationships || [];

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
          addEdge(rel.source_id, rel.target_id, rel.relation_type);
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
        addEdge(rel.source_id, rel.target_id, rel.relation_type);
      }
    });
  }
  else if (viewState.level === 'EXECUTION_UNIT_LEVEL') {
    const euId = viewState.focusId;
    const eu = graphData.execution_units[euId!];
    if (eu) addNode(eu.id, 'execution_unit', eu, eu.unit_type);

    const processes = Object.values(graphData.processes).filter((p: any) => p.execution_unit_id === euId);
    processes.forEach((p: any) => addNode(p.id, 'process', p, p.process_type));

    relationships.forEach((rel: any) => {
      const sourceExists = nodes.find(n => n.id === rel.source_id);
      const targetExists = nodes.find(n => n.id === rel.target_id);
      if (sourceExists && targetExists) {
        addEdge(rel.source_id, rel.target_id, rel.relation_type);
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
    
    // Add columns directly affected by transformations in this process
    const transformations = Object.values(graphData.transformations).filter((t: any) => t.process_id === processId);
    let colIds = new Set<string>();
    transformations.forEach((t: any) => {
      (t.input_column_ids || []).forEach((c: string) => colIds.add(c));
      (t.output_column_ids || []).forEach((c: string) => colIds.add(c));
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
        addEdge(rel.source_id, rel.target_id, rel.relation_type);
      }
    });

    // Custom edges for transformations
    transformations.forEach((t: any) => {
      (t.input_column_ids || []).forEach((c: string) => {
        if (nodes.find(n => n.id === c)) addEdge(c, t.id, 'INPUT');
      });
      (t.output_column_ids || []).forEach((c: string) => {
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

    const dfs = (colId: string) => {
      if (colsToInclude.has(colId)) return;
      colsToInclude.add(colId);

      // Find transformations where this is input or output
      Object.values(graphData.transformations).forEach((t: any) => {
        const isInput = (t.input_column_ids || []).includes(colId);
        const isOutput = (t.output_column_ids || []).includes(colId);

        if (isInput || isOutput) {
          transToInclude.add(t.id);
          // if we want to expand processes
          if (viewState.level === 'EXPANDED_TRANSFORMATION') {
            processToInclude.add(t.process_id);
          }

          if (isInput) {
            (t.output_column_ids || []).forEach((c: string) => dfs(c));
          }
          if (isOutput) {
            (t.input_column_ids || []).forEach((c: string) => dfs(c));
          }
        }
      });
    };

    dfs(focusId);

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
      (t.input_column_ids || []).forEach((c: string) => {
        if (colsToInclude.has(c)) addEdge(c, t.id, 'INPUT');
      });
      (t.output_column_ids || []).forEach((c: string) => {
        if (colsToInclude.has(c)) addEdge(t.id, c, 'OUTPUT');
      });
      if (viewState.level === 'EXPANDED_TRANSFORMATION' && processToInclude.has(t.process_id)) {
        addEdge(t.process_id, t.id, 'HAS_TRANSFORMATION', true);
      }
    });
  }

  return { nodes, edges };
}
