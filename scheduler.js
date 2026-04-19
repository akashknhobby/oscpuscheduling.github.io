"use strict";

// ============================================================
// STATE
// ============================================================

const state = {
  processes: [],
  pidCounter: 1,
  selectedAlgo: "FCFS",
  mlqQueues: [], // [{ algo: 'RR'|'FCFS'|'SJF'|'PRIORITY', quantum: 2 }, ...]
  mlfqLevels: [], // [{ quantum: 2 }, ...]  (all levels use RR except last which uses FCFS)
};

const PROCESS_COLORS = [
  "#c05a0a",
  "#1a7070",
  "#5a2a90",
  "#1a6e2a",
  "#8b1a1a",
  "#3a7020",
  "#7a6010",
  "#1a4a8b",
  "#7a1a6a",
  "#0a6e50",
];

const ALGO_INFO = {
  FCFS: {
    name: "FCFS",
    desc: "First Come First Served. Processes execute in arrival order. Simple but can cause the convoy effect — long jobs block shorter ones.",
    type: "NON-PREEMPTIVE",
    complexity: "O(n)",
  },
  SJF: {
    name: "SJF",
    desc: "Shortest Job First. Picks the process with the smallest burst time. Minimizes average waiting time but can starve long processes.",
    type: "NON-PREEMPTIVE / PREEMPTIVE",
    complexity: "O(n log n)",
  },
  SRTF: {
    name: "SRTF",
    desc: "Shortest Remaining Time First. Preemptive SJF variant. Always runs the process with the least remaining burst time. Optimal avg wait.",
    type: "PREEMPTIVE",
    complexity: "O(n log n)",
  },
  RR: {
    name: "ROUND ROBIN",
    desc: "Each process gets a fixed time quantum in cyclic order. Fair and responsive. Performance depends on quantum size.",
    type: "PREEMPTIVE",
    complexity: "O(n)",
  },
  PRIORITY: {
    name: "PRIORITY",
    desc: "Scheduled by priority number (lower = higher priority). Can be preemptive or not. Risk of starvation for low-priority processes.",
    type: "NON-PREEMPTIVE / PREEMPTIVE",
    complexity: "O(n log n)",
  },
  MLQ: {
    name: "MULTILEVEL QUEUE",
    desc: "Multiple fixed-priority queues each with its own algorithm. Processes are permanently assigned to a queue. Higher queues always preempt lower ones.",
    type: "PREEMPTIVE (BETWEEN QUEUES)",
    complexity: "O(n log n)",
  },
  MLFQ: {
    name: "MULTILEVEL FEEDBACK",
    desc: "Processes move between queues based on CPU usage. New arrivals start at the top. Using a full quantum causes demotion. Aging prevents starvation. Used in real OSes.",
    type: "PREEMPTIVE",
    complexity: "O(n log n)",
  },
};

// ============================================================
// CLOCK
// ============================================================

function startClock() {
  const tick = () => {
    const n = new Date();
    document.getElementById("sim-clock").textContent =
      `${pad(n.getHours())}:${pad(n.getMinutes())}:${pad(n.getSeconds())}`;
  };
  tick();
  setInterval(tick, 1000);
}

function pad(n) {
  return String(n).padStart(2, "0");
}

// ============================================================
// ALGORITHM SELECTOR
// ============================================================

document.querySelectorAll(".algo-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    document
      .querySelectorAll(".algo-btn")
      .forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    state.selectedAlgo = btn.dataset.algo;
    updateAlgoUI();
    log(`ALGORITHM SELECTED: ${state.selectedAlgo}`, "info");
  });
});

function updateAlgoUI() {
  const algo = state.selectedAlgo;
  const info = ALGO_INFO[algo];

  document.getElementById("info-name").textContent = info.name;
  document.getElementById("info-desc").textContent = info.desc;
  document.getElementById("info-type").textContent = info.type;
  document.getElementById("info-complexity").textContent = info.complexity;
  document.getElementById("header-algo").textContent = `ALGORITHM: ${algo}`;

  // Standard options
  const optSec = document.getElementById("options-section");
  const quantumRow = document.getElementById("quantum-row");
  const preemptRow = document.getElementById("preempt-row");
  const mlqCfg = document.getElementById("mlq-config");
  const mlfqCfg = document.getElementById("mlfq-config");
  const priFld = document.getElementById("priority-field");
  const qFld = document.getElementById("queue-field");
  const thPri = document.getElementById("th-priority");
  const thQ = document.getElementById("th-queue");

  // Hide all optional panels first
  optSec.style.display = "none";
  quantumRow.style.display = "none";
  preemptRow.style.display = "none";
  mlqCfg.style.display = "none";
  mlfqCfg.style.display = "none";
  priFld.style.display = "none";
  qFld.style.display = "none";
  thPri.style.display = "none";
  thQ.style.display = "none";

  if (algo === "RR") {
    optSec.style.display = "";
    quantumRow.style.display = "flex";
  }
  if (algo === "SJF" || algo === "PRIORITY") {
    optSec.style.display = "";
    preemptRow.style.display = "flex";
  }
  if (algo === "PRIORITY") {
    priFld.style.display = "flex";
    thPri.style.display = "";
  }
  if (algo === "MLQ") {
    mlqCfg.style.display = "";
    qFld.style.display = "flex";
    thQ.style.display = "";
    if (state.mlqQueues.length === 0) initMlqQueues();
    renderMlqConfig();
  }
  if (algo === "MLFQ") {
    mlfqCfg.style.display = "";
    if (state.mlfqLevels.length === 0) initMlfqLevels();
    renderMlfqConfig();
  }

  renderProcessTable();
}

