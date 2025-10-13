const addVectorBtn = document.getElementById('addVectorBtn');
const vectorIdInput = document.getElementById('vectorIdInput');
const vectorButtons = document.getElementById('vectorButtons');
const clearAllBtn = document.getElementById('clearAllBtn');
const splitter = document.getElementById('splitter');
const rightPanel = document.getElementById('rightPanel');
const contentWrap = document.getElementById('contentWrap');
const chartWrap = document.getElementById('chartWrap');
const cubeTitleEl = document.getElementById('cubeTitle');

// Footer controls for markers
const togglePointsEl = document.getElementById('togglePoints');
const pointSizeRangeEl = document.getElementById('pointSizeRange');
const pointSizeValueEl = document.getElementById('pointSizeValue');
const latestNInput = document.getElementById('latestNInput');
const applyLatestNBtn = document.getElementById('applyLatestNBtn');
// Saved views controls
const viewNameInput = document.getElementById('viewNameInput');
const saveViewBtn = document.getElementById('saveViewBtn');
const savedViewsSelect = document.getElementById('savedViewsSelect');
const loadViewBtn = document.getElementById('loadViewBtn');
const deleteViewBtn = document.getElementById('deleteViewBtn');

let allData = [];
// Map of vectorId -> seriesTitle used for legend and right-side buttons
const vectors = new Map();
// Track product IDs for each vector and cache cube titles
const vectorProductIds = new Map(); // vectorId -> productId
const productTitles = new Map();    // productId -> cubeTitle

// Marker state (defaults match UI initial state)
let showPoints = true;
let pointSize = 60;
// Latest N periods (applies to future fetches)
let latestN = 100;
if (latestNInput && 'value' in latestNInput) {
  const initialN = Number(latestNInput.value);
  if (!Number.isNaN(initialN)) latestN = Math.min(500, Math.max(1, initialN));
}

// ---------------------
// Saved Views: storage helpers
// ---------------------
function storageGet(key) {
  return new Promise((resolve) => {
    try {
      chrome.storage?.local.get([key], (res) => resolve(res?.[key] ?? {}));
    } catch {
      resolve({});
    }
  });
}

function storageSet(obj) {
  return new Promise((resolve) => {
    try {
      chrome.storage?.local.set(obj, () => resolve());
    } catch {
      resolve();
    }
  });
}

async function refreshSavedViewsList() {
  const all = await storageGet('savedViews');
  if (!savedViewsSelect) return;
  savedViewsSelect.innerHTML = '';
  const names = Object.keys(all).sort((a, b) => a.localeCompare(b));
  for (const name of names) {
    const opt = document.createElement('option');
    opt.value = name;
    opt.textContent = name;
    savedViewsSelect.appendChild(opt);
  }
}

async function saveCurrentView() {
  const name = (viewNameInput?.value || '').trim();
  if (!name) { alert('Enter a view name.'); return; }
  const vectorIds = Array.from(vectors.keys());
  const payload = {
    vectorIds,
    vectorTitles: Object.fromEntries(vectors.entries()),
    latestN,
    showPoints,
    pointSize,
    savedAt: new Date().toISOString()
  };
  const all = await storageGet('savedViews');
  all[name] = payload;
  await storageSet({ savedViews: all });
  await refreshSavedViewsList();
  alert('View saved.');
}

