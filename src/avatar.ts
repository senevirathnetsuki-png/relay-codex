import { Component, input } from '@angular/core';

export const agents = {
  scout: {
    name: 'Scout',
    en: 'Explore',
    zh: '代码探索',
    color: '#65e4bf',
    face: 'M2 6h2V4h3V2h2v2h3v2h2v7H2z',
  },
  lens: {
    name: 'Lens',
    en: 'Review',
    zh: '代码审查',
    color: '#bf9bff',
    face: 'M1 3h3v2h8V3h3v9h-3v2H4v-2H1z',
  },
  probe: {
    name: 'Probe',
    en: 'Test',
    zh: '测试分析',
    color: '#85bbff',
    face: 'M1 7h2V5h2V3h6v2h2v2h2v5h-2v2h-2v-2H5v2H3v-2H1z',
  },
  forge: {
    name: 'Forge',
    en: 'Implement',
    zh: '代码实现',
    color: '#ffad72',
    face: 'M1 5h2V3h3v2h4V3h3v2h2v6h-2v2H3v-2H1z',
  },
};
export type Role = keyof typeof agents;

@Component({
  selector: 'relay-avatar',
  template: `<svg viewBox="0 0 16 16" aria-hidden="true" [style.color]="agents[role()].color">
    <path [attr.d]="agents[role()].face" fill="currentColor" />
    <path d="M4 7h8v4H4z" fill="#111523" />
    <path d="M5 8h2v2H5zm4 0h2v2H9z" fill="currentColor" />
  </svg>`,
  styles: `
    :host {
      display: inline-flex;
    }
    svg {
      width: 1em;
      height: 1em;
      shape-rendering: crispEdges;
    }
  `,
})
export class Avatar {
  role = input.required<Role>();
  agents = agents;
}