document
  .getElementById("preemptive-toggle")
  .addEventListener("change", function () {
    document.getElementById("toggle-label").textContent = this.checked
      ? "ON"
      : "OFF";
  });

// ============================================================
// MLQ CONFIG
// ============================================================

function initMlqQueues() {
  state.mlqQueues = [
    { algo: "RR", quantum: 2 },
    { algo: "FCFS", quantum: 2 },
  ];
}

function addMlqQueue() {
  state.mlqQueues.push({ algo: "FCFS", quantum: 2 });
  renderMlqConfig();
}

function removeMlqQueue(i) {
  if (state.mlqQueues.length <= 1) return;
  state.mlqQueues.splice(i, 1);
  renderMlqConfig();
}

function renderMlqConfig() {
  const list = document.getElementById("mlq-queue-list");
  list.innerHTML = state.mlqQueues
    .map(
      (q, i) => `
    <div class="queue-config-row">
      <span class="q-label">Q${i}</span>
      <select onchange="state.mlqQueues[${i}].algo = this.value; renderMlqConfig()">
        ${["FCFS", "RR", "SJF", "PRIORITY"]
          .map(
            (a) =>
              `<option value="${a}" ${q.algo === a ? "selected" : ""}>${a}</option>`,
          )
          .join("")}
      </select>
      ${
        q.algo === "RR"
          ? `
        <div class="q-quantum-wrap">
          <span class="q-quantum-label">Q=</span>
          <button class="num-btn" onclick="mlqAdjQ(${i},-1)">−</button>
          <input type="number" value="${q.quantum}" min="1" max="20"
            onchange="state.mlqQueues[${i}].quantum = Math.max(1,parseInt(this.value)||1)"
            style="width:36px;height:24px;font-size:11px" />
          <button class="num-btn" onclick="mlqAdjQ(${i},1)">+</button>
        </div>`
          : ""
      }
      <button class="btn-remove-queue" onclick="removeMlqQueue(${i})">✕</button>
    </div>
  `,
    )
    .join("");
}

function mlqAdjQ(i, d) {
  state.mlqQueues[i].quantum = Math.max(1, state.mlqQueues[i].quantum + d);
  renderMlqConfig();
}

// ============================================================
// MLFQ CONFIG
// ============================================================

function initMlfqLevels() {
  state.mlfqLevels = [{ quantum: 2 }, { quantum: 4 }, { quantum: 8 }];
}

function addMlfqLevel() {
  const last = state.mlfqLevels[state.mlfqLevels.length - 1];
  state.mlfqLevels.push({ quantum: last ? last.quantum * 2 : 4 });
  renderMlfqConfig();
}

function removeMlfqLevel(i) {
  if (state.mlfqLevels.length <= 1) return;
  state.mlfqLevels.splice(i, 1);
  renderMlfqConfig();
}

function renderMlfqConfig() {
  const list = document.getElementById("mlfq-level-list");
  const n = state.mlfqLevels.length;
  list.innerHTML = state.mlfqLevels
    .map((lv, i) => {
      const isLast = i === n - 1;
      return `
    <div class="queue-config-row">
      <span class="q-label">L${i}</span>
      <span style="font-family:var(--font-mono);font-size:9px;color:var(--text-muted);flex:1;letter-spacing:1px">
        ${isLast ? "FCFS (bottom)" : `RR · Q=${lv.quantum}`}
      </span>
      ${
        !isLast
          ? `
        <div class="q-quantum-wrap">
          <span class="q-quantum-label">Q=</span>
          <button class="num-btn" onclick="mlfqAdjQ(${i},-1)">−</button>
          <input type="number" value="${lv.quantum}" min="1" max="64"
            onchange="state.mlfqLevels[${i}].quantum = Math.max(1,parseInt(this.value)||1)"
            style="width:36px;height:24px;font-size:11px" />
          <button class="num-btn" onclick="mlfqAdjQ(${i},1)">+</button>
        </div>`
          : ""
      }
      <button class="btn-remove-queue" onclick="removeMlfqLevel(${i})">✕</button>
    </div>`;
    })
    .join("");
}

function mlfqAdjQ(i, d) {
  state.mlfqLevels[i].quantum = Math.max(1, state.mlfqLevels[i].quantum + d);
  renderMlfqConfig();
}

function adjustAging(d) {
  const inp = document.getElementById("aging-threshold");
  inp.value = Math.max(0, parseInt(inp.value) + d);
}

// ============================================================
// PROCESS MANAGEMENT
// ============================================================

function addProcess() {
  const arrival = parseInt(document.getElementById("inp-arrival").value) || 0;
  const burst = parseInt(document.getElementById("inp-burst").value);
  const priority = parseInt(document.getElementById("inp-priority").value) || 1;
  const queueIdx = parseInt(document.getElementById("inp-queue").value) || 0;

  if (!burst || burst < 1) {
    log("ERROR: BURST TIME MUST BE >= 1", "error");
    return;
  }

  const pid = `P${state.pidCounter++}`;
  const colorIdx = state.processes.length % PROCESS_COLORS.length;

  state.processes.push({ pid, arrival, burst, priority, queueIdx, colorIdx });

  document.getElementById("next-pid").textContent = `P${state.pidCounter}`;
  document.getElementById("inp-burst").value = "";

  renderProcessTable();
  updateColorLegend();
  log(`PROCESS ADDED: ${pid} | ARR=${arrival} BRST=${burst}`, "success");
}

