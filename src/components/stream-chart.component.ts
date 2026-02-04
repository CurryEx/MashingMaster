import { Component, ElementRef, computed, effect, input, viewChild, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import * as d3 from 'd3';
import { NoteEvent } from '../services/types';

@Component({
  selector: 'app-stream-chart',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="w-full h-full relative overflow-hidden bg-white rounded-lg border border-slate-200 shadow-sm" #chartContainer>
      <div class="absolute top-2 right-2 text-xs text-slate-400 pointer-events-none z-10">
        Y轴: 间隔 (ms) | X轴: 时间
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
export class StreamChartComponent implements OnDestroy {
  data = input.required<NoteEvent[]>();
  
  // ViewChild signals
  chartContainer = viewChild<ElementRef<HTMLDivElement>>('chartContainer');
  svgRef = viewChild<ElementRef<SVGElement>>('svgElement');

  private resizeObserver: ResizeObserver | null = null;
  private width = 600;
  private height = 300;
  private margin = { top: 20, right: 30, bottom: 30, left: 50 };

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

  private renderChart(dataset: NoteEvent[]) {
    if (!this.svgRef()?.nativeElement) return;

    const svg = d3.select(this.svgRef()!.nativeElement);
    svg.selectAll('*').remove(); // Clear previous

    const chartW = this.width - this.margin.left - this.margin.right;
    const chartH = this.height - this.margin.top - this.margin.bottom;
    
    // Group container
    const g = svg.append('g')
      .attr('transform', `translate(${this.margin.left},${this.margin.top})`);

    // X Scale
    const now = dataset.length > 0 ? dataset[dataset.length - 1].startTime + 500 : Date.now();
    const startTime = Math.max(0, dataset.length > 0 ? dataset[0].startTime : 0);
    const endTime = Math.max(startTime + 2000, now);
    
    const x = d3.scaleLinear()
      .domain([startTime, endTime])
      .range([0, chartW]);

    // Y Scale
    let minGap = -50; 
    let maxGap = 200; 

    if (dataset.length > 0) {
      const gaps = dataset.map(d => d.gapFromPrevious || 0);
      const dataMin = d3.min(gaps) || 0;
      const dataMax = d3.max(gaps) || 100;
      minGap = Math.min(-50, dataMin - 20);
      maxGap = Math.max(200, dataMax + 20);
    }

    const y = d3.scaleLinear()
      .domain([minGap, maxGap])
      .range([chartH, 0]);

    // Axes
    const xAxis = d3.axisBottom(x).ticks(5).tickFormat(d => {
        const val = d as number;
        return ((val - startTime) / 1000).toFixed(1) + 's';
    });
    
    const yAxis = d3.axisLeft(y).ticks(5);

    // Draw Grid
    g.append('g')
      .attr('class', 'grid')
      .call(d3.axisLeft(y)
        .tickSize(-chartW)
        .tickFormat(() => '')
      )
      .style('stroke-dasharray', '3,3')
      .style('stroke-opacity', 0.1)
      .style('color', '#909399');

    // Draw Zero Line
    g.append('line')
      .attr('x1', 0)
      .attr('x2', chartW)
      .attr('y1', y(0))
      .attr('y2', y(0))
      .attr('stroke', '#C0C4CC')
      .attr('stroke-dasharray', '5,5')
      .attr('stroke-width', 1);

    g.append('g')
      .attr('transform', `translate(0,${chartH})`)
      .call(xAxis)
      .attr('color', '#606266'); // Element UI secondary text

    g.append('g')
      .call(yAxis)
      .attr('color', '#606266');

    // Draw Data Lines
    g.selectAll('.note-line')
      .data(dataset)
      .enter()
      .append('line')
      .attr('class', 'note-line')
      .attr('x1', d => x(d.startTime))
      .attr('x2', d => x(d.endTime || d.startTime + 50))
      .attr('y1', d => y(d.gapFromPrevious !== undefined ? d.gapFromPrevious : 0))
      .attr('y2', d => y(d.gapFromPrevious !== undefined ? d.gapFromPrevious : 0))
      .attr('stroke-width', 6)
      .attr('stroke-linecap', 'round')
      .attr('stroke', d => {
        if (d.isError) return '#F56C6C'; // Element Danger Red
        return d.keyId === 1 ? '#409EFF' : '#E6A23C'; // Element Primary Blue vs Warning Orange
      })
      .attr('opacity', 0.85);
  }

  ngOnDestroy() {
    this.resizeObserver?.disconnect();
  }
}