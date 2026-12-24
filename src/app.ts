import { Component, computed, signal, inject, DestroyRef } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzIconModule } from 'ng-zorro-antd/icon';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzFormModule } from 'ng-zorro-antd/form';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzMessageService } from 'ng-zorro-antd/message';
import { agents, Avatar, Role } from './avatar';

type Status = 'queued' | 'running' | 'done' | 'failed' | 'cancelled';
type Task = {
  id: number;
  title: string;
  prompt: string;
  role: Role;
  status: Status;
  created: number;
  started?: number;
  ended?: number;
  output?: string;
  log?: string[];
  last?: string;
  error?: string;
  tokens: number;
  archived?: boolean;
};
type Board = {
  repo: string;
  demo: boolean;
  paused: boolean;
  limit: number;
  writable: boolean;
  tasks: Task[];
};
const lanes = [
  { key: 'queued', icon: 'clock-circle', en: 'Queued', zh: '排队中' },
  { key: 'running', icon: 'loading', en: 'Running', zh: '运行中' },
  { key: 'done', icon: 'check-circle', en: 'Completed', zh: '已完成' },
  { key: 'stopped', icon: 'close-circle', en: 'Stopped', zh: '已停止' },
];

@Component({
  selector: 'relay-app',
  templateUrl: './app.html',
  imports: [
    FormsModule,
    DatePipe,
    NzButtonModule,
    NzIconModule,
    NzModalModule,
    NzDrawerModule,
    NzInputModule,
    NzFormModule,
    NzSelectModule,
    Avatar,
  ],
})
export class App {
  messages = inject(NzMessageService);
  zh = signal((localStorage.getItem('relay-language') || navigator.language).startsWith('zh'));
  t = (zh: string, en: string) => (this.zh() ? zh : en);
  agents = agents;
  roles = Object.keys(agents) as Role[];
  data = signal<Board | null>(null);
  disconnected = signal(false);
  selected = signal(0);
  details = computed(() => this.data()?.tasks.find((t) => t.id === this.selected()));
  archive = signal(false);
  query = signal('');
  filter = signal<Role | null>(null);
  active = computed(() => this.data()?.tasks.filter((t) => t.status === 'running') || []);
  busy = signal(false);
  creating = false;
  help = false;
  title = '';
  prompt = '';
  assigned: Role[] = [];
  version = 0;
  now = signal(Date.now());

  columns = computed(() => {
    const q = this.query().trim().toLowerCase();
    const tasks =
      this.data()?.tasks.filter(
        (t) =>
          !!t.archived === this.archive() &&
          (!this.filter() || this.filter() === t.role) &&
          [t.title, t.role, '#' + t.id, 'R-' + String(t.id).padStart(3, '0')].some((v) =>
            v.toLowerCase().includes(q),
          ),
      ) || [];
    if (this.archive())
      return [{ key: 'history', icon: 'history', en: 'Archived', zh: '已归档', tasks: tasks.reverse() }];
    return lanes
      .map((l) => {
        const list = tasks.filter((t) =>
          l.key === 'stopped' ? ['failed', 'cancelled'].includes(t.status) : t.status === l.key,
        );
        if (l.key === 'done' || l.key === 'stopped') list.sort((a, b) => b.ended! - a.ended!);
        return { ...l, tasks: list };
      })
      .filter((l) => l.key !== 'stopped' || l.tasks.length);
  });

  constructor() {
    document.documentElement.lang = this.t('zh-CN', 'en');
    this.refresh();
    const timer = setInterval(() => this.refresh(), 1400);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
  }

  async refresh() {
    const version = ++this.version;
    try {
      const res = await fetch('/api?id=' + this.selected());
      if (!res.ok) throw Error();
      const next: Board = await res.json();
      if (version !== this.version) return;
      this.now.set(Date.now());
      this.data.set(next);
      this.disconnected.set(false);
    } catch {
      this.disconnected.set(true);
    }
  }

  async send(action: string, id?: number) {
    this.busy.set(true);
    try {
      const body =
        action === 'create'
          ? { action, title: this.title, prompt: this.prompt, roles: this.assigned }
          : { action, id };
      const res = await fetch('/api', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      if (!res.ok) return this.messages.error(await res.json());
      this.creating = false;
      this.selected.set(0);
      if (action === 'create' || action === 'retry') this.view(false);
      await this.refresh();
    } catch {
      this.messages.error(this.t('连接失败，请检查本地服务', 'Cannot reach Relay'));
    } finally {
      this.busy.set(false);
    }
    return;
  }

  view(archive: boolean) {
    this.archive.set(archive);
    this.filter.set(null);
    this.query.set('');
  }

  toggleLanguage() {
    this.zh.update((v) => !v);
    document.documentElement.lang = this.t('zh-CN', 'en');
    localStorage.setItem('relay-language', document.documentElement.lang);
  }

  create() {
    this.title = '';
    this.prompt = '';
    const role = this.filter();
    this.assigned = [role === 'forge' && !this.data()?.writable ? 'scout' : role || 'scout'];
    this.creating = true;
  }

  running(role: Role) {
    return this.active().filter((t) => t.role === role).length;
  }

  label(status: Status) {
    if (status === 'failed') return this.t('失败', 'Failed');
    if (status === 'cancelled') return this.t('已取消', 'Cancelled');
    const lane = lanes.find((l) => l.key === status)!;
    return this.t(lane.zh, lane.en);
  }

  time(task: Task) {
    if (!task.started) return '—';
    const s = Math.max(0, Math.floor(((task.ended || this.now()) - task.started) / 1000));
    return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
  }
}