function removeProcess(pid) {
  state.processes = state.processes.filter((p) => p.pid !== pid);
  renderProcessTable();
  updateColorLegend();
  log(`PROCESS REMOVED: ${pid}`, "warn");
}

function clearAll() {
  state.processes = [];
  state.pidCounter = 1;
  document.getElementById("next-pid").textContent = "P1";
  renderProcessTable();
  updateColorLegend();
  clearResults();
  log("ALL PROCESSES CLEARED", "warn");
}

function renderProcessTable() {
  const tbody = document.getElementById("process-tbody");
  const showPri = state.selectedAlgo === "PRIORITY";
  const showQ = state.selectedAlgo === "MLQ";
  const cols = 3 + (showPri ? 1 : 0) + (showQ ? 1 : 0) + 1;

  if (state.processes.length === 0) {
    tbody.innerHTML = `<tr class="empty-row"><td colspan="${cols}">// NO PROCESSES ADDED</td></tr>`;
    return;
  }

  tbody.innerHTML = state.processes
    .map(
      (p) => `
    <tr>
      <td style="color:${PROCESS_COLORS[p.colorIdx]};font-weight:bold">${p.pid}</td>
      <td>${p.arrival}</td>
      <td>${p.burst}</td>
      ${showPri ? `<td>${p.priority}</td>` : ""}
      ${showQ ? `<td>${p.queueIdx}</td>` : ""}
      <td><button class="btn-remove" onclick="removeProcess('${p.pid}')">✕</button></td>
    </tr>
  `,
    )
    .join("");
}

function updateColorLegend() {
  const legend = document.getElementById("color-legend");
  if (state.processes.length === 0) {
    legend.innerHTML = '<div class="legend-placeholder">// NO PROCESSES</div>';
    return;
  }
  legend.innerHTML = state.processes
    .map(
      (p) => `
    <div class="legend-item">
      <div class="legend-swatch" style="background:${PROCESS_COLORS[p.colorIdx]}"></div>
      <span>${p.pid} — ARR:${p.arrival} BRST:${p.burst}</span>
    </div>
  `,
    )
    .join("");
}

// ============================================================
// QUANTUM ADJUST
// ============================================================

function adjustQuantum(d) {
  const inp = document.getElementById("time-quantum");
  inp.value = Math.max(1, parseInt(inp.value) + d);
}

// ============================================================
// CORE SCHEDULING ALGORITHMS
// ============================================================

function scheduleFCFS(procs) {
  const queue = [...procs].sort((a, b) => a.arrival - b.arrival);
  const segments = [],
    stats = {};
  let time = 0;
  for (const p of queue) {
    if (time < p.arrival) {
      segments.push({ pid: "IDLE", start: time, end: p.arrival, colorIdx: -1 });
      time = p.arrival;
    }
    stats[p.pid] = {
      arrival: p.arrival,
      burst: p.burst,
      start: time,
      end: time + p.burst,
    };
    segments.push({
      pid: p.pid,
      start: time,
      end: time + p.burst,
      colorIdx: p.colorIdx,
    });
    time += p.burst;
  }
  return { segments, stats };
}

function scheduleSJF(procs, preemptive) {
  if (preemptive) return scheduleSRTF(procs);
  const queue = [...procs].sort((a, b) => a.arrival - b.arrival);
  const segments = [],
    stats = {};
  let time = 0;
  const done = new Set();
  while (done.size < procs.length) {
    const ready = queue
      .filter((p) => p.arrival <= time && !done.has(p.pid))
      .sort((a, b) => a.burst - b.burst || a.arrival - b.arrival);
    if (!ready.length) {
      const next = queue
        .filter((p) => !done.has(p.pid))
        .sort((a, b) => a.arrival - b.arrival)[0];
      segments.push({
        pid: "IDLE",
        start: time,
        end: next.arrival,
        colorIdx: -1,
      });
      time = next.arrival;
      continue;
    }
    const p = ready[0];
    stats[p.pid] = {
      arrival: p.arrival,
      burst: p.burst,
      start: time,
      end: time + p.burst,
    };
    segments.push({
      pid: p.pid,
      start: time,
      end: time + p.burst,
      colorIdx: p.colorIdx,
    });
    time += p.burst;
    done.add(p.pid);
  }
  return { segments, stats };
}