async function loadSelectedView() {
  if (!savedViewsSelect) return;
  const name = savedViewsSelect.value;
  if (!name) { alert('Select a saved view.'); return; }
  const all = await storageGet('savedViews');
  const v = all?.[name];
  if (!v) { alert('Saved view not found.'); return; }

  // Restore settings
  latestN = Math.min(500, Math.max(1, Number(v.latestN) || 100));
  if (latestNInput) latestNInput.value = String(latestN);
  showPoints = !!v.showPoints;
  if (togglePointsEl && 'checked' in togglePointsEl) togglePointsEl.checked = showPoints;
  pointSize = Math.max(2, Number(v.pointSize) || 60);
  if (pointSizeRangeEl) pointSizeRangeEl.value = String(pointSize);
  if (pointSizeValueEl) pointSizeValueEl.textContent = String(pointSize);

  // Clear current state
  allData = [];
  vectors.clear();
  vectorProductIds.clear();
  updateVectorButtonsUI();
  renderChart(allData);
  updateCubeTitleUI();

  const ids = Array.isArray(v.vectorIds) ? v.vectorIds : [];
  if (ids.length === 0) return;

  // Fetch data+metadata for each vector and rebuild
  const tasks = ids.map(async (id) => {
    try {
      const [dataResp, metaResp] = await Promise.all([fetchData(id), fetchMetadata(id)]);
      if (dataResp?.status !== 'SUCCESS' || metaResp?.status !== 'SUCCESS') {
        return { id, error: true };
      }
      const seriesTitle = (v.vectorTitles && v.vectorTitles[id]) || extractSeriesTitle(metaResp) || `Vector ${id}`;
      const rows = (dataResp.object?.vectorDataPoint || []).map(dp => ({
        date: dp.refPer,
        value: Number(dp.value),
        series: seriesTitle,
        vectorId: id
      }));
      const productId = extractProductId(metaResp);
      return { id, rows, seriesTitle, productId };
    } catch (e) {
      return { id, error: true };
    }
  });

  const settled = await Promise.all(tasks);
  const errors = [];
  for (const res of settled) {
    if (!res || res.error) { errors.push(`Vector ${res?.id ?? '?'} failed to load.`); continue; }
    allData.push(...res.rows);
    vectors.set(res.id, res.seriesTitle);
    if (res.productId) {
      vectorProductIds.set(res.id, res.productId);
      if (!productTitles.has(res.productId)) {
        try {
          const cubeMeta = await fetchCubeMetadata(res.productId);
          if (cubeMeta?.status === 'SUCCESS') {
            const title = extractCubeTitle(cubeMeta);
            if (title) productTitles.set(res.productId, title);
          }
        } catch {}
      }
    }
  }
  updateVectorButtonsUI();
  renderChart(allData);
  updateCubeTitleUI();
  if (errors.length) alert(errors.join('\n'));
}

async function deleteSelectedView() {
  if (!savedViewsSelect) return;
  const name = savedViewsSelect.value;
  if (!name) { alert('Select a saved view.'); return; }
  const all = await storageGet('savedViews');
  if (!all?.[name]) return;
  delete all[name];
  await storageSet({ savedViews: all });
  await refreshSavedViewsList();
}

// Try to extract productId from series metadata response
function extractProductId(meta) {
  const obj = meta?.object;
  if (!obj) return undefined;
  // Handle variants and array case
  const candidate = (
    obj?.productId ??
    obj?.productID ??
    (Array.isArray(obj) ? obj[0]?.productId : undefined) ??
    obj?.product?.id ??
    obj?.cube?.productId ??
    undefined
  );
  // Normalize to string to use as map key
  if (candidate == null) return undefined;
  return String(candidate);
}

// Extract cube title (English) from cube metadata response
function extractCubeTitle(cubeMeta) {
  const obj = cubeMeta?.object;
  return (
    obj?.cubeTitleEn ??
    obj?.cubeTitle?.en ??
    obj?.cubeTitle ??
    undefined
  );
}

// Update the title area above the chart using current vectors' product IDs
function updateCubeTitleUI() {
  if (!cubeTitleEl) return;
  const activeIds = new Set(Array.from(vectors.keys()).map(id => vectorProductIds.get(id)).filter(Boolean));
  if (activeIds.size === 0) {
    cubeTitleEl.textContent = '';
    cubeTitleEl.style.display = 'none';
    return;
  }
  const titles = Array.from(activeIds).map(pid => productTitles.get(pid) || `Product ${pid}`);
  cubeTitleEl.textContent = titles.join(' • ');
  cubeTitleEl.style.display = '';
}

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

