const fs = require('fs');
const graphData = JSON.parse(fs.readFileSync('src/data.json', 'utf8'));

const focusId = 'col_staging_ord_id';
const colsToInclude = new Set();
const transToInclude = new Set();
const processToInclude = new Set();

const dfs = (colId) => {
  if (colsToInclude.has(colId)) return;
  colsToInclude.add(colId);

  Object.values(graphData.transformations).forEach((t) => {
    const isInput = (t.input_column_ids || []).includes(colId);
    const isOutput = (t.output_column_ids || []).includes(colId);

    if (isInput || isOutput) {
      transToInclude.add(t.id);
      processToInclude.add(t.process_id);

      if (isInput) {
        (t.output_column_ids || []).forEach((c) => dfs(c));
      }
      if (isOutput) {
        (t.input_column_ids || []).forEach((c) => dfs(c));
      }
    }
  });
};

dfs(focusId);

console.log("transToInclude:", Array.from(transToInclude));
console.log("colsToInclude:", Array.from(colsToInclude));