function scheduleSRTF(procs) {
  const queue = procs.map((p) => ({ ...p, remaining: p.burst, firstRun: -1 }));
  const segments = [],
    stats = {};
  let time = 0;
  const maxTime =
    procs.reduce((s, p) => s + p.burst, 0) +
    procs.reduce((m, p) => Math.max(m, p.arrival), 0) +
    1;
  while (queue.some((p) => p.remaining > 0)) {
    const ready = queue
      .filter((p) => p.arrival <= time && p.remaining > 0)
      .sort((a, b) => a.remaining - b.remaining || a.arrival - b.arrival);
    if (!ready.length) {
      const next = queue
        .filter((p) => p.remaining > 0)
        .sort((a, b) => a.arrival - b.arrival)[0];
      segments.push({
        pid: "IDLE",
        start: time,
        end: next.arrival,
        colorIdx: -1,
      });
      time = next.arrival;
      continue;
    }
    const p = ready[0];
    if (p.firstRun === -1) p.firstRun = time;
    const last = segments[segments.length - 1];
    if (last && last.pid === p.pid) {
      last.end = time + 1;
    } else {
      segments.push({
        pid: p.pid,
        start: time,
        end: time + 1,
        colorIdx: p.colorIdx,
      });
    }
    p.remaining--;
    time++;
    if (p.remaining === 0)
      stats[p.pid] = {
        arrival: p.arrival,
        burst: p.burst,
        start: p.firstRun,
        end: time,
      };
    if (time > maxTime) break;
  }
  return { segments, stats };
}

function scheduleRR(procs, quantum) {
  const queue = procs
    .map((p) => ({ ...p, remaining: p.burst, firstRun: -1 }))
    .sort((a, b) => a.arrival - b.arrival);
  const segments = [],
    stats = {};
  const readyQueue = [];
  let time = 0,
    idx = 0;
  const enqueue = () => {
    while (idx < queue.length && queue[idx].arrival <= time)
      readyQueue.push(queue[idx++]);
  };
  enqueue();
  while (readyQueue.length || idx < queue.length) {
    if (!readyQueue.length) {
      segments.push({
        pid: "IDLE",
        start: time,
        end: queue[idx].arrival,
        colorIdx: -1,
      });
      time = queue[idx].arrival;
      enqueue();
      continue;
    }
    const p = readyQueue.shift();
    if (p.firstRun === -1) p.firstRun = time;
    const run = Math.min(quantum, p.remaining);
    const last = segments[segments.length - 1];
    if (last && last.pid === p.pid) {
      last.end = time + run;
    } else {
      segments.push({
        pid: p.pid,
        start: time,
        end: time + run,
        colorIdx: p.colorIdx,
      });
    }
    time += run;
    p.remaining -= run;
    enqueue();
    if (p.remaining > 0) {
      readyQueue.push(p);
    } else {
      stats[p.pid] = {
        arrival: p.arrival,
        burst: p.burst,
        start: p.firstRun,
        end: time,
      };
    }
  }
  return { segments, stats };
}

function schedulePriority(procs, preemptive) {
  const queue = procs.map((p) => ({ ...p, remaining: p.burst, firstRun: -1 }));
  const segments = [],
    stats = {};
  let time = 0;
  const maxTime =
    procs.reduce((s, p) => s + p.burst, 0) +
    procs.reduce((m, p) => Math.max(m, p.arrival), 0) +
    1;
  if (preemptive) {
    while (queue.some((p) => p.remaining > 0)) {
      const ready = queue
        .filter((p) => p.arrival <= time && p.remaining > 0)
        .sort((a, b) => a.priority - b.priority || a.arrival - b.arrival);
      if (!ready.length) {
        const next = queue
          .filter((p) => p.remaining > 0)
          .sort((a, b) => a.arrival - b.arrival)[0];
        segments.push({
          pid: "IDLE",
          start: time,
          end: next.arrival,
          colorIdx: -1,
        });
        time = next.arrival;
        continue;
      }
      const p = ready[0];
      if (p.firstRun === -1) p.firstRun = time;
      const last = segments[segments.length - 1];
      if (last && last.pid === p.pid) {
        last.end = time + 1;
      } else {
        segments.push({
          pid: p.pid,
          start: time,
          end: time + 1,
          colorIdx: p.colorIdx,
        });
      }
      p.remaining--;
      time++;
      if (p.remaining === 0)
        stats[p.pid] = {
          arrival: p.arrival,
          burst: p.burst,
          start: p.firstRun,
          end: time,
        };
      if (time > maxTime) break;
    }
  } else {
    const done = new Set();
    while (done.size < procs.length) {
      const ready = queue
        .filter((p) => p.arrival <= time && !done.has(p.pid))
        .sort((a, b) => a.priority - b.priority || a.arrival - b.arrival);
      if (!ready.length) {
        const next = queue
          .filter((p) => !done.has(p.pid))
          .sort((a, b) => a.arrival - b.arrival)[0];
        segments.push({
          pid: "IDLE",
          start: time,
          end: next.arrival,
          colorIdx: -1,
        });
        time = next.arrival;
        continue;
      }
      const p = ready[0];
      stats[p.pid] = {
        arrival: p.arrival,
        burst: p.burst,
        start: time,
        end: time + p.burst,
      };
      segments.push({
        pid: p.pid,
        start: time,
        end: time + p.burst,
        colorIdx: p.colorIdx,
      });
      time += p.burst;
      done.add(p.pid);
    }
  }
  return { segments, stats };
}

// ============================================================
// MULTILEVEL QUEUE (MLQ)
// ============================================================
// Processes are statically assigned to a queue.
// Queues are strictly prioritised — higher queue (lower index) runs first.
// Within each queue, the configured algorithm runs.
// A higher-priority queue arrival preempts the current process.

