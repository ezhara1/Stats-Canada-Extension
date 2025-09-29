const addVectorBtn = document.getElementById('addVectorBtn');
const vectorIdInput = document.getElementById('vectorIdInput');
const vectorButtons = document.getElementById('vectorButtons');
const clearAllBtn = document.getElementById('clearAllBtn');
const splitter = document.getElementById('splitter');
const rightPanel = document.getElementById('rightPanel');
const contentWrap = document.getElementById('contentWrap');
const chartWrap = document.getElementById('chartWrap');

// Footer controls for markers
const togglePointsEl = document.getElementById('togglePoints');
const pointSizeRangeEl = document.getElementById('pointSizeRange');
const pointSizeValueEl = document.getElementById('pointSizeValue');

let allData = [];
// Map of vectorId -> seriesTitle used for legend and right-side buttons
const vectors = new Map();

// Marker state (defaults match UI initial state)
let showPoints = true;
let pointSize = 60;

function updateVectorButtonsUI() {
  if (!vectorButtons) return;
  vectorButtons.innerHTML = '';
  for (const [id, title] of vectors.entries()) {
    const row = document.createElement('div');
    row.className = 'vector-row';
    row.setAttribute('data-remove-id', String(id));

    const idSpan = document.createElement('span');
    idSpan.className = 'vector-id';
    idSpan.textContent = String(id);
    if (title) idSpan.title = title;

    const removeBtn = document.createElement('button');
    removeBtn.className = 'remove-btn';
    removeBtn.type = 'button';
    removeBtn.setAttribute('data-remove-id', String(id));
    removeBtn.textContent = '\u00D7';
    removeBtn.title = 'Remove';

    row.appendChild(idSpan);
    row.appendChild(removeBtn);
    vectorButtons.appendChild(row);
  }
}

// Horizontal resizing via splitter between chart and right panel
(() => {
  if (!splitter || !rightPanel || !contentWrap) return;
  let dragging = false;
  let startX = 0;
  let startRightW = 0;

  const onMouseMove = (e) => {
    if (!dragging) return;
    const dx = e.clientX - startX; // moving right => positive dx
    const wrapW = contentWrap.clientWidth;
    let newW = startRightW + dx; // increase right panel when dragging right
    const minRight = 0; // allow collapsing
    const minChart = 120; // keep a minimal chart width
    const maxRight = Math.max(minRight, wrapW - minChart);
    newW = Math.min(Math.max(newW, minRight), maxRight);
    rightPanel.style.flex = `0 0 ${newW}px`;
  };

  const onMouseUp = () => {
    if (!dragging) return;
    dragging = false;
    document.removeEventListener('mousemove', onMouseMove);
    document.removeEventListener('mouseup', onMouseUp);
    document.body.style.userSelect = '';
  };

  splitter.addEventListener('mousedown', (e) => {
    dragging = true;
    startX = e.clientX;
    startRightW = rightPanel.getBoundingClientRect().width;
    document.addEventListener('mousemove', onMouseMove);
    document.addEventListener('mouseup', onMouseUp);
    document.body.style.userSelect = 'none';
  });
})();

// Footer controls wiring
togglePointsEl?.addEventListener('change', () => {
  const el = togglePointsEl;
  if (el && 'checked' in el) {
    showPoints = el.checked;
    renderChart(allData);
  }
});

pointSizeRangeEl?.addEventListener('input', () => {
  const el = pointSizeRangeEl;
  if (el && 'value' in el) {
    pointSize = Number(el.value) || 60;
    if (pointSizeValueEl) pointSizeValueEl.textContent = String(pointSize);
    // Only matters when points are visible
    if (showPoints) renderChart(allData);
  }
});

function removeVector(vectorId) {
  // Remove all datapoints for this vectorId and its entry
  allData = allData.filter(d => String(d.vectorId) !== String(vectorId));
  vectors.delete(vectorId);
  updateVectorButtonsUI();
  renderChart(allData);
}

// Event delegation for remove buttons
vectorButtons?.addEventListener('click', (e) => {
  const target = e.target;
  if (!(target instanceof Element)) return;
  const host = target.closest('[data-remove-id]');
  if (!host) return;
  const id = host.getAttribute('data-remove-id');
  if (id) removeVector(id);
});

// Clear all vectors
clearAllBtn?.addEventListener('click', () => {
  allData = [];
  vectors.clear();
  updateVectorButtonsUI();
  renderChart(allData);
});

async function fetchData(vectorId) {
  const response = await fetch('https://www150.statcan.gc.ca/t1/wds/rest/getDataFromVectorsAndLatestNPeriods', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json'
    },
    body: JSON.stringify([{
      vectorId: vectorId,
      latestN: 100
    }])
  });
  const json = await response.json();
  return json[0];
}

async function fetchMetadata(vectorId) {
  const response = await fetch('https://www150.statcan.gc.ca/t1/wds/rest/getSeriesInfoFromVector', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json'
    },
    body: JSON.stringify([{
      vectorId: vectorId
    }])
  });
  const json = await response.json();
  return json[0];
}

