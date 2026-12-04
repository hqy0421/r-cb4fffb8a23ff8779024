import type { Side } from '../model/section.js';
import { chartCurves, slopeSummary } from '../scene/horizon-chart.js';
import type { Curve } from '../scene/horizon-chart.js';
import { csv, quantity } from '../release/tables.js';
import type { Locate } from './analysis.js';
import type { SectionSource } from './inspection.js';
import { button, choose, download, guarded, input, labelled, message, node, panel,
  row, sideChoices, sideNames, table } from './widgets.js';

export function horizonChartView(get: SectionSource, locate: Locate): HTMLElement {
  const segment = choose([['', '西块与东块'], ...sideChoices]);
  const scale = choose([['depth', '深度'], ['elevation', '高程']]);
  const graph = node('canvas', '', 'horizon-curve');
  graph.setAttribute('role', 'img');
  graph.setAttribute('aria-label', '按实际里程绘制的独立层界曲线');
  const filters = node('div', '', 'report-actions');
  const chartStatus = message();
  const output = node('div');
  const legend = node('div', '', 'report-actions');
  const toggles = new Map<string, HTMLInputElement>();
  let current: Curve[] = [];
  let world: ReturnType<typeof axes> | undefined;

  function load(): void {
    const section = get();
    const old = new Map(toggles);
    toggles.clear();
    filters.replaceChildren(...section.horizons.map(line => {
      const toggle = input('', 'checkbox');
      toggle.checked = old.get(line.id)?.checked ?? true;
      toggle.addEventListener('change', draw);
      toggles.set(line.id, toggle);
      return labelled(line.label, toggle);
    }));
    draw();
  }

  function draw(): void {
    const ids = [...toggles].filter(([, value]) => value.checked).map(([key]) => key);
    const section = get();
    const use = segment.value ? segment.value as Side : undefined;
    current = chartCurves(section, ids, use);
    const chart = graph.getContext('2d');
    if (!chart) return;
    const highDpi = window.devicePixelRatio || 1;
    const width = Math.max(graph.clientWidth || 680, 320);
    const height = 280;
    graph.width = Math.round(width * highDpi);
    graph.height = Math.round(height * highDpi);
    chart.scale(highDpi, highDpi);
    chart.fillStyle = '#fcfcf9';
    chart.fillRect(0, 0, width, height);
    world = undefined;
    if (!current.length) {
      legend.replaceChildren(node('p', '至少选择一条层界。'));
      output.replaceChildren();
      return;
    }
    const vertical = scale.value === 'depth' ? 'z' : 'elevation';
    world = axes(current, vertical, width, height);
    drawAxes(chart, world, vertical, width, height);
    const tags = [];
    const rows = [];
    for (const curve of current) {
      drawCurve(chart, curve, world, vertical);
      const tag = node('span', curve.label + ' · ' + sideNames[curve.side], 'report-layer-label');
      tag.style.borderLeft = '.4rem solid ' + curve.color;
      tags.push(tag);
      const data = slopeSummary(section, curve);
      rows.push([curve.label, sideNames[curve.side], data.start, data.end, quantity(data.length),
        quantity(data.ascent), quantity(data.descent), quantity(data.maximumInclination),
        button('定位最大坡角的起点', () => locate(curve.side, data.maximumFrom, curve.id))]);
    }
    legend.replaceChildren(...tags);
    output.replaceChildren(table(['层界', '断块', '起始', '终止', '曲线长（m）', '累计升高', '累计降低',
      '最大绝对坡角处坡角（°）', '动作'], rows));
  }

  function save(): void {
    if (!current.length) throw new Error('选择一条层界后再导出。');
    download('horizon-chart.csv', csv(['层界', '断块', '里程', '深度', '高程'],
      current.flatMap(curve => curve.points.map(point => [curve.label, curve.side,
        point.station, point.z, point.elevation]))), 'text/csv;charset=utf-8');
  }
  graph.addEventListener('click', event => {
    if (!world || !current.length) return;
    const map = world;
    const rect = graph.getBoundingClientRect();
    const x = event.clientX - rect.left, y = event.clientY - rect.top;
    const key = scale.value === 'depth' ? 'z' : 'elevation';
    const nearby = current.flatMap(curve => curve.points.map(point => ({
      curve, point, distance: Math.hypot(map.x(point.station) - x, map.y(point[key]) - y),
    }))).sort((a,b) => a.distance - b.distance)[0];
    if (nearby.distance < 15) locate(nearby.curve.side, nearby.point.station, nearby.curve.id);
  });
  segment.addEventListener('change', draw);
  scale.addEventListener('change', draw);
  const observer = new ResizeObserver(entries => {
    if (entries[0]?.contentRect.width > 0) draw();
  });
  observer.observe(graph);
  load();
  return panel('单独查看层界走向', row(labelled('断块', segment), labelled('纵轴', scale),
    button('读取当前剖面', guarded(chartStatus, load)), button('下载曲线数据', guarded(chartStatus, save))),
  filters, graph, legend, output, chartStatus);
}

function axes(curves: Curve[], depth: 'z' | 'elevation', width: number, height: number) {
  const data = curves.flatMap(curve => curve.points);
  const left = Math.min(...data.map(point => point.station));
  const right = Math.max(...data.map(point => point.station));
  const low = Math.floor(Math.min(...data.map(point => point[depth])) / 10) * 10;
  const high = Math.max(low + 10, Math.ceil(Math.max(...data.map(point => point[depth])) / 10) * 10);
  return {
    left, right, low, high,
    x: (station: number) => 53 + (width - 80) * (station - left) / (right - left),
    y: (value: number) => 20 + (height - 57) * (depth === 'z' ? value - low : high - value) / (high - low),
  };
}

function drawAxes(chart: CanvasRenderingContext2D, world: ReturnType<typeof axes>, depth: 'z' | 'elevation', width: number, height: number) {
  chart.font = '12px system-ui';
  chart.strokeStyle = '#cad2c8';
  chart.fillStyle = '#243630';
  const { low, high, left, right } = world;
  for (let index = 0; index <= 4; index += 1) {
    const z = low + (high - low) * index / 4;
    const y = world.y(z);
    chart.beginPath();
    chart.moveTo(49, y);
    chart.lineTo(width - 15, y);
    chart.stroke();
    chart.fillText(String(quantity(z)), 6, y + 3);
    const station = left + (right - left) * index / 4;
    const x = world.x(station);
    chart.fillText(String(quantity(station)), x - 10, height - 20);
  }
  chart.fillText(depth === 'z' ? '深度 m' : '高程 m', 5, 12);
  chart.fillText('里程 m', width - 65, height - 4);
}

function drawCurve(chart: CanvasRenderingContext2D, curve: Curve, world: ReturnType<typeof axes>, depth: 'z' | 'elevation') {
  chart.strokeStyle = curve.color;
  chart.fillStyle = curve.color;
  chart.lineWidth = 1.8;
  chart.setLineDash(curve.side === 'east' ? [6,3] : []);
  chart.beginPath();
  for (const [index, point] of curve.points.entries()) {
    const x = world.x(point.station), y = world.y(point[depth]);
    if (index) chart.lineTo(x,y);
    else chart.moveTo(x,y);
  }
  chart.stroke();
  chart.setLineDash([]);
  for (const point of curve.points) {
    chart.beginPath();
    chart.arc(world.x(point.station), world.y(point[depth]), 3.4, 0, Math.PI * 2);
    chart.fill();
  }
}
