import dataJson from './data.json';
import { buildGraph } from './graphBuilder';

const viewState = {
  level: 'PROCESS_LEVEL',
  focusId: 'process_360_agg',
  focusMode: true,
};

const graph = buildGraph(viewState as any, dataJson as any, () => {});
const hasT = graph.edges.filter(e => e.label === 'HAS_TRANSFORMATION');
console.log(hasT.map(e => e.id));