// Extract a reasonable series title from the StatsCan response in a robust way
function extractSeriesTitle(meta) {
  // Try several possible shapes safely
  const obj = meta?.object;
  return (
    // Preferred exact-cased key from API docs
    obj?.SeriesTitleEn ??
    // Common lowercase variants or structures
    obj?.seriesTitleEn ??
    (Array.isArray(obj) ? obj[0]?.seriesTitleEn : undefined) ??
    obj?.seriesTitle?.en ??
    obj?.SeriesTitle?.en ??
    obj?.SeriesTitle ??
    obj?.seriesTitle ??
    undefined
  );
}

function renderChart(data) {
  const mark = showPoints
    ? { 'type': 'line', 'point': { 'filled': false, 'size': pointSize, 'strokeWidth': 1.5 } }
    : { 'type': 'line' };

  const spec = {
    '$schema': 'https://vega.github.io/schema/vega-lite/v5.json',
    'description': 'A chart of Statistics Canada data.',
    'data': {
      'values': data
    },
    'autosize': { 'type': 'fit', 'contains': 'padding', 'resize': true },
    'mark': mark,
    'encoding': {
      'x': {
        'field': 'date',
        'type': 'temporal',
        'title': 'Date',
        'axis': {
          // Dynamic labeling based on tick granularity inferred from the date itself:
          // - If Jan 1 -> show Year
          // - Else if day is 01 -> show Month + Year
          // - Else show Month Day + Year
          'labelExpr': "(timeFormat(datum.value, '%m') == '01' && timeFormat(datum.value, '%d') == '01') ? timeFormat(datum.value, '%Y') : (timeFormat(datum.value, '%d') == '01') ? timeFormat(datum.value, '%b') + '\\n' + timeFormat(datum.value, '%Y') : timeFormat(datum.value, '%b %d') + '\\n' + timeFormat(datum.value, '%Y')",
          'labelPadding': 6,
          'labelLineHeight': 12
        }
      },
      'y': {
        'field': 'value',
        'type': 'quantitative',
        'title': 'Value'
      },
      'color': {
        'field': 'series',
        'type': 'nominal',
        'title': 'Series',
        'legend': {
          'orient': 'bottom',
          'title': null,
          // No truncation
          'labelLimit': 0,
          // Prefer showing all labels even if they touch
          'labelOverlap': false,
          // Stack legend items into rows at the bottom;
          // set to a higher number (e.g., 2 or 3) to make multiple columns
          'columns': 1
        }
      },
      'tooltip': [
        { 'field': 'series', 'type': 'nominal', 'title': 'Series' },
        { 'field': 'date', 'type': 'temporal', 'title': 'Date', 'format': '%b %d, %Y' },
        { 'field': 'value', 'type': 'quantitative', 'title': 'Value' }
      ]
    },
    'selection': {
      'grid': {
        'type': 'interval',
        'bind': 'scales'
      }
    },
    'width': 'container',
    'height': 'container'
  };

  const frame = document.getElementById('visFrame');
  frame?.contentWindow?.postMessage({ spec }, '*');
}

addVectorBtn.addEventListener('click', async () => {
  const vectorId = vectorIdInput.value.trim();
  if (!vectorId) {
    alert('Please enter a Vector ID.');
    return;
  }

  try {
    const [dataResponse, metadataResponse] = await Promise.all([
      fetchData(vectorId),
      fetchMetadata(vectorId)
    ]);

    if (dataResponse.status === 'SUCCESS' && metadataResponse.status === 'SUCCESS') {
      // Determine a label to separate series and show in legend
      const rawTitle = extractSeriesTitle(metadataResponse);
      const seriesTitle = rawTitle || `Vector ${vectorId}`;
      // Avoid duplicate vectors (same id) from being added again
      const isFirstForId = !vectors.has(vectorId);

      const newData = dataResponse.object.vectorDataPoint.map(dp => ({
        date: dp.refPer,
        value: Number(dp.value),
        series: seriesTitle,
        vectorId: vectorId
      }));

      // If this vectorId was previously added under a different title, keep both series distinct.
      // We always append the new series; Vega-Lite will draw separate lines per unique 'series' value.
      allData.push(...newData);
      // Track and display list of loaded vectors
      if (isFirstForId) {
        vectors.set(vectorId, seriesTitle);
      } else {
        // If same vectorId is added again, update title if previously undefined
        if (!vectors.get(vectorId) && seriesTitle) vectors.set(vectorId, seriesTitle);
      }
      updateVectorButtonsUI();
      renderChart(allData);
      vectorIdInput.value = '';
    } else {
      let errorMessage = '';
      if (dataResponse.status !== 'SUCCESS') errorMessage += `Data Error: ${dataResponse.object[0]}\n`;
      if (metadataResponse.status !== 'SUCCESS') errorMessage += `Metadata Error: ${metadataResponse.object[0]}`;
      alert(errorMessage);
    }
  } catch (error) {
    console.error('Error fetching data:', error);
    alert('An error occurred while fetching data. See the console for details.');
  }
});