function scheduleMLQ(procs, queues) {
  if (!queues.length) {
    log("ERROR: DEFINE AT LEAST ONE QUEUE", "error");
    return null;
  }

  // Assign processes to their queue buckets; default to last queue if out of range
  const buckets = queues.map(() => []);
  for (const p of procs) {
    const qi = Math.min(p.queueIdx, queues.length - 1);
    buckets[qi].push({ ...p, remaining: p.burst, firstRun: -1 });
  }

  const segments = []; // { pid, start, end, colorIdx, queueIdx }
  const stats = {};
  const maxTime =
    procs.reduce((s, p) => s + p.burst, 0) +
    procs.reduce((m, p) => Math.max(m, p.arrival), 0) +
    2;
  let time = 0;

  // Per-queue RR state (circular ready queue)
  const rrQueues = queues.map(() => []);
  const rrEnqueued = new Set();

  function enqueueArrivals(t) {
    for (let qi = 0; qi < buckets.length; qi++) {
      for (const p of buckets[qi]) {
        if (p.arrival <= t && p.remaining > 0 && !rrEnqueued.has(p.pid)) {
          rrQueues[qi].push(p);
          rrEnqueued.add(p.pid);
        }
      }
    }
  }

  function highestReadyQueue(t) {
    for (let qi = 0; qi < queues.length; qi++) {
      if (rrQueues[qi].length > 0) return qi;
      // also check future arrivals in this bucket to decide IDLE vs skip
    }
    return -1;
  }

  function anyRemaining() {
    return procs.some((p) => {
      const bp = [...buckets.flat()].find((b) => b.pid === p.pid);
      return bp && bp.remaining > 0;
    });
  }

  enqueueArrivals(0);

  while (time < maxTime) {
    enqueueArrivals(time);
    const qi = highestReadyQueue(time);

    if (qi === -1) {
      // Find next arrival
      const all = buckets
        .flat()
        .filter((p) => p.remaining > 0 && p.arrival > time);
      if (!all.length) break;
      const next = all.sort((a, b) => a.arrival - b.arrival)[0];
      segments.push({
        pid: "IDLE",
        start: time,
        end: next.arrival,
        colorIdx: -1,
        queueIdx: -1,
      });
      time = next.arrival;
      continue;
    }

    const q = queues[qi];
    const p = rrQueues[qi][0];
    const quantum = q.algo === "RR" ? q.quantum : Infinity;

    // How long can we run before a higher-priority process arrives?
    let runUntil = time + (q.algo === "RR" ? q.quantum : p.remaining);
    runUntil = Math.min(runUntil, time + p.remaining);

    // Check if higher-priority queue gets a new arrival before runUntil
    for (let hq = 0; hq < qi; hq++) {
      for (const hp of buckets[hq]) {
        if (
          hp.remaining > 0 &&
          hp.arrival > time &&
          hp.arrival < runUntil &&
          !rrEnqueued.has(hp.pid)
        ) {
          runUntil = hp.arrival;
        }
      }
    }

    const run = runUntil - time;
    if (run <= 0) {
      time++;
      continue;
    }

    if (p.firstRun === -1) p.firstRun = time;

    const last = segments[segments.length - 1];
    if (last && last.pid === p.pid && last.queueIdx === qi) {
      last.end = time + run;
    } else {
      segments.push({
        pid: p.pid,
        start: time,
        end: time + run,
        colorIdx: p.colorIdx,
        queueIdx: qi,
      });
    }

    p.remaining -= run;
    time = runUntil;
    enqueueArrivals(time);

    if (p.remaining <= 0) {
      stats[p.pid] = {
        arrival: p.arrival,
        burst: p.burst,
        start: p.firstRun,
        end: time,
      };
      rrQueues[qi].shift();
    } else if (q.algo === "RR") {
      // Move to end of queue
      rrQueues[qi].shift();
      rrQueues[qi].push(p);
    }
    // FCFS/SJF/PRIORITY non-preemptive within queue: keep at front until done
  }

  return { segments, stats };
}

// ============================================================
// MULTILEVEL FEEDBACK QUEUE (MLFQ)
// ============================================================
// All queues use RR except the bottom (last) which uses FCFS.
// New processes enter at level 0.
// Using a full quantum → demoted to next level.
// Completing before quantum → stay at same level (I/O-bound behavior).
// Aging: if a process waits > threshold → promoted one level.