// Latest N wiring (applies to future vector fetches)
latestNInput?.addEventListener('change', () => {
  const el = latestNInput;
  if (el && 'value' in el) {
    let n = Number(el.value);
    if (!Number.isFinite(n)) n = 100;
    n = Math.min(500, Math.max(1, Math.floor(n)));
    el.value = String(n);
    latestN = n;
  }
});

// Apply latestN to all loaded vectors by refetching
applyLatestNBtn?.addEventListener('click', async () => {
  const btn = applyLatestNBtn;
  const ids = Array.from(vectors.keys());
  if (ids.length === 0) return; // nothing to update
  try {
    if (btn) { btn.disabled = true; btn.textContent = 'Updating…'; }
    const settled = await Promise.allSettled(ids.map(id => fetchData(id)));
    const rebuilt = [];
    const errors = [];
    settled.forEach((res, i) => {
      const id = ids[i];
      if (res.status === 'fulfilled') {
        const dataResponse = res.value;
        if (dataResponse && dataResponse.status === 'SUCCESS') {
          const seriesTitle = vectors.get(id) || `Vector ${id}`;
          const rows = (dataResponse.object?.vectorDataPoint || []).map(dp => ({
            date: dp.refPer,
            value: Number(dp.value),
            series: seriesTitle,
            vectorId: id
          }));
          rebuilt.push(...rows);
        } else {
          errors.push(`Vector ${id}: ${dataResponse?.object?.[0] ?? 'Failed to fetch'}`);
        }
      } else {
        errors.push(`Vector ${id}: ${String(res.reason)}`);
      }
    });
    allData = rebuilt;
    renderChart(allData);
    if (errors.length) alert(errors.join('\n'));
  } catch (e) {
    console.error('Update latestN failed:', e);
    alert('Failed to update data for all vectors. See console for details.');
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = 'Update'; }
  }
});

function removeVector(vectorId) {
  // Remove all datapoints for this vectorId and its entry
  allData = allData.filter(d => String(d.vectorId) !== String(vectorId));
  vectors.delete(vectorId);
  // Clean up product mapping for this vector
  vectorProductIds.delete(String(vectorId));
  updateVectorButtonsUI();
  renderChart(allData);
  updateCubeTitleUI();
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
  vectorProductIds.clear();
  updateVectorButtonsUI();
  renderChart(allData);
  updateCubeTitleUI();
});

async function fetchData(vectorId) {
  const response = await fetch('https://www150.statcan.gc.ca/t1/wds/rest/getDataFromVectorsAndLatestNPeriods', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json'
    },
    body: JSON.stringify([{
      vectorId: vectorId,
      latestN: latestN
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

// Fetch product/cube metadata to get cube title
async function fetchCubeMetadata(productId) {
  const response = await fetch('https://www150.statcan.gc.ca/t1/wds/rest/getCubeMetadata', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json'
    },
    body: JSON.stringify([{ productId }])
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
        'bind': 'scales',
        'mark': { 'fill': 'transparent', 'stroke': 'transparent', 'fillOpacity': 0, 'strokeOpacity': 0 }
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
      // Extract and cache product/cube info
      const productId = extractProductId(metadataResponse);
      if (productId) {
        vectorProductIds.set(vectorId, productId);
        if (!productTitles.has(productId)) {
          try {
            const cubeMeta = await fetchCubeMetadata(productId);
            if (cubeMeta?.status === 'SUCCESS') {
              const title = extractCubeTitle(cubeMeta);
              if (title) productTitles.set(productId, title);
            }
          } catch (e) {
            console.warn('Cube metadata fetch failed for product', productId, e);
          }
        }
      }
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
      updateCubeTitleUI();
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

// ---------------------
// Saved views wiring
// ---------------------
saveViewBtn?.addEventListener('click', () => { saveCurrentView(); });
loadViewBtn?.addEventListener('click', () => { loadSelectedView(); });
deleteViewBtn?.addEventListener('click', () => { deleteSelectedView(); });

// Populate dropdown on load
refreshSavedViewsList();
