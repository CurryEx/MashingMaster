import { Component, ElementRef, effect, input, viewChild, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import * as d3 from 'd3';

export interface BpmPoint {
  time: number;
  bpm: number;
}

@Component({
  selector: 'app-bpm-chart',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="w-full h-full relative overflow-hidden bg-white rounded-lg border border-slate-200 shadow-sm" #chartContainer>
      <div class="absolute top-2 right-2 text-xs text-slate-400 pointer-events-none z-10">
        Y轴: BPM | X轴: 时间
      </div>
      <svg #svgElement class="w-full h-full block"></svg>
    </div>
  `,
  styles: [`
    :host {
      display: block;
      width: 100%;
      height: 100%;
    }
  `]
})
export class BpmChartComponent implements OnDestroy {
  data = input.required<BpmPoint[]>();

  chartContainer = viewChild<ElementRef<HTMLDivElement>>('chartContainer');
  svgRef = viewChild<ElementRef<SVGElement>>('svgElement');

  private resizeObserver: ResizeObserver | null = null;
  private width = 600;
  private height = 300;
  private margin = { top: 20, right: 30, bottom: 30, left: 40 };

  constructor() {
    effect(() => {
      const container = this.chartContainer()?.nativeElement;
      if (container) {
        this.initResizeObserver(container);
      }
    });

    effect(() => {
      const data = this.data();
      const svg = this.svgRef()?.nativeElement;
      if (svg && data) {
        this.renderChart(data);
      }
    });
  }

  ngOnDestroy() {
    if (this.resizeObserver) {
      this.resizeObserver.disconnect();
    }
  }

  private initResizeObserver(element: HTMLElement) {
    if (this.resizeObserver) this.resizeObserver.disconnect();

    this.resizeObserver = new ResizeObserver(entries => {
      for (let entry of entries) {
        this.width = entry.contentRect.width;
        this.height = entry.contentRect.height;
        this.renderChart(this.data());
      }
    });

    this.resizeObserver.observe(element);
  }

  private renderChart(dataset: BpmPoint[]) {
    if (!this.svgRef()?.nativeElement) return;

    const svg = d3.select(this.svgRef()!.nativeElement);
    svg.selectAll('*').remove();

    const chartW = this.width - this.margin.left - this.margin.right;
    const chartH = this.height - this.margin.top - this.margin.bottom;

    const g = svg.append('g')
      .attr('transform', `translate(${this.margin.left},${this.margin.top})`);

    // X Scale
    const startTime = dataset.length > 0 ? dataset[0].time : Date.now();
    // Default to at least 5 seconds window if empty
    const lastTime = dataset.length > 0 ? dataset[dataset.length - 1].time : startTime;
    const endTime = Math.max(startTime + 5000, lastTime + 500); // Add a little padding

    const x = d3.scaleLinear()
      .domain([startTime, endTime])
      .range([0, chartW]);

    // Y Scale
    // We want BPM to be dynamic but maybe have a specific range
    const maxBpm = d3.max(dataset, d => d.bpm) || 120;
    const yMax = Math.max(200, maxBpm + 20);

    const y = d3.scaleLinear()
      .domain([0, yMax])
      .range([chartH, 0]);

    // Axes
    g.append('g')
      .attr('transform', `translate(0,${chartH})`)
      .call(d3.axisBottom(x).ticks(5).tickFormat(d => {
        const ms = (d as number) - startTime;
        return (ms / 1000).toFixed(1) + 's';
      }))
      .attr('color', '#94a3b8');

    g.append('g')
      .call(d3.axisLeft(y).ticks(5))
      .attr('color', '#94a3b8');

    if (dataset.length === 0) return;

    // Line
    const line = d3.line<BpmPoint>()
      .x(d => x(d.time))
      .y(d => y(d.bpm))
      .curve(d3.curveMonotoneX); // Smooth curve

    g.append('path')
      .datum(dataset)
      .attr('fill', 'none')
      .attr('stroke', '#3b82f6') // Blue-500
      .attr('stroke-width', 2)
      .attr('d', line);

    // Area (optional, looks nice)
    const area = d3.area<BpmPoint>()
      .x(d => x(d.time))
      .y0(chartH)
      .y1(d => y(d.bpm))
      .curve(d3.curveMonotoneX);

    g.append('path')
      .datum(dataset)
      .attr('fill', '#3b82f6')
      .attr('fill-opacity', 0.1)
      .attr('d', area);
  }
}