function scheduleMLFQ(procs, levels, agingThreshold) {
  if (!levels.length) {
    log("ERROR: DEFINE AT LEAST ONE LEVEL", "error");
    return null;
  }

  const nLevels = levels.length;
  const maxTime =
    procs.reduce((s, p) => s + p.burst, 0) +
    procs.reduce((m, p) => Math.max(m, p.arrival), 0) +
    2;

  // Per-process tracking
  const procMap = {};
  for (const p of procs) {
    procMap[p.pid] = {
      ...p,
      remaining: p.burst,
      level: 0,
      firstRun: -1,
      lastQueued: p.arrival,
      quantumUsed: 0,
    };
  }

  const queues = Array.from({ length: nLevels }, () => []); // queues[level] = [pid, ...]
  const inQueue = new Set();
  const segments = [];
  const stats = {};
  let time = 0;

  function enqueueArrivals(t) {
    for (const p of procs) {
      const pp = procMap[p.pid];
      if (pp.arrival <= t && pp.remaining > 0 && !inQueue.has(p.pid)) {
        queues[0].push(p.pid);
        inQueue.add(p.pid);
        pp.level = 0;
        pp.lastQueued = t;
      }
    }
  }

  function applyAging(t) {
    if (agingThreshold <= 0) return;
    for (let lv = 1; lv < nLevels; lv++) {
      for (let i = 0; i < queues[lv].length; i++) {
        const pid = queues[lv][i];
        const pp = procMap[pid];
        if (t - pp.lastQueued >= agingThreshold) {
          // Promote
          queues[lv].splice(i, 1);
          i--;
          const newLv = lv - 1;
          queues[newLv].unshift(pid);
          pp.level = newLv;
          pp.lastQueued = t;
          log(`AGING: ${pid} PROMOTED L${lv}→L${newLv}`, "info");
        }
      }
    }
  }

  enqueueArrivals(0);

  while (time < maxTime) {
    enqueueArrivals(time);
    applyAging(time);

    // Find highest non-empty queue
    let lv = -1;
    for (let l = 0; l < nLevels; l++) {
      if (queues[l].length) {
        lv = l;
        break;
      }
    }

    if (lv === -1) {
      // Check future arrivals
      const future = procs.filter(
        (p) => procMap[p.pid].remaining > 0 && procMap[p.pid].arrival > time,
      );
      if (!future.length) break;
      const next = future.sort((a, b) => a.arrival - b.arrival)[0];
      segments.push({
        pid: "IDLE",
        start: time,
        end: next.arrival,
        colorIdx: -1,
        queueIdx: -1,
      });
      time = next.arrival;
      continue;
    }

    const pid = queues[lv][0];
    const pp = procMap[pid];
    const isBottom = lv === nLevels - 1;
    const quantum = isBottom ? Infinity : levels[lv].quantum;
    const run = Math.min(quantum, pp.remaining);

    // Check if higher-priority process arrives during this run
    let preemptAt = time + run;
    for (const p2 of procs) {
      const pp2 = procMap[p2.pid];
      if (
        pp2.remaining > 0 &&
        !inQueue.has(p2.pid) &&
        pp2.arrival > time &&
        pp2.arrival < preemptAt
      ) {
        preemptAt = pp2.arrival;
      }
    }
    const actualRun = preemptAt - time;

    if (pp.firstRun === -1) pp.firstRun = time;

    const last = segments[segments.length - 1];
    if (last && last.pid === pid && last.queueIdx === lv) {
      last.end = time + actualRun;
    } else {
      segments.push({
        pid,
        start: time,
        end: time + actualRun,
        colorIdx: pp.colorIdx,
        queueIdx: lv,
      });
    }

    pp.remaining -= actualRun;
    pp.quantumUsed += actualRun;
    time = preemptAt;
    enqueueArrivals(time);
    applyAging(time);

    if (pp.remaining <= 0) {
      stats[pid] = {
        arrival: pp.arrival,
        burst: pp.burst,
        start: pp.firstRun,
        end: time,
      };
      queues[lv].shift();
      inQueue.delete(pid);
    } else if (actualRun < run) {
      // Preempted by new arrival — re-enqueue, check if higher queue has arrived
      queues[lv].shift();
      queues[0].push(pid); // new arrival will be at head of 0; put preempted at end of 0 too
      pp.level = 0;
      pp.lastQueued = time;
      pp.quantumUsed = 0;
    } else {
      // Used full quantum → demote (unless already bottom)
      queues[lv].shift();
      inQueue.delete(pid);
      const newLv = Math.min(lv + 1, nLevels - 1);
      queues[newLv].push(pid);
      inQueue.add(pid);
      pp.level = newLv;
      pp.lastQueued = time;
      pp.quantumUsed = 0;
    }
  }

  return { segments, stats };
}

// ============================================================
// RUN SIMULATION
// ============================================================

function runSimulation() {
  if (state.processes.length === 0) {
    log("ERROR: NO PROCESSES. ADD PROCESSES FIRST.", "error");
    return;
  }

  const algo = state.selectedAlgo;
  const quantum = parseInt(document.getElementById("time-quantum").value) || 2;
  const preemptive = document.getElementById("preemptive-toggle").checked;
  const aging = parseInt(document.getElementById("aging-threshold").value) || 0;

  log(`EXECUTING: ${algo}`, "info");

  let result;
  switch (algo) {
    case "FCFS":
      result = scheduleFCFS(state.processes);
      break;
    case "SJF":
      result = scheduleSJF(state.processes, preemptive);
      break;
    case "SRTF":
      result = scheduleSRTF(state.processes);
      break;
    case "RR":
      result = scheduleRR(state.processes, quantum);
      break;
    case "PRIORITY":
      result = schedulePriority(state.processes, preemptive);
      break;
    case "MLQ":
      result = scheduleMLQ(state.processes, state.mlqQueues);
      break;
    case "MLFQ":
      result = scheduleMLFQ(state.processes, state.mlfqLevels, aging);
      break;
  }

  if (!result) return;

  const { segments, stats } = result;

  const metrics = state.processes
    .map((p) => {
      const s = stats[p.pid];
      if (!s) return null;
      const turnaround = s.end - p.arrival;
      const waiting = turnaround - p.burst;
      const response = s.start - p.arrival;
      return {
        pid: p.pid,
        arrival: p.arrival,
        burst: p.burst,
        completion: s.end,
        turnaround,
        waiting,
        response,
        colorIdx: p.colorIdx,
      };
    })
    .filter(Boolean);

  const n = metrics.length;
  const totalTime = Math.max(...segments.map((s) => s.end));
  const idleTime = segments
    .filter((s) => s.pid === "IDLE")
    .reduce((sum, s) => sum + s.end - s.start, 0);
  const cpuUtil = (((totalTime - idleTime) / totalTime) * 100).toFixed(1);
  const throughput = (n / totalTime).toFixed(3);
  const avgWait = (metrics.reduce((s, m) => s + m.waiting, 0) / n).toFixed(2);
  const avgTT = (metrics.reduce((s, m) => s + m.turnaround, 0) / n).toFixed(2);
  const avgRT = (metrics.reduce((s, m) => s + m.response, 0) / n).toFixed(2);

  const isMultiLevel = algo === "MLQ" || algo === "MLFQ";
  renderGantt(segments, totalTime, isMultiLevel, algo);
  renderStats(cpuUtil, throughput, avgWait, avgTT, avgRT);
  renderResults(metrics);

  document.getElementById("status-badge").textContent = "COMPLETE";
  log(
    `DONE — ${n} processes | total time: ${totalTime} | CPU: ${cpuUtil}%`,
    "success",
  );
  log(
    `AVG wait: ${avgWait} | AVG turnaround: ${avgTT} | AVG response: ${avgRT}`,
    "success",
  );
}

// ============================================================
// RENDER GANTT
// ============================================================

function renderGantt(segments, totalTime, isMultiLevel, algo) {
  const container = document.getElementById("gantt-container");
  const SCALE = Math.max(18, Math.min(50, Math.floor(580 / totalTime)));

  if (isMultiLevel) {
    // Group segments by queueIdx to show per-queue rows
    const queueCount =
      Math.max(
        ...segments.filter((s) => s.queueIdx >= 0).map((s) => s.queueIdx),
      ) + 1;
    const qLabel = algo === "MLFQ" ? "LEVEL" : "QUEUE";

    // Build per-row merged segments
    const rows = [];
    for (let qi = 0; qi <= queueCount; qi++) {
      const rowSegs = segments.filter(
        (s) =>
          s.queueIdx === qi ||
          (qi === 0 && s.queueIdx === -1 && s.pid === "IDLE"),
      );
      if (!rowSegs.length) continue;
      // merge adjacent same-pid
      const merged = [];
      for (const seg of rowSegs) {
        const last = merged[merged.length - 1];
        if (last && last.pid === seg.pid) {
          last.end = seg.end;
        } else {
          merged.push({ ...seg });
        }
      }
      rows.push({ qi, merged });
    }

    // Unified timeline using all segments
    const allMerged = [];
    for (const seg of segments) {
      const last = allMerged[allMerged.length - 1];
      if (last && last.pid === seg.pid && last.queueIdx === seg.queueIdx) {
        last.end = seg.end;
      } else {
        allMerged.push({ ...seg });
      }
    }

    // Actually: show ONE CPU row, but with queue-level row indicators below
    const cpuMerged = [];
    for (const seg of segments) {
      const last = cpuMerged[cpuMerged.length - 1];
      if (last && last.pid === seg.pid) {
        last.end = seg.end;
      } else {
        cpuMerged.push({ ...seg });
      }
    }

    const cpuRowHtml = cpuMerged.map((seg) => ganttBlock(seg, SCALE)).join("");

    // Queue indicator rows (small, showing which level was active)
    const qRowHtml = Array.from({ length: queueCount }, (_, qi) => {
      const qSegs = segments.filter((s) => s.queueIdx === qi);
      if (!qSegs.length) return "";
      const qMerged = [];
      for (const seg of qSegs) {
        const last = qMerged[qMerged.length - 1];
        if (last && last.pid === seg.pid) {
          last.end = seg.end;
        } else {
          qMerged.push({ ...seg });
        }
      }
      // Build full timeline including gaps as empty
      const rowBlocks = buildFullTimeline(qMerged, totalTime, SCALE, true);
      return `
        <div style="margin-bottom:2px">
          <div class="gantt-queue-label">${qLabel} ${qi}</div>
          <div class="gantt-row">
            <div class="gantt-pid-label" style="font-size:8px;color:var(--text-dim)">${qLabel[0]}${qi}</div>
            <div class="gantt-blocks">${rowBlocks}</div>
          </div>
        </div>`;
    }).join("");

    const ticks = buildTicks(totalTime, SCALE);

    container.innerHTML = `
      <div class="gantt-chart">
        <div class="gantt-row">
          <div class="gantt-pid-label">CPU</div>
          <div class="gantt-blocks">${cpuRowHtml}</div>
        </div>
        <div class="gantt-timeline" style="width:${totalTime * SCALE}px">${ticks}</div>
        <div style="margin-top:8px;border-top:1px solid var(--border-subtle);padding-top:8px">
          <div class="viz-label" style="margin-bottom:6px">${qLabel} BREAKDOWN</div>
          ${qRowHtml}
        </div>
      </div>`;
  } else {
    // Single CPU row
    const merged = [];
    for (const seg of segments) {
      const last = merged[merged.length - 1];
      if (last && last.pid === seg.pid) {
        last.end = seg.end;
      } else {
        merged.push({ ...seg });
      }
    }
    const blocksHtml = merged.map((seg) => ganttBlock(seg, SCALE)).join("");
    const ticks = buildTicks(totalTime, SCALE);
    container.innerHTML = `
      <div class="gantt-chart">
        <div class="gantt-row">
          <div class="gantt-pid-label">CPU</div>
          <div class="gantt-blocks">${blocksHtml}</div>
        </div>
        <div class="gantt-timeline" style="width:${totalTime * SCALE}px">${ticks}</div>
      </div>`;
  }
}

function buildFullTimeline(segs, totalTime, SCALE, mini) {
  // Fill gaps with empty blocks so the row aligns with the CPU timeline
  const blocks = [];
  let cursor = 0;
  for (const seg of segs) {
    if (seg.start > cursor) {
      blocks.push(
        `<div class="gantt-block idle" style="width:${(seg.start - cursor) * SCALE}px;opacity:0.3"></div>`,
      );
    }
    blocks.push(ganttBlock(seg, SCALE, mini));
    cursor = seg.end;
  }
  if (cursor < totalTime) {
    blocks.push(
      `<div class="gantt-block idle" style="width:${(totalTime - cursor) * SCALE}px;opacity:0.3"></div>`,
    );
  }
  return blocks.join("");
}

function ganttBlock(seg, SCALE, mini = false) {
  const w = (seg.end - seg.start) * SCALE;
  const isIdle = seg.pid === "IDLE";
  const bg = isIdle ? "" : `background:${PROCESS_COLORS[seg.colorIdx]};`;
  const clr = isIdle
    ? ""
    : `color:${getTextColor(PROCESS_COLORS[seg.colorIdx])};`;
  const lbl = w > (mini ? 18 : 22) ? seg.pid : "";
  const fs = mini ? "font-size:8px;" : "";
  const h = mini ? "height:18px;" : "";
  return `<div class="gantt-block${isIdle ? " idle" : ""}" style="width:${w}px;${bg}${clr}${fs}${h}" title="${seg.pid} [${seg.start}→${seg.end}]">${lbl}</div>`;
}

function buildTicks(totalTime, SCALE) {
  const ticks = [];
  const step = Math.max(1, Math.ceil(totalTime / 25));
  for (let t = 0; t <= totalTime; t += step) {
    ticks.push(
      `<span class="gantt-tick" style="left:${t * SCALE}px">${t}</span>`,
    );
  }
  if (totalTime % step !== 0) {
    ticks.push(
      `<span class="gantt-tick" style="left:${totalTime * SCALE}px">${totalTime}</span>`,
    );
  }
  return ticks.join("");
}

function getTextColor(hex) {
  const r = parseInt(hex.slice(1, 3), 16),
    g = parseInt(hex.slice(3, 5), 16),
    b = parseInt(hex.slice(5, 7), 16);
  return r * 0.299 + g * 0.587 + b * 0.114 > 128 ? "#1a0f00" : "#fff";
}

// ============================================================
// RENDER STATS & RESULTS
// ============================================================

function renderStats(cpu, tp, awt, att, art) {
  document.getElementById("stat-cpu").textContent = cpu + "%";
  document.getElementById("stat-throughput").textContent = tp;
  document.getElementById("stat-awt").textContent = awt;
  document.getElementById("stat-att").textContent = att;
  document.getElementById("stat-art").textContent = art;
}

function renderResults(metrics) {
  document.getElementById("results-tbody").innerHTML = metrics
    .map(
      (m, i) => `
    <tr style="animation-delay:${i * 0.04}s">
      <td class="pid-cell" style="color:${PROCESS_COLORS[m.colorIdx]}">${m.pid}</td>
      <td>${m.arrival}</td>
      <td>${m.burst}</td>
      <td>${m.completion}</td>
      <td>${m.turnaround}</td>
      <td>${m.waiting}</td>
      <td>${m.response}</td>
    </tr>`,
    )
    .join("");
}

function clearResults() {
  document.getElementById("gantt-container").innerHTML = `
    <div class="gantt-placeholder">
      <div class="placeholder-icon">▣</div>
      <div>AWAITING SIMULATION DATA</div>
      <div class="placeholder-sub">ADD PROCESSES AND EXECUTE TO BEGIN</div>
    </div>`;
  ["stat-cpu", "stat-throughput", "stat-awt", "stat-att", "stat-art"].forEach(
    (id) => {
      document.getElementById(id).textContent = "—";
    },
  );
  document.getElementById("results-tbody").innerHTML =
    `<tr class="empty-row"><td colspan="7">// RUN SIMULATION TO GENERATE REPORT</td></tr>`;
  document.getElementById("status-badge").textContent = "READY";
}

// ============================================================
// LOG
// ============================================================

function log(msg, type = "info") {
  const terminal = document.getElementById("log-terminal");
  const entry = document.createElement("div");
  entry.className = `log-entry log-${type}`;
  const now = new Date();
  entry.textContent = `[${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}] ${msg}`;
  terminal.appendChild(entry);
  terminal.scrollTop = terminal.scrollHeight;
  while (terminal.children.length > 60)
    terminal.removeChild(terminal.firstChild);
}

// ============================================================
// INIT
// ============================================================

window.addEventListener("DOMContentLoaded", () => {
  startClock();
  updateAlgoUI();
  log("SYSTEM INITIALIZED — ALL SUBSYSTEMS NOMINAL", "success");
  log("SELECT AN ALGORITHM AND ADD PROCESSES TO BEGIN", "info");
});
